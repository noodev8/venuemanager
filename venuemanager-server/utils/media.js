/*
=======================================================================
Media Utility
=======================================================================
Stores uploaded images on our own disk instead of Cloudinary.
See docs/MEDIA.md for the folder layout and how files are served.

Files live at  MEDIA_ROOT/venue-<id>/<kind>/<random>.webp
The database stores only the relative path ("storage_path"), and the
public URL is built from MEDIA_BASE_URL, so storage can move later by
changing one setting.

While venues are being moved off Cloudinary, rows can hold either a
storage_path (new) or a Cloudinary image_url (old). The helpers below
handle both, so routes don't need to care which kind a row is.
=======================================================================
*/

const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const sharp = require('sharp');
const config = require('../config/config');
const { deleteImage: deleteCloudinaryImage } = require('./cloudinary');

// What can be uploaded, and where each kind goes
const KINDS = ['gallery', 'menus', 'specials'];
const ALLOWED_FORMATS = ['jpeg', 'png', 'webp'];

// Stored images are capped at this size: plenty for any screen, and keeps
// disk use small. Vercel resizes further per device when sites show them.
const MAX_DIMENSION = 2000;
const WEBP_QUALITY = 80;

// A storage_path we created always looks exactly like this. Anything else
// is rejected, which also blocks "../" tricks and other venues' folders.
const STORAGE_PATH_PATTERN = /^venue-(\d+)\/(gallery|menus|specials)\/[a-f0-9]{24}\.webp$/;

/**
 * Check media storage is configured. Called before any disk operation so a
 * missing .env value gives a clear error instead of writing somewhere odd.
 */
function assertConfigured() {
  if (!config.media.root || !config.media.baseUrl) {
    throw new Error('MEDIA_ROOT and MEDIA_BASE_URL must be set (see docs/MEDIA.md)');
  }
}

/**
 * True when media storage is configured. Routes that delete database rows
 * check this first, so a server without MEDIA_ROOT (e.g. local dev pointed
 * at the production DB) refuses before changing anything, instead of
 * deleting the row and then failing on the file.
 */
function isConfigured() {
  return Boolean(config.media.root && config.media.baseUrl);
}

/**
 * Total size in bytes of everything stored in a venue's folder.
 * A venue with nothing stored yet uses 0.
 */
async function venueUsageBytes(venueId) {
  const dir = path.join(config.media.root, `venue-${venueId}`);
  let entries;
  try {
    entries = await fs.readdir(dir, { recursive: true, withFileTypes: true });
  } catch (error) {
    if (error.code === 'ENOENT') return 0;
    throw error;
  }
  const sizes = await Promise.all(
    entries
      .filter((entry) => entry.isFile())
      .map(async (entry) => (await fs.stat(path.join(entry.parentPath, entry.name))).size)
  );
  return sizes.reduce((total, size) => total + size, 0);
}

/**
 * Process an uploaded image and save it under the venue's folder.
 * Rejects anything that isn't really a JPEG, PNG or WebP, whatever its
 * file name or browser-reported type says.
 *
 * @param {Buffer} buffer - The uploaded file
 * @param {number} venueId - Venue the image belongs to (from the login)
 * @param {string} kind - 'gallery', 'menus' or 'specials'
 * Refused with STORAGE_LIMIT_REACHED if it would take the venue over its
 * disk allowance (MEDIA_VENUE_LIMIT_MB, default 100 MB).
 *
 * @returns {Promise<{ok: true, storagePath: string} | {ok: false, code: string, message: string}>}
 */
async function saveImage(buffer, venueId, kind) {
  assertConfigured();

  if (!KINDS.includes(kind)) {
    return { ok: false, code: 'INVALID_KIND', message: `kind must be one of: ${KINDS.join(', ')}` };
  }

  // Read the real format from the file contents
  let metadata;
  try {
    metadata = await sharp(buffer).metadata();
  } catch {
    return { ok: false, code: 'INVALID_FILE_TYPE', message: 'File is not a readable image' };
  }
  if (!ALLOWED_FORMATS.includes(metadata.format)) {
    return { ok: false, code: 'INVALID_FILE_TYPE', message: 'Only JPG, PNG or WebP images are allowed' };
  }

  // rotate() applies the phone's EXIF orientation so photos aren't sideways;
  // EXIF data (including GPS location) is then dropped from the saved file.
  const output = await sharp(buffer)
    .rotate()
    .resize(MAX_DIMENSION, MAX_DIMENSION, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality: WEBP_QUALITY })
    .toBuffer();

  // Keep each venue within its disk allowance. Checked on the converted
  // file, which is what actually gets stored.
  const limitBytes = config.media.venueLimitMb * 1024 * 1024;
  if ((await venueUsageBytes(venueId)) + output.length > limitBytes) {
    return {
      ok: false,
      code: 'STORAGE_LIMIT_REACHED',
      message: `Image storage is full (${config.media.venueLimitMb} MB). Delete some images first.`
    };
  }

  // Random name: no clashes, nothing guessable, and safe to cache forever
  // because a replaced image always gets a new name.
  const fileName = `${crypto.randomBytes(12).toString('hex')}.webp`;
  const storagePath = `venue-${venueId}/${kind}/${fileName}`;
  const fullPath = path.join(config.media.root, storagePath);

  await fs.mkdir(path.dirname(fullPath), { recursive: true });
  await fs.writeFile(fullPath, output);

  return { ok: true, storagePath };
}

/**
 * Is this a storage_path we could have created for this venue?
 * Used to check paths sent back by the admin before saving them.
 */
function isValidStoragePath(storagePath, venueId) {
  const match = typeof storagePath === 'string' && storagePath.match(STORAGE_PATH_PATTERN);
  return Boolean(match) && Number(match[1]) === Number(venueId);
}

/**
 * Delete a stored file. A file that is already gone counts as success.
 * Paths that don't match our pattern are refused, never deleted.
 */
async function deleteFile(storagePath) {
  assertConfigured();
  if (!STORAGE_PATH_PATTERN.test(storagePath || '')) {
    console.warn('Media delete refused, unexpected path:', storagePath);
    return;
  }
  try {
    await fs.unlink(path.join(config.media.root, storagePath));
  } catch (error) {
    if (error.code !== 'ENOENT') console.warn('Media delete warning:', error.message);
  }
}

/**
 * Public URL for an image row: our own file if it has a storage_path,
 * otherwise the old Cloudinary URL.
 */
function imageUrl(row) {
  if (row.storage_path) return `${config.media.baseUrl}/${row.storage_path}`;
  return row.image_url;
}

/**
 * Work out the new image a request is pointing at. Accepts the new form
 * ({ storage_path }) and, until the admin is switched over, the old
 * Cloudinary form ({ image_url, cloudinary_public_id }).
 *
 * @returns {{ok: true, values: {storage_path, image_url, cloudinary_public_id}} | {ok: false, code, message}}
 */
function readImageSource(body, venueId) {
  const { storage_path, image_url, cloudinary_public_id } = body;

  if (storage_path) {
    if (!isValidStoragePath(storage_path, venueId)) {
      return { ok: false, code: 'INVALID_STORAGE_PATH', message: 'storage_path is not valid for this venue' };
    }
    return { ok: true, values: { storage_path, image_url: null, cloudinary_public_id: null } };
  }

  if (image_url && cloudinary_public_id) {
    return { ok: true, values: { storage_path: null, image_url, cloudinary_public_id } };
  }

  return { ok: false, code: 'MISSING_FIELDS', message: 'storage_path is required' };
}

/**
 * Remove an image's file once no row uses it any more.
 * Own files are deleted from disk; old Cloudinary-only rows are deleted
 * from Cloudinary as before. Rows already copied to our disk keep their
 * Cloudinary original until the account is closed (see docs/MEDIA.md).
 *
 * @param {object} image - { storage_path, cloudinary_public_id } of the removed image
 * @param {Function} countRefs - async (column, value) => number of rows still using it
 */
async function releaseImage(image, countRefs) {
  if (image.storage_path) {
    if ((await countRefs('storage_path', image.storage_path)) === 0) {
      await deleteFile(image.storage_path);
    }
    return;
  }
  if (image.cloudinary_public_id) {
    if ((await countRefs('cloudinary_public_id', image.cloudinary_public_id)) === 0) {
      const result = await deleteCloudinaryImage(image.cloudinary_public_id);
      if (!result.success) console.warn('Cloudinary delete warning:', result.error);
    }
  }
}

module.exports = {
  KINDS,
  venueUsageBytes,
  saveImage,
  deleteFile,
  imageUrl,
  readImageSource,
  releaseImage,
  isConfigured,
};

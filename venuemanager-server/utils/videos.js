/*
=======================================================================
Videos Utility
=======================================================================
Shared by the /api/videos routes and the video worker: the feature check,
and the files under VIDEO_ROOT.

  VIDEO_ROOT/venue-<id>/photos/<random>.jpg   the venue's current photo
  VIDEO_ROOT/venue-<id>/videos/<random>.mp4   finished videos
  VIDEO_ROOT/venue-<id>/images/<random>.jpg   finished images
  VIDEO_ROOT/music/<track>.mp3                see videos/music.js

Kept apart from MEDIA_ROOT, so videos don't use up a venue's image
allowance and aren't copied by the nightly image backup.
=======================================================================
*/

const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const sharp = require('sharp');
const config = require('../config/config');
const { query } = require('../database');
const { getBrand } = require('../videos');

// Every template needs at least this; some ask for more (minPhoto)
const MIN_PHOTO = 1080;
// Kept larger than a website image, because close-ups need the detail
const MAX_PHOTO = 2600;
// Refuse tiny files that unpack into enormous pictures
const MAX_PIXELS = 60 * 1000 * 1000;

// The only paths we ever create. Anything else is refused, which also blocks "../" tricks.
const PATH_PATTERN = /^venue-\d+\/((photos|images)\/[a-f0-9]{24}\.jpg|videos\/[a-f0-9]{24}\.mp4)$/;

/** Is this server set up for videos? */
const isConfigured = () => Boolean(config.videos.root && config.videos.origin);

/**
 * Check a venue may use videos, and return what the routes need.
 * @returns {Promise<{ok: true, venue, brand} | {ok: false, code, message}>}
 */
async function getVideoVenue(venueId) {
  if (!isConfigured()) {
    return { ok: false, code: 'VIDEOS_NOT_CONFIGURED', message: 'Videos are not set up on this server' };
  }
  const result = await query(
    `SELECT id, name, phone, address_line1, town, postcode, admin_features
       FROM venues WHERE id = $1`,
    [venueId]
  );
  const venue = result.rows[0];
  const brand = getBrand(venueId);
  if (!venue?.admin_features?.includes('videos') || !brand) {
    return { ok: false, code: 'FEATURE_NOT_ENABLED', message: 'Videos are not switched on for this venue' };
  }
  return { ok: true, venue, brand };
}

/** Full path on disk of one of our files. Throws on anything we didn't name. */
function fullPath(storagePath) {
  if (!PATH_PATTERN.test(storagePath || '')) throw new Error(`Unexpected video path: ${storagePath}`);
  return path.join(config.videos.root, storagePath);
}

/** A new random path for a venue, with its folder created. */
async function newPath(venueId, kind) {
  const extension = kind === 'videos' ? 'mp4' : 'jpg';
  const storagePath = `venue-${venueId}/${kind}/${crypto.randomBytes(12).toString('hex')}.${extension}`;
  await fs.mkdir(path.dirname(fullPath(storagePath)), { recursive: true });
  return storagePath;
}

/**
 * Check and save an uploaded photo. The real type is read from the file
 * itself; location and other hidden details are dropped.
 */
async function savePhoto(buffer, venueId) {
  let metadata;
  try {
    metadata = await sharp(buffer, { limitInputPixels: MAX_PIXELS }).metadata();
  } catch {
    return { ok: false, code: 'INVALID_FILE_TYPE', message: 'That file is not a picture we can read, or it is too large' };
  }
  if (!['jpeg', 'png', 'webp'].includes(metadata.format)) {
    return { ok: false, code: 'INVALID_FILE_TYPE', message: 'Only JPG, PNG or WebP pictures are allowed' };
  }
  if (Math.min(metadata.width, metadata.height) < MIN_PHOTO) {
    return {
      ok: false,
      code: 'PHOTO_TOO_SMALL',
      message: `That picture is ${metadata.width} x ${metadata.height}. It needs to be at least ${MIN_PHOTO} x ${MIN_PHOTO} to look sharp in a video`
    };
  }

  let output;
  try {
    // The short side is never taken below the minimum, so a long thin picture stays usable
    output = await sharp(buffer, { limitInputPixels: MAX_PIXELS })
      .rotate()
      .flatten({ background: '#ffffff' })
      .resize(MAX_PHOTO, MAX_PHOTO, { fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 88 })
      .toBuffer({ resolveWithObject: true });
  } catch {
    return { ok: false, code: 'INVALID_FILE_TYPE', message: 'That picture is damaged and could not be read' };
  }
  const { width, height } = output.info;
  if (Math.min(width, height) < MIN_PHOTO) {
    return { ok: false, code: 'PHOTO_TOO_NARROW', message: 'That picture is too long and thin for a video' };
  }

  const storagePath = await newPath(venueId, 'photos');
  await fs.writeFile(fullPath(storagePath), output.data);
  return { ok: true, storagePath, width, height };
}

/** Delete a photo unless it is the venue's current one or a waiting video needs it. */
async function releasePhoto(storagePath) {
  const result = await query(
    `SELECT EXISTS (SELECT 1 FROM video_photos WHERE storage_path = $1)
         OR EXISTS (SELECT 1 FROM videos WHERE photo_path = $1 AND status IN ('queued', 'rendering')) AS in_use`,
    [storagePath]
  );
  if (result.rows[0].in_use) return;
  try {
    await fs.unlink(fullPath(storagePath));
  } catch (error) {
    if (error.code !== 'ENOENT') console.warn('Video photo delete warning:', error.message);
  }
}

/** The venue's current photo on this machine, or null. */
async function getPhoto(venueId) {
  const result = await query(
    'SELECT storage_path, width, height FROM video_photos WHERE venue_id = $1 AND origin = $2',
    [venueId, config.videos.origin]
  );
  return result.rows[0] || null;
}

module.exports = { MIN_PHOTO, getVideoVenue, isConfigured, fullPath, newPath, savePhoto, releasePhoto, getPhoto };

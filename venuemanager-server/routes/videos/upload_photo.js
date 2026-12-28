/*
=======================================================================
API Route: upload_photo (videos)
=======================================================================
Method: POST (multipart/form-data)
Purpose: Sets the one photo a venue uses for its videos, replacing the
         last one. Requires authentication and the videos feature. The
         venue comes from the login. A video already waiting or being
         made keeps the photo it was asked for with.
=======================================================================
Request Payload (form fields):
{
  "file": <image file>    // required: JPG, PNG or WebP, max 10 MB, at least 1080 x 1080
}

Success Response:
{
  "return_code": "SUCCESS",
  "photo": { "url": "/api/videos/files/venue-2/photos/...jpg", "width": 2000, "height": 1500 }
}
=======================================================================
Return Codes:
"SUCCESS"
"MISSING_FIELDS"
"INVALID_FILE_TYPE"
"FILE_TOO_LARGE"
"PHOTO_TOO_SMALL"
"PHOTO_TOO_NARROW"
"UPLOAD_LIMIT_REACHED"
"UNAUTHORIZED"
"FEATURE_NOT_ENABLED"
"VIDEOS_NOT_CONFIGURED"
"SERVER_ERROR"
=======================================================================
*/

const express = require('express');
const multer = require('multer');
const router = express.Router();
const config = require('../../config/config');
const { query } = require('../../database');
const { verifyToken } = require('../../middleware/auth');
const { logApiCall } = require('../../utils/apiLogger');
const { getVideoVenue, getPhoto, savePhoto, releasePhoto } = require('../../utils/videos');

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const MAX_UPLOADS_PER_DAY = 20;

// Held in memory, so a refused file never touches the disk
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 }
}).single('file');

// Venues with an upload being processed: one at a time each, since every one uses memory
const uploading = new Set();

// Everything that can refuse an upload without reading it, before accepting the file
async function checkAccess(req, res, next) {
  logApiCall('videos/upload_photo');
  try {
    const venueId = req.user.venue_id;
    const access = await getVideoVenue(venueId);
    if (!access.ok) return res.json({ return_code: access.code, message: access.message });

    const today = await query(
      `SELECT upload_count FROM video_photos
        WHERE venue_id = $1 AND origin = $2 AND upload_day = (now() AT TIME ZONE 'Europe/London')::date`,
      [venueId, config.videos.origin]
    );
    if ((today.rows[0]?.upload_count || 0) >= MAX_UPLOADS_PER_DAY) {
      return res.json({
        return_code: 'UPLOAD_LIMIT_REACHED',
        message: `You can change the picture up to ${MAX_UPLOADS_PER_DAY} times a day. Please try again tomorrow`
      });
    }
    if (uploading.has(venueId)) {
      return res.json({ return_code: 'UPLOAD_LIMIT_REACHED', message: 'Your last picture is still uploading' });
    }
    uploading.add(venueId);
    res.on('close', () => uploading.delete(venueId));
    return next();
  } catch (error) {
    console.error('videos upload_photo error:', error);
    return res.json({ return_code: 'SERVER_ERROR', message: 'An error occurred while uploading' });
  }
}

router.post('/upload_photo', verifyToken, checkAccess, (req, res) => {
  // Run multer here (not as middleware) so its errors become return codes
  upload(req, res, async (uploadError) => {
    try {
      if (uploadError?.code === 'LIMIT_FILE_SIZE') {
        return res.json({ return_code: 'FILE_TOO_LARGE', message: 'Picture must be 10 MB or smaller' });
      }
      if (uploadError) {
        return res.json({ return_code: 'INVALID_FILE_TYPE', message: 'Upload one picture in the "file" field' });
      }
      if (!req.file) return res.json({ return_code: 'MISSING_FIELDS', message: 'file is required' });

      const venueId = req.user.venue_id;
      const saved = await savePhoto(req.file.buffer, venueId);
      if (!saved.ok) return res.json({ return_code: saved.code, message: saved.message });

      // Swap the photo, then remove the old file
      const previous = await getPhoto(venueId);
      await query(
        `INSERT INTO video_photos (venue_id, origin, storage_path, width, height, upload_day)
         VALUES ($1, $2, $3, $4, $5, (now() AT TIME ZONE 'Europe/London')::date)
         ON CONFLICT (venue_id, origin) DO UPDATE SET
           storage_path = EXCLUDED.storage_path, width = EXCLUDED.width, height = EXCLUDED.height,
           upload_count = CASE WHEN video_photos.upload_day = EXCLUDED.upload_day
                               THEN video_photos.upload_count + 1 ELSE 1 END,
           upload_day = EXCLUDED.upload_day, updated_at = now()`,
        [venueId, config.videos.origin, saved.storagePath, saved.width, saved.height]
      );
      if (previous) await releasePhoto(previous.storage_path);

      return res.json({
        return_code: 'SUCCESS',
        photo: { url: `/api/videos/files/${saved.storagePath}`, width: saved.width, height: saved.height }
      });
    } catch (error) {
      console.error('videos upload_photo error:', error);
      return res.json({ return_code: 'SERVER_ERROR', message: 'An error occurred while uploading' });
    }
  });
});

module.exports = router;

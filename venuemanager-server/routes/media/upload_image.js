/*
=======================================================================
API Route: upload_image (media)
=======================================================================
Method: POST (multipart/form-data)
Purpose: Stores an uploaded image on our own disk and returns its
         storage_path. Requires authentication. The venue comes from
         the login, never from the request.
         Each venue has a disk allowance (MEDIA_VENUE_LIMIT_MB, default
         100 MB); uploads past it get STORAGE_LIMIT_REACHED.
         This only stores the file: the admin then passes storage_path
         to the gallery, menu-image or specials route that records it.
         See docs/MEDIA.md.
=======================================================================
Request Payload (form fields):
{
  "file": <image file>,                // file, required: JPG, PNG or WebP, max 10 MB
  "kind": "gallery"                    // string, required: "gallery", "menus" or "specials"
}

Success Response:
{
  "return_code": "SUCCESS",
  "storage_path": "venue-2/gallery/3f9c0a1b2c3d4e5f6a7b8c9d.webp", // string, pass to upload/replace routes
  "url": "https://venuemanager.noodev8.com/media/venue-2/gallery/..."    // string, for showing a preview
}
=======================================================================
Return Codes:
"SUCCESS"
"MISSING_FIELDS"
"INVALID_KIND"
"INVALID_FILE_TYPE"
"FILE_TOO_LARGE"
"STORAGE_LIMIT_REACHED"
"UNAUTHORIZED"
"SERVER_ERROR"
=======================================================================
*/

const express = require('express');
const multer = require('multer');
const router = express.Router();
const { verifyToken } = require('../../middleware/auth');
const { saveImage, imageUrl } = require('../../utils/media');

// Uploads larger than this are refused before being processed.
// Stored files end up far smaller (capped at 2000px, saved as WebP).
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

// Keep the upload in memory: it is checked and converted before anything
// is written to disk, so rejected files never touch the media folder.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 }
}).single('file');


router.post('/upload_image', verifyToken, (req, res) => {

  // Run multer here (not as middleware) so its errors become return codes
  upload(req, res, async (uploadError) => {
    try {
      if (uploadError) {
        if (uploadError.code === 'LIMIT_FILE_SIZE') {
          return res.json({
            return_code: 'FILE_TOO_LARGE',
            message: 'Image must be 10 MB or smaller'
          });
        }
        console.warn('media upload_image rejected:', uploadError.message);
        return res.json({
          return_code: 'INVALID_FILE_TYPE',
          message: 'Upload one image file in the "file" field'
        });
      }

      // Validate required fields
      if (!req.file || !req.body.kind) {
        return res.json({
          return_code: 'MISSING_FIELDS',
          message: 'file and kind are required'
        });
      }

      // Check, convert and store the image in this venue's folder
      const result = await saveImage(req.file.buffer, req.user.venue_id, req.body.kind);
      if (!result.ok) {
        return res.json({ return_code: result.code, message: result.message });
      }

      return res.json({
        return_code: 'SUCCESS',
        storage_path: result.storagePath,
        url: imageUrl({ storage_path: result.storagePath })
      });

    } catch (error) {
      console.error('media upload_image error:', error);
      return res.json({
        return_code: 'SERVER_ERROR',
        message: 'An error occurred while uploading image'
      });
    }
  });
});

module.exports = router;

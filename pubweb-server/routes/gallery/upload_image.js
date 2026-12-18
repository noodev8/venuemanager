/*
=======================================================================
API Route: upload_image
=======================================================================
Method: POST
Purpose: Adds a new gallery image. Requires authentication.
         Enforces 30 image limit per venue.
=======================================================================
Request Payload:
{
  "venue_id": 1,                       // integer, required
  "storage_path": "venue-1/gallery/...webp", // string, required (from /api/media/upload_image)
  "caption": "Optional caption"        // string, optional (max 150 chars)
}
Old form, accepted until every venue has moved off Cloudinary:
  "image_url" + "cloudinary_public_id" instead of "storage_path"


Success Response:
{
  "return_code": "SUCCESS",
  "image_id": 1,
  "sortOrder": 0
}
=======================================================================
Return Codes:
"SUCCESS"
"MISSING_FIELDS"
"INVALID_STORAGE_PATH"
"FORBIDDEN"
"SLOT_LIMIT_REACHED"
"SERVER_ERROR"
=======================================================================
*/

const express = require('express');
const router = express.Router();
const { query } = require('../../database');
const { verifyToken } = require('../../middleware/auth');
const { readImageSource, deleteFile } = require('../../utils/media');

const MAX_GALLERY_IMAGES = 30;


router.post('/upload_image', verifyToken, async (req, res) => {

  try {
    const { venue_id, caption } = req.body;

    // Validate required fields
    if (!venue_id) {
      return res.json({
        return_code: 'MISSING_FIELDS',
        message: 'venue_id is required'
      });
    }

    // Check user has access
    if (req.user.venue_id !== venue_id) {
      return res.json({
        return_code: 'FORBIDDEN',
        message: 'You do not have access to this venue'
      });
    }

    // Which image is being added: our own stored file, or (old form) Cloudinary
    const source = readImageSource(req.body, venue_id);
    if (!source.ok) {
      return res.json({ return_code: source.code, message: source.message });
    }
    const { storage_path, image_url, cloudinary_public_id } = source.values;

    // Check current image count
    const countResult = await query(
      'SELECT COUNT(*) as count FROM gallery_images WHERE venue_id = $1',
      [venue_id]
    );
    const currentCount = parseInt(countResult.rows[0].count, 10);

    if (currentCount >= MAX_GALLERY_IMAGES) {
      // The file was already stored: remove it so it doesn't sit unused
      if (storage_path) await deleteFile(storage_path);
      return res.json({
        return_code: 'SLOT_LIMIT_REACHED',
        message: `Maximum of ${MAX_GALLERY_IMAGES} gallery images allowed`
      });
    }

    // Shift existing images down so the new image appears first
    await query(
      'UPDATE gallery_images SET sort_order = sort_order + 1 WHERE venue_id = $1',
      [venue_id]
    );

    // Insert the new image at position 0
    const result = await query(
      `INSERT INTO gallery_images (venue_id, image_url, cloudinary_public_id, storage_path, caption, sort_order)
       VALUES ($1, $2, $3, $4, $5, 0)
       RETURNING id`,
      [venue_id, image_url, cloudinary_public_id, storage_path, caption?.slice(0, 150) || null]
    );

    return res.json({
      return_code: 'SUCCESS',
      image_id: result.rows[0].id,
      sortOrder: 0
    });

  } catch (error) {
    console.error('upload_image error:', error);
    return res.json({
      return_code: 'SERVER_ERROR',
      message: 'An error occurred while uploading image'
    });
  }
});

module.exports = router;

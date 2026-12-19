/*
=======================================================================
API Route: replace_image (menu images)
=======================================================================
Method: POST
Purpose: Replaces a menu image (updates DB, then removes the old file).
         Requires authentication.
=======================================================================
Request Payload:
{
  "image_id": 1,                       // integer, required
  "storage_path": "venue-1/menus/...webp" // string, required (from /api/media/upload_image)
}
Old form, accepted until every venue has moved off Cloudinary:
  "image_url" + "cloudinary_public_id" instead of "storage_path"


Success Response:
{
  "return_code": "SUCCESS",
  "message": "Menu image replaced successfully"
}
=======================================================================
Return Codes:
"SUCCESS"
"MISSING_FIELDS"
"INVALID_STORAGE_PATH"
"FORBIDDEN"
"IMAGE_NOT_FOUND"
"SERVER_ERROR"
=======================================================================
*/

const express = require('express');
const router = express.Router();
const { query } = require('../../database');
const { verifyToken } = require('../../middleware/auth');
const { readImageSource, releaseImage, isConfigured } = require('../../utils/media');


router.post('/replace_image', verifyToken, async (req, res) => {

  try {
    const { image_id } = req.body;

    // Refuse before touching the database if files can't be removed
    if (!isConfigured()) {
      return res.json({
        return_code: 'MEDIA_NOT_CONFIGURED',
        message: 'Image storage is not set up on this server, so nothing was changed'
      });
    }

    // Validate required fields
    if (!image_id) {
      return res.json({
        return_code: 'MISSING_FIELDS',
        message: 'image_id is required'
      });
    }

    // Check image exists and get menu's venue_id
    const imageCheck = await query(
      `SELECT mi.id, mi.storage_path, mi.cloudinary_public_id, m.venue_id
       FROM menu_images mi
       JOIN menus m ON m.id = mi.menu_id
       WHERE mi.id = $1`,
      [image_id]
    );
    if (imageCheck.rows.length === 0) {
      return res.json({
        return_code: 'IMAGE_NOT_FOUND',
        message: 'Menu image not found'
      });
    }

    const image = imageCheck.rows[0];

    // Check user has access
    if (req.user.venue_id !== image.venue_id) {
      return res.json({
        return_code: 'FORBIDDEN',
        message: 'You do not have access to this image'
      });
    }

    // Which image replaces it: our own stored file, or (old form) Cloudinary
    const source = readImageSource(req.body, image.venue_id);
    if (!source.ok) {
      return res.json({ return_code: source.code, message: source.message });
    }
    const { storage_path, image_url, cloudinary_public_id } = source.values;

    // Update database with new image
    await query(
      `UPDATE menu_images
       SET image_url = $1, cloudinary_public_id = $2, storage_path = $3
       WHERE id = $4`,
      [image_url, cloudinary_public_id, storage_path, image_id]
    );

    // Remove the old file once no other row uses it
    await releaseImage(image, async (column, value) => {
      const refCount = await query(
        `SELECT COUNT(*) as count FROM menu_images WHERE ${column} = $1`,
        [value]
      );
      return parseInt(refCount.rows[0].count, 10);
    });

    return res.json({
      return_code: 'SUCCESS',
      message: 'Menu image replaced successfully'
    });

  } catch (error) {
    console.error('menu replace_image error:', error);
    return res.json({
      return_code: 'SERVER_ERROR',
      message: 'An error occurred while replacing menu image'
    });
  }
});

module.exports = router;

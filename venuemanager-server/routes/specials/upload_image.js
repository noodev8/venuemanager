/*
=======================================================================
API Route: upload_image (specials)
=======================================================================
Method: POST
Purpose: Records a stored picture on a special, after its existing ones.
         Requires authentication and the specials feature.
         Up to 3 pictures per special.
=======================================================================
Request Payload:
{
  "special_id": 1,                     // integer, required
  "storage_path": "venue-2/specials/...webp" // string, required (from /api/media/upload_image, kind "specials")
}

Success Response:
{
  "return_code": "SUCCESS",
  "image_id": 1
}
=======================================================================
Return Codes:
"SUCCESS"
"MISSING_FIELDS"
"INVALID_STORAGE_PATH"
"SPECIAL_NOT_FOUND"
"SLOT_LIMIT_REACHED"
"UNAUTHORIZED"
"FORBIDDEN"
"FEATURE_NOT_ENABLED"
"SERVER_ERROR"
=======================================================================
*/

const express = require('express');
const router = express.Router();
const { query } = require('../../database');
const { verifyToken } = require('../../middleware/auth');
const { readImageSource } = require('../../utils/media');
const { MAX_SPECIAL_IMAGES, specialsEnabled, releaseSpecialImage } = require('../../utils/specials');

router.post('/upload_image', verifyToken, async (req, res) => {

  try {
    const { special_id, storage_path } = req.body;

    // Validate required fields
    if (!special_id || !storage_path) {
      return res.json({
        return_code: 'MISSING_FIELDS',
        message: 'special_id and storage_path are required'
      });
    }

    // Check special exists and get venue_id
    const specialCheck = await query('SELECT id, venue_id FROM specials WHERE id = $1', [special_id]);
    if (specialCheck.rows.length === 0) {
      return res.json({
        return_code: 'SPECIAL_NOT_FOUND',
        message: 'Special not found'
      });
    }
    const special = specialCheck.rows[0];

    // Check user has access
    if (req.user.venue_id !== special.venue_id) {
      return res.json({
        return_code: 'FORBIDDEN',
        message: 'You do not have access to this special'
      });
    }

    // Check the venue has specials switched on
    if (!(await specialsEnabled(special.venue_id))) {
      return res.json({
        return_code: 'FEATURE_NOT_ENABLED',
        message: 'Specials are not switched on for this venue'
      });
    }

    // Must be this venue's own file, stored as a special. A gallery or menu
    // file is refused: deleting it here later would break it there.
    const source = readImageSource({ storage_path }, special.venue_id);
    if (!source.ok) {
      return res.json({ return_code: source.code, message: source.message });
    }
    if (!storage_path.includes('/specials/')) {
      return res.json({
        return_code: 'INVALID_STORAGE_PATH',
        message: 'storage_path must be an image uploaded for specials'
      });
    }

    // Check current picture count
    const countResult = await query(
      `SELECT COUNT(*) as count, COALESCE(MAX(sort_order) + 1, 0) as next_order
       FROM special_images WHERE special_id = $1`,
      [special_id]
    );
    if (parseInt(countResult.rows[0].count, 10) >= MAX_SPECIAL_IMAGES) {
      // The file was already stored: remove it so it doesn't sit unused
      await releaseSpecialImage(storage_path);
      return res.json({
        return_code: 'SLOT_LIMIT_REACHED',
        message: `Maximum of ${MAX_SPECIAL_IMAGES} pictures allowed`
      });
    }

    const result = await query(
      `INSERT INTO special_images (special_id, storage_path, sort_order)
       VALUES ($1, $2, $3)
       RETURNING id`,
      [special_id, storage_path, countResult.rows[0].next_order]
    );

    return res.json({
      return_code: 'SUCCESS',
      image_id: result.rows[0].id
    });

  } catch (error) {
    console.error('special upload_image error:', error);
    return res.json({
      return_code: 'SERVER_ERROR',
      message: 'An error occurred while adding picture'
    });
  }
});

module.exports = router;

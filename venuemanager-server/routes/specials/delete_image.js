/*
=======================================================================
API Route: delete_image (specials)
=======================================================================
Method: POST
Purpose: Removes a picture from a special and deletes its file. Requires
         authentication and the specials feature.
=======================================================================
Request Payload:
{
  "image_id": 1                        // integer, required
}

Success Response:
{
  "return_code": "SUCCESS",
  "message": "Picture deleted successfully"
}
=======================================================================
Return Codes:
"SUCCESS"
"MISSING_FIELDS"
"IMAGE_NOT_FOUND"
"MEDIA_NOT_CONFIGURED"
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
const { isConfigured } = require('../../utils/media');
const { specialsEnabled, releaseSpecialImage } = require('../../utils/specials');

router.post('/delete_image', verifyToken, async (req, res) => {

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

    // Check picture exists and get the special's venue_id
    const imageCheck = await query(
      `SELECT si.id, si.storage_path, s.venue_id
       FROM special_images si
       JOIN specials s ON s.id = si.special_id
       WHERE si.id = $1`,
      [image_id]
    );
    if (imageCheck.rows.length === 0) {
      return res.json({
        return_code: 'IMAGE_NOT_FOUND',
        message: 'Picture not found'
      });
    }
    const image = imageCheck.rows[0];

    // Check user has access
    if (req.user.venue_id !== image.venue_id) {
      return res.json({
        return_code: 'FORBIDDEN',
        message: 'You do not have access to this picture'
      });
    }

    // Check the venue has specials switched on
    if (!(await specialsEnabled(image.venue_id))) {
      return res.json({
        return_code: 'FEATURE_NOT_ENABLED',
        message: 'Specials are not switched on for this venue'
      });
    }

    // Delete the row, then the file once nothing uses it
    await query('DELETE FROM special_images WHERE id = $1', [image_id]);
    await releaseSpecialImage(image.storage_path);

    return res.json({
      return_code: 'SUCCESS',
      message: 'Picture deleted successfully'
    });

  } catch (error) {
    console.error('special delete_image error:', error);
    return res.json({
      return_code: 'SERVER_ERROR',
      message: 'An error occurred while deleting picture'
    });
  }
});

module.exports = router;

/*
=======================================================================
API Route: delete_special
=======================================================================
Method: POST
Purpose: Deletes a special, its pictures and their files. Requires
         authentication and the specials feature.
=======================================================================
Request Payload:
{
  "special_id": 1                      // integer, required
}

Success Response:
{
  "return_code": "SUCCESS",
  "message": "Special deleted successfully"
}
=======================================================================
Return Codes:
"SUCCESS"
"MISSING_FIELDS"
"SPECIAL_NOT_FOUND"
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

router.post('/delete_special', verifyToken, async (req, res) => {

  try {
    const { special_id } = req.body;

    // Refuse before touching the database if files can't be removed
    if (!isConfigured()) {
      return res.json({
        return_code: 'MEDIA_NOT_CONFIGURED',
        message: 'Image storage is not set up on this server, so nothing was changed'
      });
    }

    // Validate required fields
    if (!special_id) {
      return res.json({
        return_code: 'MISSING_FIELDS',
        message: 'special_id is required'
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

    // CASCADE removes the special_images rows, so note their files first
    const images = await query(
      'SELECT storage_path FROM special_images WHERE special_id = $1',
      [special_id]
    );

    await query('DELETE FROM specials WHERE id = $1', [special_id]);

    for (const image of images.rows) {
      await releaseSpecialImage(image.storage_path);
    }

    return res.json({
      return_code: 'SUCCESS',
      message: 'Special deleted successfully'
    });

  } catch (error) {
    console.error('delete_special error:', error);
    return res.json({
      return_code: 'SERVER_ERROR',
      message: 'An error occurred while deleting special'
    });
  }
});

module.exports = router;

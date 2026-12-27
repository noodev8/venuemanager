/*
=======================================================================
API Route: create_special
=======================================================================
Method: POST
Purpose: Creates a special for a venue, placed after its existing ones.
         Requires authentication and the specials feature.
         Pictures are added afterwards with /api/specials/upload_image.
=======================================================================
Request Payload:
{
  "venue_id": 2,                       // integer, required
  "title": "Winter warmer",            // string, required, max 255 characters
  "description": "Homemade soup...",   // string, optional
  "availability": "Until end of January" // string, optional, max 255 characters: how long it runs
}

Success Response:
{
  "return_code": "SUCCESS",
  "special_id": 1
}
=======================================================================
Return Codes:
"SUCCESS"
"MISSING_FIELDS"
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
const { specialsEnabled } = require('../../utils/specials');

router.post('/create_special', verifyToken, async (req, res) => {

  try {
    const { venue_id, title, description, availability } = req.body;

    // Validate required fields
    if (!venue_id || !title?.trim()) {
      return res.json({
        return_code: 'MISSING_FIELDS',
        message: 'venue_id and title are required'
      });
    }

    // Check user has access to this venue
    if (req.user.venue_id !== venue_id) {
      return res.json({
        return_code: 'FORBIDDEN',
        message: 'You do not have access to this venue'
      });
    }

    // Check the venue has specials switched on
    if (!(await specialsEnabled(venue_id))) {
      return res.json({
        return_code: 'FEATURE_NOT_ENABLED',
        message: 'Specials are not switched on for this venue'
      });
    }

    // New specials go last
    const result = await query(
      `INSERT INTO specials (venue_id, title, description, availability, sort_order)
       VALUES ($1, $2, $3, $4,
         (SELECT COALESCE(MAX(sort_order) + 1, 0) FROM specials WHERE venue_id = $1))
       RETURNING id`,
      [venue_id, title.trim(), description?.trim() || null, availability?.trim() || null]
    );

    return res.json({
      return_code: 'SUCCESS',
      special_id: result.rows[0].id
    });

  } catch (error) {
    console.error('create_special error:', error);
    return res.json({
      return_code: 'SERVER_ERROR',
      message: 'An error occurred while creating special'
    });
  }
});

module.exports = router;

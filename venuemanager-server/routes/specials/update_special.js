/*
=======================================================================
API Route: update_special
=======================================================================
Method: POST
Purpose: Updates a special. Only the fields sent are changed. Requires
         authentication and the specials feature.
=======================================================================
Request Payload:
{
  "special_id": 1,                     // integer, required
  "title": "Winter warmer",            // string, optional, can't be empty
  "description": "Homemade soup...",   // string, optional ("" clears it)
  "availability": "Until end of January", // string, optional ("" clears it)
  "isActive": true,                    // boolean, optional (false hides it from the website)
  "sortOrder": 0                       // integer, optional
}

Success Response:
{
  "return_code": "SUCCESS",
  "message": "Special updated successfully"
}
=======================================================================
Return Codes:
"SUCCESS"
"MISSING_FIELDS"
"SPECIAL_NOT_FOUND"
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

router.post('/update_special', verifyToken, async (req, res) => {

  try {
    const { special_id, title, description, availability, isActive, sortOrder } = req.body;

    // Validate required fields
    if (!special_id) {
      return res.json({
        return_code: 'MISSING_FIELDS',
        message: 'special_id is required'
      });
    }
    if (title !== undefined && !title?.trim()) {
      return res.json({
        return_code: 'MISSING_FIELDS',
        message: 'Please give the special a title'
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

    // Build update query from the fields that were sent
    const updates = [];
    const values = [];
    const set = (column, value) => {
      values.push(value);
      updates.push(`${column} = $${values.length}`);
    };

    if (title !== undefined) set('title', title.trim());
    if (description !== undefined) set('description', description?.trim() || null);
    if (availability !== undefined) set('availability', availability?.trim() || null);
    if (isActive !== undefined) set('is_active', isActive === true);
    if (sortOrder !== undefined) set('sort_order', sortOrder);

    if (updates.length > 0) {
      values.push(special_id);
      await query(
        `UPDATE specials SET ${updates.join(', ')}, updated_at = CURRENT_TIMESTAMP
         WHERE id = $${values.length}`,
        values
      );
    }

    return res.json({
      return_code: 'SUCCESS',
      message: 'Special updated successfully'
    });

  } catch (error) {
    console.error('update_special error:', error);
    return res.json({
      return_code: 'SERVER_ERROR',
      message: 'An error occurred while updating special'
    });
  }
});

module.exports = router;

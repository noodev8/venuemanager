/*
=======================================================================
API Route: get_specials
=======================================================================
Method: POST
Purpose: Returns a venue's specials with their pictures, in display order.
         Public: websites get active specials only. The venue's own admin
         (logged in) also gets the hidden ones.
         A venue without the specials feature gets an empty list.
=======================================================================
Request Payload:
{
  "venue_id": 2                        // integer, required
}

Success Response:
{
  "return_code": "SUCCESS",
  "specials": [
    {
      "id": "1",
      "title": "Winter warmer",
      "description": "Homemade soup and a toastie.", // plain text, may contain line breaks; left out if empty
      "availability": "Until the end of January",    // how long it runs, typed by the venue; left out if empty
      "isActive": true,
      "sortOrder": 0,
      "images": [                      // 0 to 3 pictures, first one is the main picture
        { "id": "1", "imageUrl": "https://venuemanager.noodev8.com/media/venue-2/specials/...webp", "sortOrder": 0 }
      ]
    }
  ]
}
=======================================================================
Return Codes:
"SUCCESS"
"MISSING_FIELDS"
"VENUE_NOT_FOUND"
"SERVER_ERROR"
=======================================================================
*/

const express = require('express');
const router = express.Router();
const { query } = require('../../database');
const { optionalAuth } = require('../../middleware/auth');
const { imageUrl } = require('../../utils/media');
const { specialsEnabled } = require('../../utils/specials');

router.post('/get_specials', optionalAuth, async (req, res) => {

  try {
    const { venue_id } = req.body;

    // Validate required fields
    if (!venue_id) {
      return res.json({
        return_code: 'MISSING_FIELDS',
        message: 'venue_id is required'
      });
    }

    // Check venue exists
    const venueCheck = await query('SELECT id FROM venues WHERE id = $1', [venue_id]);
    if (venueCheck.rows.length === 0) {
      return res.json({
        return_code: 'VENUE_NOT_FOUND',
        message: 'Venue not found'
      });
    }

    // Feature off: an empty list, so a website needs no special handling
    if (!(await specialsEnabled(venue_id))) {
      return res.json({ return_code: 'SUCCESS', specials: [] });
    }

    // Hidden specials are only for the venue's own admin
    const includeHidden = req.user?.venue_id === venueCheck.rows[0].id;

    const specialsResult = await query(
      `SELECT id, title, description, availability, is_active, sort_order
       FROM specials
       WHERE venue_id = $1 AND (is_active OR $2)
       ORDER BY sort_order, id`,
      [venue_id, includeHidden]
    );

    // All pictures in one query, then grouped by special (avoids N+1)
    const imagesResult = await query(
      `SELECT si.id, si.special_id, si.storage_path, si.sort_order
       FROM special_images si
       JOIN specials s ON s.id = si.special_id
       WHERE s.venue_id = $1
       ORDER BY si.sort_order, si.id`,
      [venue_id]
    );
    const imagesBySpecial = new Map();
    for (const row of imagesResult.rows) {
      if (!imagesBySpecial.has(row.special_id)) imagesBySpecial.set(row.special_id, []);
      imagesBySpecial.get(row.special_id).push({
        id: row.id.toString(),
        imageUrl: imageUrl(row),
        sortOrder: row.sort_order
      });
    }

    const specials = specialsResult.rows.map(row => ({
      id: row.id.toString(),
      title: row.title,
      description: row.description || undefined,
      availability: row.availability || undefined,
      isActive: row.is_active,
      sortOrder: row.sort_order,
      images: imagesBySpecial.get(row.id) || []
    }));

    return res.json({
      return_code: 'SUCCESS',
      specials
    });

  } catch (error) {
    console.error('get_specials error:', error);
    return res.json({
      return_code: 'SERVER_ERROR',
      message: 'An error occurred while fetching specials'
    });
  }
});

module.exports = router;

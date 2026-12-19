/*
=======================================================================
API Route: delete_menu
=======================================================================
Method: POST
Purpose: Deletes a menu and all its sections and items. Requires authentication.
=======================================================================
Request Payload:
{
  "menu_id": 1                         // integer, required
}

Success Response:
{
  "return_code": "SUCCESS",
  "message": "Menu deleted successfully"
}
=======================================================================
Return Codes:
"SUCCESS"
"MISSING_FIELDS"
"MENU_NOT_FOUND"
"UNAUTHORIZED"
"FORBIDDEN"
"SERVER_ERROR"
=======================================================================
*/

const express = require('express');
const router = express.Router();
const { query } = require('../../database');
const { verifyToken } = require('../../middleware/auth');
const { releaseImage, isConfigured } = require('../../utils/media');

router.post('/delete_menu', verifyToken, async (req, res) => {

  try {
    const { menu_id } = req.body;

    // Refuse before touching the database if files can't be removed
    if (!isConfigured()) {
      return res.json({
        return_code: 'MEDIA_NOT_CONFIGURED',
        message: 'Image storage is not set up on this server, so nothing was changed'
      });
    }

    // Validate required fields
    if (!menu_id) {
      return res.json({
        return_code: 'MISSING_FIELDS',
        message: 'menu_id is required'
      });
    }

    // Check menu exists and get venue_id
    const menuCheck = await query('SELECT id, venue_id FROM menus WHERE id = $1', [menu_id]);
    if (menuCheck.rows.length === 0) {
      return res.json({
        return_code: 'MENU_NOT_FOUND',
        message: 'Menu not found'
      });
    }

    const menu = menuCheck.rows[0];

    // Check user has access to this venue
    if (req.user.venue_id !== menu.venue_id) {
      return res.json({
        return_code: 'FORBIDDEN',
        message: 'You do not have access to this menu'
      });
    }

    // CASCADE will remove this menu's menu_images rows, so note their files first
    const menuImages = await query(
      'SELECT storage_path, cloudinary_public_id FROM menu_images WHERE menu_id = $1',
      [menu_id]
    );

    // Delete menu (CASCADE will delete sections, items, and menu_images)
    await query('DELETE FROM menus WHERE id = $1', [menu_id]);

    // Then remove each file no other row still uses. A file that can't be
    // removed is logged and left; the menu stays deleted.
    for (const img of menuImages.rows) {
      await releaseImage(img, async (column, value) => {
        const refCount = await query(
          `SELECT COUNT(*) as count FROM menu_images WHERE ${column} = $1`,
          [value]
        );
        return parseInt(refCount.rows[0].count, 10);
      });
    }

    return res.json({
      return_code: 'SUCCESS',
      message: 'Menu deleted successfully'
    });

  } catch (error) {
    console.error('delete_menu error:', error);
    return res.json({
      return_code: 'SERVER_ERROR',
      message: 'An error occurred while deleting menu'
    });
  }
});

module.exports = router;

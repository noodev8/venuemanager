/*
=======================================================================
API Route: open_page
=======================================================================
Method: POST
Purpose: Counts that a venue opened a page of the admin, to show which
         features are used. Requires authentication. The venue comes from
         the login.
=======================================================================
Request Payload:
{
  "page": "videos"      // string, one of PAGES below
}

Success Response:
{
  "return_code": "SUCCESS"
}
=======================================================================
Return Codes:
"SUCCESS"
"INVALID_PAGE"
"UNAUTHORIZED"
=======================================================================
*/

const express = require('express');
const router = express.Router();
const { verifyToken } = require('../../middleware/auth');
const { logApiCall } = require('../../utils/apiLogger');
const { recordActivity } = require('../../utils/activity');

// The admin's pages. Add new ones here, or they aren't counted.
const PAGES = ['dashboard', 'menus', 'specials', 'gallery', 'videos', 'hours', 'rooms', 'attractions', 'venue'];

router.post('/open_page', verifyToken, (req, res) => {
  logApiCall('open_page');
  if (!PAGES.includes(req.body.page)) {
    return res.json({ return_code: 'INVALID_PAGE', message: 'Page not known' });
  }
  recordActivity(req.user.venue_id, req.user.id, `open/${req.body.page}`);
  return res.json({ return_code: 'SUCCESS' });
});

module.exports = router;

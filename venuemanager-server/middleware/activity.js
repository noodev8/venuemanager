/*
  Activity Middleware
  Counts every successful change a signed-in venue makes, named after its
  route: /api/menus/update_menu is counted as "menus/update_menu". New
  routes are counted without doing anything. See utils/activity.js.
*/

const { recordActivity } = require('../utils/activity');

const EXCLUDED_PATTERNS = [
  '/get_', // reading isn't a change
  '/preview_', // happens by itself while typing
  '/open_page', // these two record themselves, with more detail
  '/create_video',
];

function activityMiddleware(req, res, next) {
  const originalJson = res.json.bind(res);

  res.json = function (body) {
    // originalUrl, because inside a router req.path has lost its /api/... part
    const path = req.originalUrl.split('?')[0];
    if (
      body?.return_code === 'SUCCESS' &&
      req.user?.venue_id &&
      !EXCLUDED_PATTERNS.some((pattern) => path.includes(pattern))
    ) {
      recordActivity(req.user.venue_id, req.user.id, path.replace('/api/', '').slice(0, 80));
    }
    return originalJson(body);
  };

  next();
}

module.exports = activityMiddleware;

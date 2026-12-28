/*
=======================================================================
API Route: create_video
=======================================================================
Method: POST
Purpose: Asks for a video, or a still image of the finished design. It
         joins the queue and the video worker makes it. Each kind has its
         own weekly allowance, and a venue can have only one of either
         waiting or being made. Requires authentication and
         the videos feature. The venue comes from the login.
=======================================================================
Request Payload: the same as preview_video, plus
{
  "kind": "image"       // optional: "video" (the default) or "image"
}

Success Response:
{
  "return_code": "SUCCESS",
  "video_id": 7
}
=======================================================================
Return Codes:
"SUCCESS"
"INVALID_KIND"
"TEMPLATE_NOT_FOUND"
"MISSING_FIELDS"
"INVALID_TEXT"
"TEXT_TOO_LONG"
"INVALID_OPTION"
"INVALID_POSITION"
"PHOTO_REQUIRED"
"PHOTO_TOO_SMALL"
"VIDEO_IN_PROGRESS"
"ALLOWANCE_USED"
"UNAUTHORIZED"
"FEATURE_NOT_ENABLED"
"VIDEOS_NOT_CONFIGURED"
"SERVER_ERROR"
=======================================================================
*/

const express = require('express');
const router = express.Router();
const config = require('../../config/config');
const { verifyToken } = require('../../middleware/auth');
const { logApiCall } = require('../../utils/apiLogger');
const { withTransaction } = require('../../utils/transaction');
const { recordActivity } = require('../../utils/activity');
const { getAllowance, lockAllowance } = require('../../utils/allowance');
const { getVideoVenue } = require('../../utils/videos');
const { findTemplate, checkContent } = require('../../videos');

// What each kind is called, and the allowance it uses (see utils/allowance.js)
const KINDS = {
  video: { word: 'video', feature: 'videos' },
  image: { word: 'image', feature: 'images' }
};

router.post('/create_video', verifyToken, async (req, res) => {
  logApiCall('create_video');
  try {
    const venueId = req.user.venue_id;
    const { origin } = config.videos;
    const access = await getVideoVenue(venueId);
    if (!access.ok) return res.json({ return_code: access.code, message: access.message });

    const kindId = req.body.kind ?? 'video';
    const kind = Object.hasOwn(KINDS, kindId) ? KINDS[kindId] : null;
    if (!kind) return res.json({ return_code: 'INVALID_KIND', message: 'Please choose a video or an image' });

    const template = findTemplate(req.body.template);
    if (!template) return res.json({ return_code: 'TEMPLATE_NOT_FOUND', message: 'Template not found' });

    const checked = checkContent(template, access.brand, access.venue, req.body);
    if (!checked.ok) {
      return res.json({ return_code: checked.code, message: checked.message, field: checked.field });
    }

    const answer = await withTransaction(async (client) => {
      // From here to the end, a second request from this venue waits its turn.
      // One lock for both kinds, because only one of either can be waiting.
      await lockAllowance(client, venueId, 'videos');

      const photos = await client.query(
        'SELECT storage_path, width, height FROM video_photos WHERE venue_id = $1 AND origin = $2 FOR SHARE',
        [venueId, origin]
      );
      const photo = photos.rows[0];
      if (!photo) return { return_code: 'PHOTO_REQUIRED', message: 'Please add a picture first' };
      if (Math.min(photo.width, photo.height) < template.minPhoto) {
        return {
          return_code: 'PHOTO_TOO_SMALL',
          message: `${template.name} needs a larger picture, at least ${template.minPhoto} x ${template.minPhoto}`
        };
      }

      const active = await client.query(
        `SELECT 1 FROM videos WHERE venue_id = $1 AND origin = $2 AND status IN ('queued', 'rendering')`,
        [venueId, origin]
      );
      if (active.rows.length > 0) {
        return { return_code: 'VIDEO_IN_PROGRESS', message: 'Your last one is still being made. You can start another when it is ready' };
      }

      const allowance = await getAllowance(venueId, kind.feature, { client, origin });
      if (allowance.left < 1) {
        return { return_code: 'ALLOWANCE_USED', message: `You have made all your ${kind.word}s for this week` };
      }

      const result = await client.query(
        `INSERT INTO videos (venue_id, origin, kind, template, content, photo_path)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
        [venueId, origin, kindId, template.id, checked.content, photo.storage_path]
      );
      return { return_code: 'SUCCESS', video_id: result.rows[0].id, wasLast: allowance.left === 1 };
    });

    const { wasLast, ...reply } = answer;
    if (reply.return_code === 'SUCCESS') {
      const count = (action) => recordActivity(venueId, req.user.id, action);
      count(`${kind.feature}/create/${template.id}`);
      const { music } = checked.content.options;
      if (kindId === 'video') count(`videos/music/${music}`);
      // Worth knowing when deciding whether venues would pay for more
      if (wasLast) count(`${kind.feature}/used_whole_allowance`);
    }

    return res.json(reply);
  } catch (error) {
    console.error('create_video error:', error);
    return res.json({ return_code: 'SERVER_ERROR', message: 'An error occurred while starting that' });
  }
});

module.exports = router;

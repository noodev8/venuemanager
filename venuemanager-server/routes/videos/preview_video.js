/*
=======================================================================
API Route: preview_video
=======================================================================
Method: POST
Purpose: Returns the video as a web page for the admin's live preview: the
         same page, from the same code, that the finished video is filmed
         from. Uses the venue's current photo, or a plain panel without one.
         Nothing is saved. Requires authentication and the videos feature.
=======================================================================
Request Payload:
{
  "template": "contact-card",           // string, required
  "text": { "strapline": "...", "phone": "...", "address": "..." }, // every field of the template
  "options": { "colours": "cream", "arrive": "slide", "motion": "out" }, // one choice for every option of the template
  "spots": [{ "x": 0.5, "y": 0.6 }],    // one per spot, as fractions of the photo
  "zoom": 1.2                           // 1 to maxZoom; ignored if the template has no zoom
}

Success Response:
{
  "return_code": "SUCCESS",
  "html": "<!doctype html>..."          // file addresses start with {{API}}: put the API's address there
}

Problem with the text or position:
{ "return_code": "INVALID_TEXT", "message": "...", "field": "strapline" }
=======================================================================
Return Codes:
"SUCCESS"
"TEMPLATE_NOT_FOUND"
"MISSING_FIELDS"
"INVALID_TEXT"
"TEXT_TOO_LONG"
"INVALID_OPTION"
"INVALID_POSITION"
"TOO_MANY_REQUESTS"
"UNAUTHORIZED"
"FEATURE_NOT_ENABLED"
"VIDEOS_NOT_CONFIGURED"
"SERVER_ERROR"
=======================================================================
*/

const express = require('express');
const router = express.Router();
const { verifyToken } = require('../../middleware/auth');
const { logApiCall } = require('../../utils/apiLogger');
const { getVideoVenue, getPhoto } = require('../../utils/videos');
const { findTemplate, checkContent, build } = require('../../videos');
const { rateLimit } = require('../../utils/rateLimit');

// Far more than typing needs
const allowPreview = rateLimit(120, 60 * 1000);

router.post('/preview_video', verifyToken, async (req, res) => {
  logApiCall('preview_video');
  try {
    const access = await getVideoVenue(req.user.venue_id);
    if (!access.ok) return res.json({ return_code: access.code, message: access.message });

    if (!allowPreview(req.user.venue_id)) {
      return res.json({ return_code: 'TOO_MANY_REQUESTS', message: 'Please wait a minute, then carry on' });
    }

    const template = findTemplate(req.body.template);
    if (!template) return res.json({ return_code: 'TEMPLATE_NOT_FOUND', message: 'Template not found' });

    const checked = checkContent(template, access.brand, access.venue, req.body);
    if (!checked.ok) {
      return res.json({ return_code: checked.code, message: checked.message, field: checked.field });
    }

    const photo = await getPhoto(req.user.venue_id);
    const html = build(
      template,
      access.brand,
      checked.content,
      photo
        ? { url: `{{API}}/api/videos/files/${photo.storage_path}`, width: photo.width, height: photo.height }
        : { width: 1080, height: 1350 },
      (font) => `{{API}}/api/videos/fonts/${font}`
    );
    return res.json({ return_code: 'SUCCESS', html });
  } catch (error) {
    console.error('preview_video error:', error);
    return res.json({ return_code: 'SERVER_ERROR', message: 'An error occurred while making the preview' });
  }
});

module.exports = router;

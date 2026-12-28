/*
=======================================================================
API Route: get_videos
=======================================================================
Method: POST
Purpose: Everything the Videos page shows: the templates and their form
         fields, the current photo, how many videos and images are left
         this week, and the venue's recent ones. Requires authentication and the
         videos feature. The venue comes from the login.
=======================================================================
Request Payload: none

Success Response:
{
  "return_code": "SUCCESS",
  "templates": [{
    "id": "contact-card", "name": "Contact card", "description": "...",
    "duration": 8.9,                    // seconds
    "restAt": 8.85,                     // moment the preview should wait on, in seconds
    "minPhoto": 1080,                   // shortest side the photo needs, in pixels
    "maxZoom": 1.8,                     // 1 when the template has no zoom
    "spots": ["The part to keep in view"], // one label per point to mark on the photo
    "fields": [{ "key": "phone", "label": "Phone", "max": 20, "kind": "phone", "value": "01938 ..." }],
    "options": [{ "key": "colours", "label": "Colours", "choices": [{ "id": "cream", "label": "Cream" }], "value": "cream" }]
                                        // a colour choice also has "swatch": [background, text]; a music choice has "audio": path
  }],
  "photo": { "url": "/api/videos/files/venue-2/photos/...jpg", "width": 2000, "height": 1500 }, // or null
  "allowance": { "limit": 4, "used": 1, "left": 3, "resetsAt": "2027-01-04T00:00:00.000Z" },
  "imageAllowance": { ... },            // the same, for images
  "videos": [{
    "id": 7, "template": "Contact card",
    "kind": "video",                    // or "image"
    "status": "ready",                  // "queued", "rendering", "ready" or "failed"
    "createdAt": "...", "expiresAt": "...", // expiresAt only when ready
    "downloadUrl": "/api/videos/files/venue-2/videos/...mp4" // only when ready
  }]
}
=======================================================================
Return Codes:
"SUCCESS"
"UNAUTHORIZED"
"FEATURE_NOT_ENABLED"
"VIDEOS_NOT_CONFIGURED"
"SERVER_ERROR"
=======================================================================
*/

const express = require('express');
const router = express.Router();
const config = require('../../config/config');
const { query } = require('../../database');
const { verifyToken } = require('../../middleware/auth');
const { logApiCall } = require('../../utils/apiLogger');
const { getAllowance } = require('../../utils/allowance');
const { getVideoVenue, getPhoto } = require('../../utils/videos');
const { MAX_ZOOM, listTemplates, allTemplates } = require('../../videos');

const RECENT = 12;

router.post('/get_videos', verifyToken, async (req, res) => {
  logApiCall('get_videos');
  try {
    const venueId = req.user.venue_id;
    const access = await getVideoVenue(venueId);
    if (!access.ok) return res.json({ return_code: access.code, message: access.message });

    const { origin } = config.videos;
    const [photo, allowance, imageAllowance, recent] = await Promise.all([
      getPhoto(venueId),
      getAllowance(venueId, 'videos', { origin }),
      getAllowance(venueId, 'images', { origin }),
      query(
        `SELECT id, kind, template, status, file_path, created_at, expires_at
           FROM videos WHERE venue_id = $1 AND origin = $2
          ORDER BY created_at DESC LIMIT ${RECENT}`,
        [venueId, origin]
      )
    ]);

    return res.json({
      return_code: 'SUCCESS',
      templates: listTemplates().map((t) => ({
        id: t.id,
        name: t.name,
        description: t.description,
        duration: t.duration,
        restAt: t.restAt,
        minPhoto: t.minPhoto,
        maxZoom: t.hasZoom ? MAX_ZOOM : 1,
        spots: t.spots,
        fields: t.fields(access.venue, access.brand),
        options: t.options(access.brand)
      })),
      photo: photo && {
        url: `/api/videos/files/${photo.storage_path}`,
        width: photo.width,
        height: photo.height
      },
      allowance,
      imageAllowance,
      videos: recent.rows.map((v) => ({
        id: v.id,
        kind: v.kind,
        template: allTemplates.find((t) => t.id === v.template)?.name || 'Video',
        status: v.status,
        createdAt: v.created_at,
        expiresAt: v.status === 'ready' ? v.expires_at : null,
        downloadUrl: v.status === 'ready' ? `/api/videos/files/${v.file_path}` : null
      }))
    });
  } catch (error) {
    console.error('get_videos error:', error);
    return res.json({ return_code: 'SERVER_ERROR', message: 'An error occurred while loading videos' });
  }
});

module.exports = router;

/*
=======================================================================
API Route: files, fonts and music (videos)
=======================================================================
Method: GET
Purpose: Sends a venue's video photo, finished video or image, and the fonts
         and music the preview uses. Links work without a login, because browsers can't
         send one with a download; the long random file names can't be
         guessed. Videos download under a readable name, or play in the
         page with ?view=1. Each venue's videos can be fetched only so many
         times an hour, in case a link is shared widely.
=======================================================================
GET /api/videos/files/venue-2/photos/<24 hex>.jpg
GET /api/videos/files/venue-2/videos/<24 hex>.mp4[?view=1]
GET /api/videos/files/venue-2/images/<24 hex>.jpg[?view=1]
GET /api/videos/fonts/<name>.woff2
GET /api/videos/music/<track id>.mp3

These answer with the file, or HTTP 404 (429 over the limit): they are links,
not API calls.
=======================================================================
*/

const express = require('express');
const path = require('path');
const router = express.Router();
const { query } = require('../../database');
const { isConfigured, fullPath } = require('../../utils/videos');
const { getBrand } = require('../../videos');
const { trackFile } = require('../../videos/music');
const { recordActivity } = require('../../utils/activity');
const { rateLimit } = require('../../utils/rateLimit');

// Requests per venue per hour. Watching a video once can take several, as browsers fetch it in pieces.
const allowVideo = rateLimit(200, 60 * 60 * 1000);

const notFound = (res) => {
  if (!res.headersSent) res.status(404).type('text').send('This file is no longer available');
};

router.get('/files/:venue/:kind/:name', async (req, res) => {
  try {
    if (!isConfigured()) return notFound(res);
    const storagePath = `${req.params.venue}/${req.params.kind}/${req.params.name}`;
    let file;
    try {
      file = fullPath(storagePath);
    } catch {
      return notFound(res);
    }

    if (req.params.kind === 'photos') {
      return res.sendFile(file, { immutable: true, maxAge: '1d' }, (error) => error && notFound(res));
    }

    const result = await query(
      `SELECT venue_id, kind, template, to_char(created_at AT TIME ZONE 'Europe/London', 'YYYY-MM-DD') AS day
         FROM videos WHERE file_path = $1 AND status = 'ready'`,
      [storagePath]
    );
    const video = result.rows[0];
    if (!video) return notFound(res);
    if (!allowVideo(video.venue_id)) {
      return res.status(429).type('text').send('This has been downloaded a lot. Please try again in an hour');
    }
    // Browsers fetch a video in pieces: count only the first
    if (req.method === 'GET' && /^(bytes=0-.*)?$/.test(req.headers.range || '')) {
      recordActivity(video.venue_id, null, `${video.kind}s/${req.query.view ? 'watch' : 'download'}`);
    }
    if (req.query.view) {
      return res.sendFile(file, { maxAge: '1h' }, (error) => error && notFound(res));
    }
    const name = `${getBrand(video.venue_id)?.slug || 'video'}-${video.template}-${video.day}${path.extname(file)}`;
    return res.download(file, name, { maxAge: 0 }, (error) => error && notFound(res));
  } catch (error) {
    console.error('videos files error:', error);
    return notFound(res);
  }
});

router.get('/music/:id.mp3', (req, res) => {
  const file = trackFile(req.params.id);
  if (!file) return notFound(res);
  return res.sendFile(file, { maxAge: '1d' }, (error) => error && notFound(res));
});

router.use('/fonts', express.static(path.join(__dirname, '../../videos/fonts'), {
  index: false,
  dotfiles: 'deny',
  maxAge: '7d'
}));

module.exports = router;

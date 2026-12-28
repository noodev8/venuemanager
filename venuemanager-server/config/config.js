/*
=======================================================================
Configuration
=======================================================================
Central configuration for the Venue Manager API.
All environment variables should be accessed through this module.
=======================================================================
*/

const path = require('path');
require('dotenv').config();

module.exports = {
  // Database configuration
  db: {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT) || 5432,
    database: process.env.DB_NAME || 'venuemanager',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD
  },

  // JWT configuration
  jwt: {
    secret: process.env.JWT_SECRET,
    expiresIn: process.env.JWT_EXPIRES_IN || '7d'
  },

  // Server configuration
  server: {
    port: parseInt(process.env.PORT) || 3001
  },

  // Media storage (see docs/MEDIA.md)
  // root:         folder on disk holding venue-<id>/... files
  // baseUrl:      public URL that serves that folder (nginx in production)
  // venueLimitMb: most disk space one venue's images may use
  media: {
    root: process.env.MEDIA_ROOT,
    baseUrl: (process.env.MEDIA_BASE_URL || '').replace(/\/+$/, ''),
    venueLimitMb: parseInt(process.env.MEDIA_VENUE_LIMIT_MB) || 100
  },

  // Activity log (see utils/activity.js): how many months to keep
  activity: {
    months: parseInt(process.env.ACTIVITY_MONTHS) || 12
  },

  // Visit totals for the websites (see docs/VISITS.md): how many months to keep.
  // Just over two years, so any month can be compared with the same one a year before.
  visits: {
    months: parseInt(process.env.VISIT_MONTHS) || 25
  },

  // Videos venues make for themselves (see videos/index.js and worker/)
  // root:          folder for their photos and finished videos, never inside MEDIA_ROOT
  // origin:        names this machine; its worker only makes videos asked for here,
  //                so a test machine sharing the database can't mix with production
  // showDrafts:    'yes' also offers templates still being designed
  // expiryDays:    how long a finished video is promised for
  // renderMinutes: a video taking longer than this is stopped
  // engine:        HyperFrames' command file
  videos: {
    root: process.env.VIDEO_ROOT,
    origin: process.env.VIDEO_ORIGIN,
    showDrafts: process.env.VIDEO_DRAFT_TEMPLATES === 'yes',
    expiryDays: parseInt(process.env.VIDEO_EXPIRY_DAYS) || 7,
    renderMinutes: parseInt(process.env.VIDEO_RENDER_MINUTES) || 15,
    engine: process.env.VIDEO_ENGINE ||
      path.join(__dirname, '../video-engine/node_modules/hyperframes/dist/cli.js')
  }
};

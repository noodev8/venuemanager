/*
=======================================================================
Specials Utility
=======================================================================
Shared by the /api/specials routes.

Specials are optional per venue: a venue has them only when its
venues.admin_features includes 'specials'. The admin hides the page
without it, and these routes check it too, so the gate doesn't rely on
the admin alone.
=======================================================================
*/

const { query } = require('../database');
const { releaseImage } = require('./media');

// Most pictures one special can have
const MAX_SPECIAL_IMAGES = 3;

/**
 * Is the specials feature switched on for this venue?
 */
async function specialsEnabled(venueId) {
  const result = await query(
    `SELECT 'specials' = ANY(admin_features) AS enabled FROM venues WHERE id = $1`,
    [venueId]
  );
  return result.rows[0]?.enabled === true;
}

/**
 * Delete a picture's file once no special uses it any more.
 */
async function releaseSpecialImage(storagePath) {
  await releaseImage({ storage_path: storagePath }, async (_column, value) => {
    const refCount = await query(
      'SELECT COUNT(*) as count FROM special_images WHERE storage_path = $1',
      [value]
    );
    return parseInt(refCount.rows[0].count, 10);
  });
}

module.exports = {
  MAX_SPECIAL_IMAGES,
  specialsEnabled,
  releaseSpecialImage
};

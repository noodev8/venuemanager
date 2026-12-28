/*
=======================================================================
Allowance Utility
=======================================================================
How much of a limited feature a venue may use, for any feature that has
a limit. Each one has a normal limit per week. A current row in
venue_allowances replaces it for one venue: that is where a payment
system would record what a venue has bought, with no change needed here
or in the feature.

To limit another feature: add it to LIMITS, with a query that counts
what the venue has used since a moment in time.
=======================================================================
*/

const { query } = require('../database');

// Weeks start on Monday at midnight, UK time
const WEEK_START = `date_trunc('week', now() AT TIME ZONE 'Europe/London')`;

// Videos and images are rows of the same table. Failed ones don't count.
// Each machine counts only its own (see config.videos.origin).
const countMade = (kind) => async (run, venueId, since, { origin }) => {
  const result = await run(
    `SELECT COUNT(*)::int AS used FROM videos
      WHERE venue_id = $1 AND origin = $2 AND created_at >= $3 AND kind = $4 AND status <> 'failed'`,
    [venueId, origin, since, kind]
  );
  return result.rows[0].used;
};

const LIMITS = {
  videos: { perWeek: 4, countUsed: countMade('video') },
  images: { perWeek: 10, countUsed: countMade('image') }
};

/**
 * What a venue may use this week, and what is left.
 *
 * To check and then use some, call this inside a transaction after
 * lockAllowance(), passing that client, so two requests at once can't
 * both take the last one.
 *
 * @param {number} venueId
 * @param {string} feature - a key of LIMITS
 * @param {object} [options] - { client, ...whatever the feature's countUsed needs }
 * @returns {Promise<{limit: number, used: number, left: number, resetsAt: Date}>}
 */
async function getAllowance(venueId, feature, { client, ...details } = {}) {
  const run = client ? client.query.bind(client) : query;
  const rule = LIMITS[feature];

  const result = await run(
    `SELECT ${WEEK_START} AT TIME ZONE 'Europe/London' AS since,
            (${WEEK_START} + interval '7 days') AT TIME ZONE 'Europe/London' AS resets_at,
            (SELECT MAX(amount) FROM venue_allowances
              WHERE venue_id = $1 AND feature = $2
                AND starts_at <= now() AND (ends_at IS NULL OR ends_at > now())) AS amount`,
    [venueId, feature]
  );
  const { since, resets_at, amount } = result.rows[0];

  const limit = amount ?? rule.perWeek;
  const used = await rule.countUsed(run, venueId, since, details);
  return { limit, used, left: Math.max(0, limit - used), resetsAt: resets_at };
}

/** Make other requests for the same venue and feature wait until this transaction ends. */
async function lockAllowance(client, venueId, feature) {
  await client.query('SELECT pg_advisory_xact_lock(hashtext($1), $2)', [`allowance:${feature}`, venueId]);
}

module.exports = { getAllowance, lockAllowance };

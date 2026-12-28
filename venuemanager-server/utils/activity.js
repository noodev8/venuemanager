/*
=======================================================================
Activity Utility
=======================================================================
Counts what venues do in the admin, so we can see which features are
used: one row per venue, login, day and action. Only the name of the
action is kept, never what was typed. See docs/ACTIVITY.md.

Recording never delays or breaks the venue's own request: nothing waits
for it, and a failure is only logged.
=======================================================================
*/

const config = require('../config/config');
const { query } = require('../database');

const TODAY = `(now() AT TIME ZONE 'Europe/London')::date`;

// The day old rows were last deleted by this process
let clearedOn = '';

/** Delete rows past their time, on the first activity of each day. */
async function clearOld() {
  const today = new Date().toISOString().slice(0, 10);
  if (clearedOn === today) return;
  clearedOn = today;
  await query(`DELETE FROM activity_log WHERE day < ${TODAY} - make_interval(months => $1)`, [config.activity.months]);
}

/**
 * Count one use of something. Don't await it.
 * @param {number} venueId
 * @param {number|null} userId - null when there is no login
 * @param {string} action - 'area/what', e.g. 'videos/download'
 */
function recordActivity(venueId, userId, action) {
  query(
    `INSERT INTO activity_log (venue_id, user_id, day, action) VALUES ($1, $2, ${TODAY}, $3)
     ON CONFLICT ON CONSTRAINT activity_log_once DO UPDATE SET count = activity_log.count + 1`,
    [venueId, userId, action]
  )
    .then(clearOld)
    .catch((error) => console.error('Activity not recorded:', error.message));
}

module.exports = { recordActivity };

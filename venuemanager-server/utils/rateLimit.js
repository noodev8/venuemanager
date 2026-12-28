/*
=======================================================================
Rate Limit Utility
=======================================================================
Counts how often something happens per hour, minute, etc., so one venue
(or one shared link) can't overwhelm the server. Kept in memory: a
restart starts the counts again, which is fine for this. Anything that
must be exact, such as videos per week, belongs in the database
(see allowance.js).

  const allowPreview = rateLimit(60, 60 * 1000);   // 60 a minute
  if (!allowPreview(venueId)) return res.json({ return_code: 'TOO_MANY_REQUESTS', ... });
=======================================================================
*/

/**
 * @param {number} max - times allowed in each window
 * @param {number} windowMs - length of a window
 * @returns {(key: string|number) => boolean} counts one use; false once over the limit
 */
function rateLimit(max, windowMs) {
  let windowStart = Date.now();
  let counts = new Map();
  return (key) => {
    // Every key shares the window, so old counts are dropped all at once
    if (Date.now() - windowStart >= windowMs) {
      windowStart = Date.now();
      counts = new Map();
    }
    const count = (counts.get(key) || 0) + 1;
    counts.set(key, count);
    return count <= max;
  };
}

module.exports = { rateLimit };

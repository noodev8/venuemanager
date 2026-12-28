/*
=======================================================================
API Route: count (visits)
=======================================================================
Method: POST (body sent as text/plain, by visits/browser.js)
Purpose: Adds to a website's visit totals. Public: visitors have no login.
         The venue comes from the address of the site that sent it, never
         from the request. Only what that site is set to count is accepted
         (visits/sites.js). Nothing about the visitor is stored: their IP
         address is held in memory for a few minutes to limit repeats.
         See docs/VISITS.md.
=======================================================================
Request Payload:
["from/google", "page/menus"]          // array of strings, required, 20 at most

Success Response:
{
  "return_code": "SUCCESS"
}
=======================================================================
Return Codes:
"SUCCESS"
"INVALID_SITE"
"INVALID_VISITOR"
"INVALID_ACTIONS"
"TOO_MANY_REQUESTS"
"SERVER_ERROR"
=======================================================================
Also here: GET /api/visits/count.js, the script the websites load.
=======================================================================
*/

const path = require('path');
const express = require('express');
const router = express.Router();
const config = require('../../config/config');
const { query } = require('../../database');
const { logApiCall } = require('../../utils/apiLogger');
const { rateLimit } = require('../../utils/rateLimit');
const { siteAt } = require('../../visits/sites');

// Programs that say what they are. ("Cubot" is a make of phone.)
const BOTS = /(?<!cu)bot|crawl|spider|slurp|headless|lighthouse|pagespeed|preview|facebookexternalhit|monitor|scan|curl|wget|python|axios|node-fetch/i;

// Generous, because everyone on a venue's own wifi shares one address
const allowCount = rateLimit(300, 10 * 60 * 1000);

const MAX_ACTIONS = 20;
const TODAY = `(now() AT TIME ZONE 'Europe/London')::date`;

// The day old rows were last deleted by this process
let clearedOn = '';

/** Delete rows past their time, on the first count of each day. Don't await it. */
function clearOld() {
  const today = new Date().toISOString().slice(0, 10);
  if (clearedOn === today) return;
  clearedOn = today;
  query(`DELETE FROM visit_log WHERE day < ${TODAY} - make_interval(months => $1)`, [config.visits.months])
    .catch((error) => console.error('Old visit totals not deleted:', error.message));
}

// Each action we refused is logged once, so a page missing from sites.js gets noticed
const refused = new Set();

function readActions(body) {
  try {
    const actions = JSON.parse(body);
    const ok = Array.isArray(actions) && actions.length > 0 && actions.length <= MAX_ACTIONS;
    return ok && actions.every((action) => typeof action === 'string') ? [...new Set(actions)] : null;
  } catch {
    return null;
  }
}

router.post('/count', express.text({ type: 'text/plain', limit: '2kb' }), async (req, res) => {
  logApiCall('visits/count');
  try {
    // Which site: browsers always send this, and a page can't fake it
    const site = siteAt(req.get('origin'));
    if (!site) return res.json({ return_code: 'INVALID_SITE', message: 'Not a site we count' });

    const userAgent = req.get('user-agent');
    if (!userAgent || BOTS.test(userAgent)) {
      return res.json({ return_code: 'INVALID_VISITOR', message: 'Not counted' });
    }

    if (!allowCount(req.ip)) return res.json({ return_code: 'TOO_MANY_REQUESTS', message: 'Not counted' });

    const sent = readActions(req.body);
    if (!sent) return res.json({ return_code: 'INVALID_ACTIONS', message: 'Expected a list of actions' });

    // Keep what this site counts, drop the rest
    const actions = sent.filter((action) => site.actions.has(action));
    for (const action of sent) {
      const key = `${site.venueId} ${action.slice(0, 60)}`;
      if (!site.actions.has(action) && !refused.has(key) && refused.size < 200) {
        refused.add(key);
        console.warn('Visits: not in visits/sites.js, so not counted: venue', JSON.stringify(key));
      }
    }

    if (actions.length > 0) {
      await query(
        `INSERT INTO visit_log (venue_id, day, action)
         SELECT $1, ${TODAY}, unnest($2::text[])
         ON CONFLICT (venue_id, day, action) DO UPDATE SET count = visit_log.count + 1`,
        [site.venueId, actions]
      );
      clearOld();
    }
    return res.json({ return_code: 'SUCCESS' });

  } catch (error) {
    console.error('visits count error:', error.message);
    return res.json({ return_code: 'SERVER_ERROR', message: 'Not counted' });
  }
});

// The script itself. Browsers keep it for an hour, so changes reach every site within that.
router.get('/count.js', (req, res) => {
  res.sendFile(path.join(__dirname, '../../visits/browser.js'), { maxAge: '1h' });
});

module.exports = router;

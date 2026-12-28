/*
  What visitors have been doing on the websites (see docs/VISITS.md).
  Only reads the database.

  npm run visits          every site
  npm run visits -- 2     one venue, by id
*/

const { query, pool } = require('../database');
const { SITES, actionsFor } = require('../visits/sites');

const PERIODS = ['7 days', '30 days', '30 before', 'all'];

async function main() {
  const venueId = process.argv[2] ? Number(process.argv[2]) : null;
  // Whole days up to yesterday, so today's part-day doesn't drag the comparison down
  const result = await query(
    `WITH t AS (SELECT (now() AT TIME ZONE 'Europe/London')::date AS today)
     SELECT v.id, v.name, a.action,
            COALESCE(SUM(a.count) FILTER (WHERE a.day = today), 0)::int AS "today",
            COALESCE(SUM(a.count) FILTER (WHERE a.day < today AND a.day >= today - 7), 0)::int AS "7 days",
            COALESCE(SUM(a.count) FILTER (WHERE a.day < today AND a.day >= today - 30), 0)::int AS "30 days",
            COALESCE(SUM(a.count) FILTER (WHERE a.day < today - 30 AND a.day >= today - 60), 0)::int AS "30 before",
            COALESCE(SUM(a.count), 0)::int AS "all",
            to_char(MIN(MIN(a.day)) OVER (PARTITION BY v.id), 'DD Mon YYYY') AS since
       FROM venues v CROSS JOIN t LEFT JOIN visit_log a ON a.venue_id = v.id
      WHERE v.id = ANY($1::int[])
      GROUP BY v.id, v.name, a.action, today
      ORDER BY v.id`,
    [Object.keys(SITES).map(Number).filter((id) => venueId === null || id === venueId)]
  );

  const columns = ['today', ...PERIODS];
  for (const id of new Set(result.rows.map((r) => r.id))) {
    const rows = result.rows.filter((r) => r.id === id);
    console.log(`\n${rows[0].name}  ${SITES[id].address}`);
    if (!rows[0].since) { console.log('  Nothing counted yet'); continue; }
    console.log(`  Counting since ${rows[0].since}. "30 before" is the 30 days before those, to compare.`);

    // Anything this site counts is listed, so a 0 means nobody did it
    const table = {};
    const visits = Object.fromEntries(columns.map((c) => [c, 0]));
    for (const row of rows.filter((r) => r.action?.startsWith('from/'))) columns.forEach((c) => { visits[c] += row[c]; });
    table.visits = visits;
    for (const action of actionsFor(SITES[id])) {
      const row = rows.find((r) => r.action === action);
      table[action] = Object.fromEntries(columns.map((c) => [c, row ? row[c] : 0]));
    }
    console.table(table);
  }
  if (result.rows.length === 0) console.log('No site with that venue id in visits/sites.js');
}

main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());

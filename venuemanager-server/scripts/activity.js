/*
  What venues have been doing in the admin (see docs/ACTIVITY.md).
  Only reads the database.

  npm run activity          every venue
  npm run activity -- 2     one venue, by id
*/

const { query, pool } = require('../database');

async function main() {
  const venueId = process.argv[2] ? Number(process.argv[2]) : null;
  const result = await query(
    `SELECT v.name AS venue, a.action,
            COALESCE(SUM(a.count) FILTER (WHERE a.day > CURRENT_DATE - 7), 0)::int AS "7 days",
            COALESCE(SUM(a.count) FILTER (WHERE a.day > CURRENT_DATE - 30), 0)::int AS "30 days",
            SUM(a.count)::int AS "12 months",
            to_char(MAX(a.day), 'DD Mon YYYY') AS "last used"
       FROM activity_log a JOIN venues v ON v.id = a.venue_id
      WHERE $1::int IS NULL OR a.venue_id = $1
      GROUP BY v.id, v.name, a.action
      ORDER BY v.id, split_part(a.action, '/', 1), SUM(a.count) DESC`,
    [venueId]
  );
  if (result.rows.length === 0) console.log('Nothing recorded yet');
  for (const venue of new Set(result.rows.map((r) => r.venue))) {
    console.log(`\n${venue}`);
    console.table(
      Object.fromEntries(
        result.rows
          .filter((r) => r.venue === venue)
          .map((r) => [r.action, { '7 days': r['7 days'], '30 days': r['30 days'], '12 months': r['12 months'], 'last used': r['last used'] }])
      )
    );
  }
}

main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());

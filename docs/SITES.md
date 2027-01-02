# Sites

Every website that reads from Venue Manager. Each one lives in its own project and repo; this is
the only place that links a venue id to its site. Add a row when a new site is set up
(see `new-site-setup/checklist.md`), and keep the features column in step with `venues.admin_features`.
`npm run seo` reads the "Live at" addresses from this file (see `SEO.md`). What each site's visit counting
includes is in `venuemanager-server/visits/sites.js` (see `VISITS.md`).

| Venue id | Venue | Folder | Repo | Live at | Admin features on | Status |
|---|---|---|---|---|---|---|
| 1 | The Nags Head Inn | `D:\projects\websites\nagsheadgarthmyl\nagsheadgarthmyl-web` | `noodev8/nagsheadgarthmyl` | nagsheadgarthmyl.co.uk | menus, gallery, booking_email, facebook, instagram, hours_notice, specials (menu link shows only while there is one), videos | Paying, live |
| 2 | The Inglenook | `D:\projects\websites\inglenook\inglenook-web` | `noodev8/inglenook` | inglenookcafe.co.uk | menus, gallery, specials, hours_notice, facebook, videos | Live |

Always on for every venue: weekly opening hours, and venue name, address, phone and email.

## Not connected

- **Blend** (`D:\projects\websites\blend\blend-web`): no GitHub remote yet. Its `.env.local` still says
  `VENUE_ID=5`, but venue 5 was removed from the database on 2026-12-18. Give it a new venue row
  (and a row here) if it is connected again.

## Our own sites

- **Brookfield Web** (`D:\projects\websites\brookfieldweb`, repo `noodev8/brookfieldweb`): our own
  marketing site. Live at `www.brookfieldweb.co.uk`. Plain HTML, CSS and JS, with no venue row; it doesn't read from Venue Manager yet.
  Its portfolio images are of the Nags Head site, so update them when that site changes.
- **Noodev8** (`D:\projects\websites\noodev8`, repo `noodev8/noodev8`): the limited company's site, now a minimal one-page placeholder.
  Static HTML, no venue row, doesn't read from Venue Manager. Likely hosted on Vercel.

## Known gaps (2026-12-19)

- Nags Head: the site doesn't show TripAdvisor, so it is off in its admin.
- Nags Head: the site reads rooms and attractions, but the admin has no sidebar link for them.
- Vercel project names aren't recorded here yet.

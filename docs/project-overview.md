# Venue Manager

The platform behind Brookfield Web's customer websites: one API and admin that lets local businesses
(pubs, cafes, salons, trades and more) update their own site content.

## Structure

```
venuemanager/                    # The platform only (was "pubweb" until 2026-12-18)
├── venuemanager-server/         # API server (Express.js), deployed to the VPS
├── venuemanager-web/            # Admin UI — Venue Manager (Next.js), on Vercel
└── docs/                        # Shared documentation
```

Each website is its own project and repo under `D:\projects\websites\<name>\`,
with the site in `<name>-web/` (Vercel Root Directory) and room for `docs/`
or other apps alongside. Sites talk to the platform only through `API_URL`
and `VENUE_ID`.

- The Nags Head Inn: `websites/nagsheadgarthmyl` → github.com/noodev8/nagsheadgarthmyl
  (live at www.nagsheadgarthmyl.co.uk)
- The Inglenook: `websites/inglenook` → github.com/noodev8/inglenook

## Projects

### venuemanager-express
Backend API for the Venue Manager admin tool. Node.js + Express + PostgreSQL.

### venuemanager-web
Admin interface for venue owners to manage their content (menus, hours, rooms, etc.).

## Documentation

- `docs/API-Rules.md` - API development standards
- `docs/architecture-decisions.md` - Technical decisions and rationale
- `docs/venue-manager-brief.md` - Venue Manager project specification

## Adding a New Venue

Follow `docs/new-site-setup/checklist.md`.

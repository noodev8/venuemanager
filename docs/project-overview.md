# Online Front Door

Website platform for local businesses — pubs, cafes, salons, trades, and more. Modern websites with self-service content management.

## Structure

```
onlinefrontdoor/
├── sites/                       # Legacy: websites not yet moved out
│   └── nagsheadgarthmyl-web/    # The Nags Head Inn (Next.js)
├── pubweb-server/               # API server (Express.js)
├── pubweb-web/                  # Admin UI — Venue Manager (Next.js)
└── docs/                        # Shared documentation
```

Each website is its own project and repo under `D:\projects\websites\<name>\`,
with the site in `<name>-web/` (Vercel Root Directory) and room for `docs/`
or other apps alongside:

- The Inglenook: `websites/inglenook` → github.com/noodev8/inglenook

## Projects

### nagsheadgarthmyl-web
Public website for The Nags Head Inn, Garthmyl. Built with Next.js, TypeScript, and Tailwind CSS.

```bash
cd nagsheadgarthmyl-web
npm install
npm run dev
```

### venuemanager-express
Backend API for the Venue Manager admin tool. Node.js + Express + PostgreSQL.

### venuemanager-web
Admin interface for venue owners to manage their content (menus, hours, rooms, etc.).

## Documentation

- `docs/API-Rules.md` - API development standards
- `docs/architecture-decisions.md` - Technical decisions and rationale
- `docs/venue-manager-brief.md` - Venue Manager project specification

## Adding a New Venue

1. Copy an existing venue web folder (e.g., `nagsheadgarthmyl-web`)
2. Rename to `newvenue-web`
3. Update content and environment variables
4. Configure Venue Manager with venue data

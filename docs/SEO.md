# SEO: what every website needs

One place for the rules, for every customer website and our own. The script checks them on the live sites.

## Check the live sites

From `venuemanager-server`: `npm run seo`, or `npm run seo -- inglenook` for one site.

It takes its list from `docs/SITES.md`, only reads public pages, and changes nothing. Run it:

- after a website change goes live
- once a month, with the dependency updates

It reports pages missing from the sitemap or not opening, repeated or missing titles and descriptions,
wrong or missing main addresses, missing structured data, and opening hours that differ from Venue Manager.

## When you change a website

| Change | Also do |
|---|---|
| Add a page | Add it to the sitemap, give it its own title and description, and add it to `visits/sites.js` (see `VISITS.md`) |
| Remove or rename a page | Take the old address out of the sitemap |
| A fact changes (rooms, awards, what they serve) | Look for it in the titles and descriptions too |
| New domain | Change the site's main address (`src/lib/site.ts`), update `docs/SITES.md`, add the new address in Search Console |

Opening hours, address, phone and social links come from Venue Manager, so they need nothing.
Only state facts that are on the website itself, and never promise a position on Google.

## How the sites do it

- Customer sites (Next.js): `src/lib/site.ts`, `src/app/sitemap.ts`, `src/app/robots.ts`, and the titles,
  `canonical` and structured data in `src/app/layout.tsx`.
- Brookfield Web (plain HTML): `sitemap.xml`, `robots.txt` and the top of each page.
- The special hours notice is free text, so Google doesn't get it. For days like Christmas, the venue
  sets special hours on its Google Business Profile.

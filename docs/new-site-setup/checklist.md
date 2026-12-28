# New Site Setup Checklist

The plumbing for connecting a new website to Venue Manager. Design is open: each site gets its own look.

---

## 1. Planning

- [ ] Decide which pages/features the new site needs (menus, gallery, rooms, events, explore, contact etc.)
- [ ] Get client contact details (phone, email, social links, address)
- [ ] Get or decide on the domain name

## 2. Project

- [ ] Create the project folder `D:\projects\websites\<name>\` with the site in `<name>-web/`
      and a root `.gitignore` (one per project, at the root). Own GitHub repo when ready (`noodev8/<name>`).
- [ ] Reuse the API/data code from an existing site if useful, but not its design
- [ ] Venue data fetches must use `next: { revalidate: 300 }`, never `cache: 'force-cache'`.
      There is no Publish button: this 5-minute refresh is the only way admin changes reach
      the site. Inglenook's `src/lib/services/venue.ts` is a good example (2026-12-19).

## 3. Database

- [ ] Insert a new venue record (see SQL below)
- [ ] Add the site to `docs/SITES.md` straight away: venue id, folder, repo, domain (features: none yet)
- [ ] Generate a bcrypt password hash from the `venuemanager-server` folder:
  ```bash
  node -e "const bcrypt = require('bcrypt'); bcrypt.hash('THE_PASSWORD', 10).then(h => console.log(h))"
  ```
- [ ] Insert an `app_user` record with the hashed password (see SQL below)
- [ ] Update `.env.local` in the new site folder with the new `VENUE_ID`
- [ ] Verify the client can log into the admin tool and sees an empty venue

### SQL Templates

```sql
-- Create the venue (replace values with actual details)
INSERT INTO venues (id, name, tagline, description, address_line1, town, county, postcode, phone, email)
VALUES (
  <VENUE_ID>,
  'Venue Name',
  'Tagline here',
  'Description here',
  'Address line 1',
  'Town',
  'County',
  'POSTCODE',
  '01onal number',
  'email@venue.com'
);

-- Create the admin user (use the bcrypt hash generated above)
INSERT INTO app_user (venue_id, email, password_hash, name, role)
VALUES (
  <VENUE_ID>,
  'admin@venue.com',
  '<BCRYPT_HASH>',
  'Admin Name',
  'admin'
);
```

## 4. Site Config & Verification

- [ ] Update `src/lib/config.ts` with the new venue's details (phone, booking URL, socials)
- [ ] Verify the admin login works for the new venue
- [ ] Confirm the new site runs locally (`npm run dev`) and loads data for the correct venue

## 5. Images

- [ ] Add `remotePatterns` for `https://venuemanager.noodev8.com/media/**` to the site's `next.config.ts`
      (images uploaded through the admin are stored on the Venue Manager server — see `docs/MEDIA.md`;
      the venue's folder is created automatically on first upload)
- [ ] Verify image uploads work through the admin tool for the new venue

## 6. Server Config

- [ ] Add the new site's domain to `ALLOWED_ORIGINS` in the server `.env`
- [ ] Restart the API server to pick up CORS changes

## 7. Deploy

- [ ] Create a new Vercel project for the site (Root Directory = the `<name>-web` folder)
- [ ] Set environment variables: `API_URL` (production), `VENUE_ID`
- [ ] Check every venue-data fetch uses `next: { revalidate: 300 }` (not `cache: 'force-cache'`,
      which keeps old data until a rebuild). There is no Publish button: admin changes reach the
      site through this 5-minute refresh. `next build` should list each page with Revalidate 5m.
- [ ] Deploy and verify all pages load
- [ ] Connect the domain in Vercel and note the main address (with or without `www`; the other redirects to it)

### Google (before calling a site finished)

What each one is for, and what to do when a site changes later: `docs/SEO.md`.

- [ ] `src/lib/site.ts` with the main address, and `metadataBase` plus `alternates: { canonical: './' }` in the root layout.
      The home page needs its own `canonical: '/'`, or Vercel turns it into `/index` when it refreshes the page
- [ ] `src/app/sitemap.ts` listing every page linked in the menu, and `src/app/robots.ts` pointing to it
- [ ] A different title and description for each page
- [ ] Structured data (JSON-LD) for hours, address and phone, built from Venue Manager data. Inglenook's `layout.tsx` is a good example
- [ ] Put the main address in the site's "Live at" column in `docs/SITES.md`, then run `npm run seo` (in `venuemanager-server`) until it says "All good"
- [ ] Google Search Console: add the main address, verify, submit `sitemap.xml`, request indexing for the home page

### Visit counting

How it works: `docs/VISITS.md`.

- [ ] Add the site to `venuemanager-server/visits/sites.js`: main address, every page, and only the taps it has
      (e.g. leave out `book` if there is no online booking). Deploy the API
- [ ] Load the script in the root layout, and add the one-line notice to the footer (both in `docs/VISITS.md`)
- [ ] Check a visit shows in `npm run visits -- <VENUE_ID>`, then open the site with `?dontcount` on our own devices

## 8. Admin Features (what the owner sees)

The admin only shows an option if the venue's `admin_features` switches it on. A new venue starts
with the basics: weekly opening hours, plus venue name, address, phone and email. Everything else is off.

- [ ] List the optional features the site actually shows. Keys: `menus`, `gallery`, `specials`, `hours_notice`
      (Special Notice), `booking_email`, `facebook`, `instagram`, `tripadvisor`
      (defined in `venuemanager-web/src/lib/features.tsx`)
- [ ] For each one, change it in the admin and check it appears on the live site
- [ ] Only then switch it on:
  ```sql
  UPDATE venues SET admin_features = '{menus,gallery,hours_notice}' WHERE id = <VENUE_ID>;
  ```
- [ ] Adding a feature later: build it into the site first, check it live, then add its key
- [ ] `videos` is different: it never shows on the website. Before switching it on, the venue needs its look
      in `venuemanager-server/videos/brands.js` and an animated round logo in `videos/logos` (see `docs/VIDEOS.md`)
- [ ] For `videos`, choose 2 or 3 colour sets from the venue's website and logo, best one first. A logo alone
      may not be enough: the Nags Head's is black and white, and its burgundy comes from the website
- [ ] Update the site's row in `docs/SITES.md` with the features switched on

## 9. Post-Launch Checks

- [ ] Client can log into admin tool and manage their content
- [ ] A change made in the admin shows on the live site within about 5 minutes, with no rebuild
- [ ] Image uploads work (gallery, menus)
- [ ] All pages render correctly with real or placeholder data
- [ ] Mobile responsive check

---

## Notes

- The admin tool (Venue Manager) needs no code changes — it already supports multiple venues;
  only `admin_features` is set per venue
- Each site is an independent deployment with its own `VENUE_ID`
- Content can be skipped initially and added later through the admin tool

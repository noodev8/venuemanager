# Visit counting

Counts what visitors do on the websites: where they came from, which pages they open, and taps on
the phone number, directions, booking and so on. Totals only, no cookies, nothing about the visitor.

See it from `venuemanager-server`: `npm run visits`, or `npm run visits -- 2` for one venue.

## Where the rules are

All in `venuemanager-server/visits/`, so a change there needs no change to any website:

- `sites.js`: each venue's address, its pages, and which taps it counts. A venue without online booking
  just doesn't list `book`, and it never shows in its figures.
- `browser.js`: the script the websites load. The list at its top says what link counts as each tap.
  Using a new booking system? Add its address there.

## What is counted

One row in `visit_log` per venue, day and action, with a count. Each thing counts once per visit.

| Action | Meaning |
|---|---|
| `from/google`, `from/facebook`... | A visit, and where it came from. Added together, these are the visits |
| `from/unknown` | No source given: typed in, a bookmark, a link in a message or an app that hides it |
| `page/menus` | Opened that page |
| `tap/call`, `tap/book`... | Tapped a link of that kind. A tap on "call" isn't proof that they rang |

Say "240 visits", not "240 people": somebody who comes back tomorrow counts again. People who ring
straight from a Google listing never reach the website, so they aren't here.

Rows older than 25 months (`VISIT_MONTHS`) are deleted on the first count of each day. No cron. That keeps
any month comparable with the same month a year before.

## What isn't counted

- **Our own devices.** Open any page once with `?dontcount` on the end, on each device and each website.
  `?count` undoes it. Do it again after clearing the browser; private windows forget it.
- **Test copies.** Only the main address in `sites.js` counts, never localhost or a Vercel preview.
- **Bots.** They have to run the script, then touch the page or stay on it for 5 seconds, and not say
  they're a bot. A few will still get through.
- **Pages missing from `sites.js`.** The server log names each one once ("not in visits/sites.js").

## Adding a website

1. Add it to `visits/sites.js` and deploy the API.
2. Load the script in the root layout, just before `</body>`:
   ```tsx
   <Script src="https://venuemanager.noodev8.com/api/visits/count.js" />
   ```
3. Put a line in the footer: "We count visits to this website. No cookies, and nothing about you."
4. Open the live site, wait 5 seconds, and check it with `npm run visits`. Then use `?dontcount`.

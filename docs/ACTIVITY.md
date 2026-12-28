# Activity log

Counts what each venue does in the admin, to show which features are worth having.

See it from `venuemanager-server`: `npm run activity`, or `npm run activity -- 2` for one venue.

## What is counted

One row in `activity_log` per venue, login, day and action, with a count.

| Action | Meaning |
|---|---|
| `login` | Signed in with a password (a browser stays signed in, so this is not every visit) |
| `open/videos` | Opened a page of the admin |
| `menus/update_menu` | A successful change, named after its API route |
| `videos/create/big-text`, `images/create/big-text` | Asked for a video or image, by style |
| `videos/music/greece` | Music chosen for a video |
| `videos/watch`, `videos/download`, `images/...` | Finished ones watched or downloaded (no login on these) |
| `videos/used_whole_allowance` | Took the last one of the week |

Never what was typed, and no photos. Our own visits using a venue's login look the same as the venue's.

## How it works

- `middleware/activity.js` counts changes by itself, so new routes need nothing.
- A new admin page needs adding to `PAGES` in `routes/activity/open_page.js`.
- Anything else: `recordActivity(venueId, userId, 'area/what')`. Never wait for it; a failure is only logged.
- Rows older than 12 months (`ACTIVITY_MONTHS`) are deleted on the first activity of each day. No cron.

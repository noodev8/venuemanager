# Videos

Venues make their own short videos in the admin: pick a style, add a photo and words, press Create, and
download the MP4 when it's ready. Switched on per venue with `videos` in `venues.admin_features`.

## How it works

- **Templates** (`venuemanager-server/videos/`): each is a web page moved only by CSS. The admin's live
  preview and the finished video are the same page from the same code. `index.js` checks everything a venue
  sends; `brands.js` holds each venue's fixed look and its colour sets.
- **API** (`routes/videos/`): the photo, the preview, asking for a video, and downloads.
- **Worker** (`worker/videos.js`): a separate program that films one video at a time with HyperFrames.
  Start it with `npm run videos`. It needs FFmpeg, and HyperFrames from `npm install --prefix video-engine`.
- **Tables**: `videos` (the queue and the results), `video_photos` (each venue's one photo),
  `venue_allowances` (see below). SQL in `docs/videos.sql`.

## Limits

- 4 videos per venue per week, from Monday 00:00 UK time. Failed videos don't count. One at a time each.
- `utils/allowance.js` is the shared check for any limited feature. A row in `venue_allowances` replaces the
  normal limit for one venue, so a payment system only has to add a row:
  `INSERT INTO venue_allowances (venue_id, feature, amount, ends_at) VALUES (2, 'videos', 10, '2027-02-01');`
- Photos: JPG, PNG or WebP, up to 10 MB, at least 1080 x 1080, 20 changes a day.
- Downloads and plays: 200 requests per venue per hour (browsers use several to play a video once).
- Text: English letters, numbers and simple punctuation, with a length limit per box.
- Finished videos show a date 7 days ahead. Nothing deletes them yet.

## Settings (`venuemanager-server/.env`)

| Setting | Meaning |
|---|---|
| `VIDEO_ROOT` | Folder for photos, finished videos and music. Never inside `MEDIA_ROOT` |
| `VIDEO_ORIGIN` | Name of this machine. Its worker only makes videos asked for on it |
| `VIDEO_DRAFT_TEMPLATES=yes` | Also offer templates still marked `isDraft` |
| `VIDEO_EXPIRY_DAYS`, `VIDEO_RENDER_MINUTES` | Default 7 and 15 |
| `VIDEO_ENGINE` | HyperFrames' `cli.js`, if it isn't in `video-engine` |

Without the first two, the feature reports that it isn't set up and nothing else changes.

## Adding things

- **Venue**: an entry in `brands.js` and a logo SVG in `logos/`. The logo's animation delays must be
  `calc(var(--d,0s) - var(--t,0s))`, so a template can choose when it starts.
- **Template**: a file in `templates/`, listed in `index.js`. The admin needs no change.
- **Font**: a file in `fonts/`, an entry in `kit.js`, and its letter widths in `fonts/widths.json`
  (measured in Chrome at 1000px; text is sized from them).
- **Music**: see `music.js`. The files are not in this repo, because it is public and music licences don't
  allow passing tracks on.

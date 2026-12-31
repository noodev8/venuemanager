# Videos

Venues make their own short videos in the admin: pick a style, add a photo and words, press Create video
or Create image, and download the MP4 or JPG when it's ready. Switched on per venue with `videos` in `venues.admin_features`.

## How it works

- **Templates** (`venuemanager-server/videos/`): each is a web page moved only by CSS. The admin's live
  preview and the finished video are the same page from the same code. `index.js` checks everything a venue
  sends; `brands.js` holds each venue's fixed look and its colour sets.
- **API** (`routes/videos/`): the photo, the preview, asking for a video, and downloads.
- **Worker** (`worker/videos.js`): a separate program that films one video at a time with HyperFrames.
  An image is one still of the same page, at the moment the preview rests on (`restAt`).
  Start it with `npm run videos`. It needs FFmpeg, and HyperFrames from `npm install --prefix video-engine`.
- **Tables**: `videos` (the queue and the results; `kind` is video or image), `video_photos` (each venue's one photo),
  `venue_allowances` (see below). SQL in `docs/videos.sql`
  and `docs/activity-and-images.sql`.

## Limits

- 4 videos and 10 images per venue per week, from Monday 00:00 UK time. Failed ones don't count. One at a
  time each, of either kind.
- `utils/allowance.js` is the shared check for any limited feature. A row in `venue_allowances` replaces the
  normal limit for one venue, so a payment system only has to add a row:
  `INSERT INTO venue_allowances (venue_id, feature, amount, ends_at) VALUES (2, 'videos', 10, '2027-02-01');`
- Photos: JPG, PNG or WebP, up to 10 MB, at least 800 x 800 (1400 x 1400 for Close-up reveal), 20 changes a day.
- Downloads and plays: 200 requests per venue per hour (browsers use several to play a video once).
- Text: English letters, numbers and simple punctuation, with a length limit per box.
- Finished videos and images show a date 7 days ahead. Nothing deletes them yet.

## Settings (`venuemanager-server/.env`)

| Setting | Meaning |
|---|---|
| `VIDEO_ROOT` | Folder for photos, finished videos and music. Never inside `MEDIA_ROOT` |
| `VIDEO_ORIGIN` | Name of this machine. Its worker only makes videos asked for on it |
| `VIDEO_DRAFT_TEMPLATES=yes` | Also offer templates still marked `isDraft` |
| `VIDEO_EXPIRY_DAYS`, `VIDEO_RENDER_MINUTES` | Default 7 and 15 |
| `VIDEO_ENGINE` | HyperFrames' `cli.js`, if it isn't in `video-engine` |

Without the first two, the feature reports that it isn't set up and nothing else changes.

On the PC, `VIDEO_ROOT` is `video-files` at the top of this repo (use the full path). It is gitignored, so
GitHub has no copy of the music in it.

## Adding things

- **Venue**: an entry in `brands.js`, with 2 or 3 colour sets taken from the venue's website and logo, and a
  logo SVG in `logos/`. Venues pick from these sets rather than any colour, so the words stay readable. The logo's animation delays must be
  `calc(var(--d,0s) - var(--t,0s))`, so a template can choose when it starts.
- **Template**: a file in `templates/`, listed in `index.js`. The admin needs no change.
- **Font**: a file in `fonts/`, an entry in `kit.js`, and its letter widths in `fonts/widths.json`
  (measured in Chrome at 1000px; text is sized from them).
- **Music**: see `music.js`. The files are not in this repo, because it is public and music licences don't
  allow passing tracks on.

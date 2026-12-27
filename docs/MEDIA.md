# Media storage (replacing Cloudinary)

Shared instructions for Claude on Windows (code) and Claude on the VPS (server).
Both read this file before working on media.

**One writer:** only Windows edits and commits this file. The VPS side does not
commit or push; it reports what it did to Andreas, who passes it to Windows,
and Windows ticks the checklist. This avoids merge conflicts with code pushes.

## Status (2026-12-18)

**Done. Cloudinary is no longer used.** Every image of every website comes
from `/media/`. Both Venue Manager websites (Inglenook and the Nags Head) are live on
Vercel from their own repos with their Cloudinary code removed. No database row
needs Cloudinary. The account can be closed in a few weeks (early January 2027)
without risk. The API never contacts Cloudinary now: deleting or replacing an
image removes our own file and stops there (the Cloudinary branch only runs for
rows without a `storage_path`, and there are none). The final clean-up below is
just tidying.

## Goal

Store and serve all uploaded images from our own VPS instead of Cloudinary,
for every venue. Existing Cloudinary URLs keep working until each venue's
images are copied across, so nothing breaks while we switch.

PDF menus are not supported: no venue uses them (no PDFs stored, the admin's
PDF upload component was unused and has been removed). Add it if a venue
needs it.

## Where files live

```
/apps/media/venuemanager/                 MEDIA_ROOT
├── venue-1/                        The Nags Head Inn
│   ├── gallery/<random-id>.webp
│   └── menus/<random-id>.webp
└── venue-2/                        The Inglenook
    └── ...
```

- **Outside the server folder, on purpose.** `deploy.txt` runs `rsync --delete`
  into `/apps/production/venuemanager-server/`: anything stored in there is wiped on
  the next deploy.
- **One folder per venue**, named by venue id (ids never change; names can).
  Easy to size (`du -sh /apps/media/venuemanager/*`), back up, delete or move one client.
- **File names are random ids**, never the uploaded name: no clashes, nothing
  guessable, safe to cache forever (a replaced image gets a new name).
- The API creates `venue-<id>/<kind>/` folders itself on first upload.

## How files are served

nginx serves `MEDIA_ROOT` read-only at `https://venuemanager.noodev8.com/media/`
(existing domain and certificate, no new DNS):

```nginx
location /media/ {
    alias /apps/media/venuemanager/;
    autoindex off;
    limit_except GET HEAD { deny all; }
    add_header Cache-Control "public, max-age=31536000, immutable";
    try_files $uri =404;
}
```

The API's server block also needs `client_max_body_size 12m;` (uploads are
capped at 10 MB by the API; nginx's default of 1 MB would refuse most photos).

The API can also serve `/media/` itself (for local development). In production
nginx answers first, so that is never reached.

## How the database points at files

- New nullable column `storage_path` on `gallery_images` and `menu_images`,
  holding the path relative to `MEDIA_ROOT`, e.g. `venue-2/gallery/<24 hex>.webp`.
- `image_url` and `cloudinary_public_id` become nullable (new uploads have
  neither). A check constraint makes sure every row has one or the other.
- The API builds the URL: `storage_path` set → `MEDIA_BASE_URL/storage_path`;
  otherwise the old Cloudinary `image_url`. Sites just get a URL either way.
- Moving storage later (bigger disk, another VPS, object storage) = move the
  files and change `MEDIA_BASE_URL`. No database rewrite.
- Once every venue is moved, the Cloudinary columns are dropped in a final step.

### Migration SQL (run on the VPS, after a backup)

**Applied to production on 2026-12-18** (from Windows, after backing up both
tables to `D:\projects\backups\pubweb\2026-12-18-before-media-migration`).
All 59 existing rows verified identical; live API checked for both venues.
Additive: the old API works unchanged with it. Kept here for reference.

```sql
BEGIN;
ALTER TABLE public.gallery_images ADD COLUMN storage_path character varying(255);
ALTER TABLE public.menu_images    ADD COLUMN storage_path character varying(255);
ALTER TABLE public.gallery_images ALTER COLUMN image_url DROP NOT NULL;
ALTER TABLE public.menu_images    ALTER COLUMN image_url DROP NOT NULL;
ALTER TABLE public.gallery_images ALTER COLUMN cloudinary_public_id DROP NOT NULL;
ALTER TABLE public.menu_images    ALTER COLUMN cloudinary_public_id DROP NOT NULL;
ALTER TABLE public.gallery_images ADD CONSTRAINT gallery_images_has_file
  CHECK (storage_path IS NOT NULL OR image_url IS NOT NULL);
ALTER TABLE public.menu_images ADD CONSTRAINT menu_images_has_file
  CHECK (storage_path IS NOT NULL OR image_url IS NOT NULL);
COMMIT;
```

Undo (only works while no row has been uploaded the new way, i.e. every row
still has `image_url` and `cloudinary_public_id`):

```sql
BEGIN;
ALTER TABLE public.gallery_images DROP CONSTRAINT gallery_images_has_file;
ALTER TABLE public.menu_images    DROP CONSTRAINT menu_images_has_file;
ALTER TABLE public.gallery_images ALTER COLUMN image_url SET NOT NULL;
ALTER TABLE public.menu_images    ALTER COLUMN image_url SET NOT NULL;
ALTER TABLE public.gallery_images ALTER COLUMN cloudinary_public_id SET NOT NULL;
ALTER TABLE public.menu_images    ALTER COLUMN cloudinary_public_id SET NOT NULL;
ALTER TABLE public.gallery_images DROP COLUMN storage_path;
ALTER TABLE public.menu_images    DROP COLUMN storage_path;
COMMIT;
```

## Server settings (venuemanager-server `.env` on the VPS)

```
MEDIA_ROOT=/apps/media/venuemanager
MEDIA_BASE_URL=https://venuemanager.noodev8.com/media
MEDIA_VENUE_LIMIT_MB=100
```

Without these, uploads return `SERVER_ERROR` (old Cloudinary images still show).
Local Windows development uses its own `MEDIA_ROOT` (any local folder) and
`MEDIA_BASE_URL=http://localhost:<api port>/media`.

New server packages: `multer` (receives uploads) and `sharp` (image
processing). `npm install` in `deploy.txt` fetches them; `sharp` ships a
prebuilt Linux binary, nothing to compile.

## Upload flow

1. Admin sends the file to the API: `POST /api/media/upload_image`
   (multipart form: `file`, `kind` = `gallery`, `menus` or `specials`). Logged-in only;
   the venue comes from the login, never from the request.
2. API checks the real file type from its contents (JPEG, PNG or WebP only)
   and size (up to 10 MB). Rejected files are never written to disk.
3. `sharp` turns the photo the right way up, removes its EXIF data (including
   GPS location), caps it at 2000 × 2000 and saves WebP.
4. API returns `storage_path`; the admin passes it to the existing gallery or
   menu-image route (`upload_image` / `replace_image`), which records it.
   Those routes only accept paths in the logged-in venue's own folder.
5. Deleting or replacing an image deletes the old file once no row uses it.
   If the gallery or menu is already full, the just-uploaded file is deleted.
   The live site refreshes its data every 5 minutes (on the next visit), so a
   deleted image can show as broken there for up to that long, unless Vercel
   still has it cached. Accepted (Publish removed 2026-12-19).

During the switch those routes still accept the old Cloudinary fields
(`image_url` + `cloudinary_public_id`), so the old admin keeps working until
the new admin is live. Removed in the final clean-up.

Sites show images with Next.js `<Image>` and a `remotePatterns` entry for
`venuemanager.noodev8.com/media/**`. Vercel resizes per screen and caches, so the
VPS serves each file only occasionally.

## Keeping space under control

- Size cap + WebP at upload keeps files small. Measured on our own images
  (2026-12-18): gallery ≈ 140 KB average (up to ~600 KB for a full phone
  photo), menu pages ≈ 210 KB. A heavy venue is ~20–30 MB; the Nags Head
  would be ~7 MB. All 59 current images are a few MB.
- **Per-venue cap: `MEDIA_VENUE_LIMIT_MB` (default 100 MB).** Uploads that
  would go over it are refused with `STORAGE_LIMIT_REACHED` ("Image storage
  is full… delete some images first"). Change the `.env` value to adjust; no
  code change. Count limits stay as well: 30 gallery images per venue, 10
  images per menu (they protect the admin, page weight and Vercel's image
  allowance; raise when a venue asks).
- Delete/replace removes files, so nothing piles up from normal use.
- No new backup jobs, no dumps, no copies of copies. The media folder joins the
  **existing VPS backup method** with its existing trimming; the VPS side checks
  that method first and reports what was done.
- Monthly check (VPS side, read-only): `du -sh /apps/media/venuemanager/*` and
  `df -h /apps`; report any file on disk that no database row points to.
  Nothing is deleted automatically.
- Vercel: watch Image Optimization usage on the Hobby plan monthly.

## Switch-over order (matters)

1. **Migration SQL first.** Done 2026-12-18. (The new API reads
   `storage_path`; deployed before the migration, every read would fail.)
2. **Deploy the API** with `deploy.txt`. Old admin keeps working (old fields
   still accepted).
3. **Windows pushes the new admin** (venuemanager-web deploys from `main` on Vercel).
   Not before step 2, or uploads would fail.
4. Test an upload, replace and delete in the admin.

## Moving existing images, one venue at a time

Order: venue 2 (Inglenook) first; venue 1 (Nags Head) after a week of watching.

1. Database backup using the existing VPS backup method.
2. One-off script on the VPS: for each of that venue's rows, download the
   original from Cloudinary, process it like a new upload, save it, set
   `storage_path`. Only that venue's rows change; `image_url` is kept as it was,
   so undo = set `storage_path` back to NULL.
3. Wait about 5 minutes for the site to refresh its data (no Publish step
   since 2026-12-19).
4. Check the venue's site pages (home, gallery, menus) and the admin.
5. Delete the one-off script afterwards. It is not kept in the repo.

## Final clean-up (after every venue is moved and checked)

- Remove Cloudinary code from the server, admin and sites (including the old
  fields accepted by the upload/replace routes); remove its keys from `.env`
  files and Vercel.
- Drop `image_url` / `cloudinary_public_id` columns (backup first).
- Close the Cloudinary account.

## Why the folder is called `venuemanager`

These files belong to the Venue Manager platform (called pubweb until the rename
on 2026-12-18, see RENAME.md): its admin uploads them, its database points at
them, its API deletes them. A website that doesn't use Venue Manager keeps
its images in its own repo or storage, never here. Other projects can have
their own folder beside it (`/apps/media/<project>/`).

## Scaling, without overkill

- Websites run on Vercel, not the VPS. Pages are static and refresh their data
  every 5 minutes, only when visited (ISR, `revalidate: 300`).
  Visitors get pages and images from Vercel's cache, so a busy site adds little
  VPS load. The VPS holds only Venue Manager: API, database, media.
- Moving Venue Manager to its own VPS later: copy the API, database and
  `/apps/media/venuemanager/` across, then point `venuemanager.noodev8.com` at the new
  machine. Sites need no change (they only know `API_URL`), and stored paths
  stay valid (they are relative; the base comes from `MEDIA_BASE_URL`).
- If disk becomes the limit: move `/apps/media/venuemanager` to a bigger disk or
  object storage and change `MEDIA_BASE_URL`.

## Who does what

- **Windows**: code in `venuemanager-server` and `venuemanager-web`, and each website's
  repo. Pushes to GitHub. Keeps this file up to date.
  Never edits the VPS directly.
- **VPS**: nginx, folders and permissions, `.env` values, deploying with
  `deploy.txt`, database changes, the one-off copy script, backups and checks.
  Never edits code or commits on the VPS: code changes go through Windows and git.

## Websites

Each website has its own folder under `D:\projects\websites\<name>`, its own
Vercel project and domain, and (when Andreas asks) its own repo. Venue Manager
holds only the platform: API, admin, database, media.

| Website | Folder | Repo | Uses Venue Manager |
|---|---|---|---|
| The Nags Head Inn (venue 1) | `nagsheadgarthmyl` | `noodev8/nagsheadgarthmyl` | Yes: www.nagsheadgarthmyl.co.uk |
| The Inglenook (venue 2) | `inglenook` | `noodev8/inglenook` | Yes |
| Blend | `blend` | none yet (Andreas's choice) | No |

Blend is not in the database (venue 5 removed 2026-12-18) and shows its own
built-in text. Its code still has the old API client and a `res.cloudinary.com`
`remotePatterns` entry. Neither is used, so Blend is not affected when
Cloudinary closes. Remove both if Blend stays off Venue Manager.

## Checklist

Ticked by Windows from what the VPS side reports, with the date.

**Preparation (VPS)**
- [x] Free space: 102 GB of 116 GB free (2026-12-18)
- [x] `/apps/media/venuemanager/` created, root:root 755 (pm2 runs as root) (2026-12-18)
- [x] nginx `/media/` block + `client_max_body_size 12m;`, `nginx -t`, reloaded (2026-12-18)
- [x] Tested: 200 with immutable cache header; missing file and listing 404; POST 403 (2026-12-18)
- [x] Production `.env`: `MEDIA_ROOT`, `MEDIA_BASE_URL`, `MEDIA_VENUE_LIMIT_MB=100` (2026-12-18)
- [x] Backup: nightly `pg_backup.sh` runs `rclone sync /apps/media/venuemanager` → Drive
      `ServerBackups/media-venuemanager` (one mirror, not nightly copies). Deleted or
      replaced files move to `media-venuemanager-deleted/<date>/`, purged after 10 days.
      A failure shows FAILED on the bcweb dashboard. Restore:
      `rclone copy bcgoogle:ServerBackups/media-venuemanager /apps/media/venuemanager` (2026-12-18)

**Code (Windows)**
- [x] Migration SQL in this file, tested in a rolled-back transaction (2026-12-18)
- [x] API: `/api/media/upload_image`, file deletion, URL building from `storage_path`;
      old Cloudinary fields still accepted (2026-12-18)
- [x] API: per-venue storage cap, `MEDIA_VENUE_LIMIT_MB` default 100 (2026-12-18)
- [x] Admin: uploads go to the API instead of Cloudinary (2026-12-18)
- [x] Server lint + upload/delete/cap tests passed (2026-12-18)

**Switch over (in the order above)**
- [x] Migration SQL applied to production from Windows, backup taken, rows verified (2026-12-18)
- [x] VPS: API deployed at 8155dfe; pm2 clean; galleries and menus for venues 1 and 2
      identical to before; all 59 image URLs 200; upload route refuses requests
      without a login. Previous API kept at `/root/pubweb-server.predeploy-2026-12-18` (2026-12-18)
- [x] Windows: new admin pushed (52d6066) (2026-12-18)
- [x] Andreas: upload, replace, delete + Publish tested on Inglenook; file removed from disk
      on delete; site updated after Publish (2026-12-18)
- [x] Inglenook: 9 images copied (7 gallery 206×206, 2 menu pages); all load from
      /media/venue-2; Cloudinary URLs kept for undo; venue 1 untouched (2026-12-18)
- [x] Inglenook site repo: `remotePatterns` for `/media/` (585f139, 2026-12-18)
- [x] Inglenook Publish: new Vercel deploy hook saved for venue 2 (old project was deleted) (2026-12-18)
- [x] Inglenook site repo: Cloudinary code removed (0d8c91c); live site checked, no Cloudinary left (2026-12-18)
- [x] Nags Head (venue 1), done 2026-12-18 (moved forward from 12-25):
      `remotePatterns` live first (da72ceb); VPS copied 50 images (30 gallery, 20 menu;
      14.1 MB on Cloudinary → 10.0 MB ours; backup pubweb_backup_2026-12-18_pre-nagshead-media);
      all 50 checked against originals; Published; live site matches the before-snapshot
      (menus 114, gallery 144 image refs, all /media/); Cloudinary code removed (e0e321e).
      No image row in any venue depends on Cloudinary now.
- [x] Nags Head site moved to its own repo (`noodev8/nagsheadgarthmyl`, folder
      `nagsheadgarthmyl-web`); Vercel now builds from it (58a2dcf). Live site checked:
      all 8 pages 200, apex redirects to www, images load through `/_next/image`,
      gallery from `/media/venue-1`, no Cloudinary anywhere (2026-12-18)
- [ ] Final clean-up (see above). Wait a few weeks first (early January 2027): the
      Cloudinary URLs kept in `image_url` are the quick undo until then. Then: remove Cloudinary from the API
      (sign_upload route, utils/cloudinary.js, old fields in upload/replace routes,
      scripts/clean-cloudinary.js, the `cloudinary` package) and the admin (loader,
      remotePatterns, `/sign_upload` pattern); drop `image_url` and `cloudinary_public_id`
      (backup first); remove CLOUDINARY_* from `.env`; close the account.
      Also update Express (npm audit: body-parser); lodash goes with the cloudinary package.

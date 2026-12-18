# Media storage (replacing Cloudinary)

Shared instructions for Claude on Windows (code) and Claude on the VPS (server).
Both read this file before working on media, and tick the checklist at the bottom
when a step is done. Commit the ticks so the other side sees them after `git pull`.

## Goal

Store and serve all uploaded images and PDFs from our own VPS instead of
Cloudinary, for every venue. Existing Cloudinary URLs keep working until each
venue's images are copied across, so nothing breaks while we switch.

## Where files live

```
/apps/media/pubweb/                 MEDIA_ROOT
├── venue-1/                        The Nags Head Inn
│   ├── gallery/<random-id>.webp
│   ├── menus/<random-id>.webp
│   └── pdf/<random-id>.pdf
└── venue-2/                        The Inglenook
    └── ...
```

- **Outside the server folder, on purpose.** `deploy.txt` runs `rsync --delete`
  into `/apps/production/pubweb-server/`: anything stored in there is wiped on
  the next deploy.
- **One folder per venue**, named by venue id (ids never change; names can).
  Easy to size (`du -sh /apps/media/pubweb/*`), back up, delete or move one client.
- **File names are random ids**, never the uploaded name: no clashes, nothing
  guessable, safe to cache forever (a replaced image gets a new name).

## How files are served

nginx serves `MEDIA_ROOT` read-only at `https://pubweb.noodev8.com/media/`
(existing domain and certificate, no new DNS):

```nginx
location /media/ {
    alias /apps/media/pubweb/;
    autoindex off;
    limit_except GET HEAD { deny all; }
    add_header Cache-Control "public, max-age=31536000, immutable";
    try_files $uri =404;
}
```

The API's server block also needs `client_max_body_size 25m;` for uploads.

## How the database points at files

- New nullable column `storage_path` on `gallery_images` and `menu_images`,
  holding the path relative to `MEDIA_ROOT`, e.g. `venue-2/gallery/k3f9q2.webp`.
- `cloudinary_public_id` becomes nullable (new uploads don't have one).
- The API builds the URL: `storage_path` set → `MEDIA_BASE_URL/storage_path`;
  otherwise the old Cloudinary `image_url`. Sites just get a URL either way.
- Moving storage later (bigger disk, another VPS, object storage) = move the
  files and change `MEDIA_BASE_URL`. No database rewrite.
- Once every venue is moved, the Cloudinary columns are dropped in a final step.

## Server settings (pubweb-server `.env` on the VPS)

```
MEDIA_ROOT=/apps/media/pubweb
MEDIA_BASE_URL=https://pubweb.noodev8.com/media
```

Local Windows development uses its own `MEDIA_ROOT` (any local folder) and
`MEDIA_BASE_URL=http://localhost:<api port>/media`.

## Upload flow

1. Admin sends the file to the API (`POST /api/media/upload`, logged-in only;
   venue comes from the login token, never from the request).
2. API checks the real file type (JPEG, PNG, WebP, PDF only) and size
   (images up to 10 MB, PDFs up to 20 MB in).
3. Images: `sharp` caps them at 2000 × 2000 and saves WebP (typically
   150–400 KB). PDFs are stored as they are.
4. API saves the file under the venue's folder and returns `storage_path`.
5. Deleting or replacing an image in the admin deletes the old file too.

Sites show images with Next.js `<Image>` and a `remotePatterns` entry for
`pubweb.noodev8.com/media/**`. Vercel resizes per screen and caches, so the
VPS serves each file only occasionally.

## Keeping space under control

- Size cap + WebP at upload keeps files small (all 72 current images ≈ 20–30 MB).
- Delete/replace removes files, so nothing piles up from normal use.
- No new backup jobs, no dumps, no copies of copies. The media folder joins the
  **existing VPS backup method** with its existing trimming; the VPS side checks
  that method first and records here what was done.
- Monthly check (VPS side, read-only): `du -sh /apps/media/pubweb/*` and
  `df -h /apps`; report any file on disk that no database row points to.
  Nothing is deleted automatically.
- Vercel: watch Image Optimization usage on the Hobby plan monthly.

## Moving existing images, one venue at a time

Order: venue 2 (Inglenook) first; venue 1 (Nags Head) after a week of watching.

1. Database backup using the existing VPS backup method.
2. One-off script on the VPS: for each of that venue's rows, download the
   original from Cloudinary, process it like a new upload, save it, set
   `storage_path`. Only that venue's rows change; `image_url` is kept as it was,
   so undo = set `storage_path` back to NULL.
3. Check the venue's site pages (home, gallery, menus) and the admin.
4. Delete the one-off script afterwards. It is not kept in the repo.

## Final clean-up (after every venue is moved and checked)

- Remove Cloudinary code from the server, admin and sites; remove its keys from
  `.env` files and Vercel.
- Drop `image_url` / `cloudinary_public_id` columns (backup first).
- Close the Cloudinary account.

## Why the folder is called `pubweb`

These files belong to the pubweb platform: its admin uploads them, its database
points at them, its API deletes them. A website that doesn't use pubweb keeps
its images in its own repo or storage, never here. Other projects can have
their own folder beside it (`/apps/media/<project>/`).

## Scaling, without overkill

- Websites run on Vercel, not the VPS, and are built at publish time (ISR off).
  Visitors get pages and images from Vercel's cache, so a busy site adds little
  VPS load. The VPS holds only pubweb: API, database, media.
- Moving pubweb to its own VPS later: copy the API, database and
  `/apps/media/pubweb/` across, then point `pubweb.noodev8.com` at the new
  machine. Sites need no change (they only know `API_URL`), and stored paths
  stay valid (they are relative; the base comes from `MEDIA_BASE_URL`).
- If disk becomes the limit: move `/apps/media/pubweb` to a bigger disk or
  object storage and change `MEDIA_BASE_URL`.

## Who does what

- **Windows**: code in `pubweb-server` and `pubweb-web`, and each site repo
  (e.g. `noodev8/inglenook`). Pushes to GitHub. Never edits the VPS directly.
- **VPS**: nginx, folders and permissions, `.env` values, deploying with
  `deploy.txt`, database changes, the one-off copy script, backups and checks.
  Never edits code on the VPS: code changes go through Windows and git.

## Checklist

Tick with `[x]`, add the date and anything the other side needs to know.

**Preparation (VPS)**
- [ ] Report free space: `df -h /apps`, and how the existing backup method works
- [ ] Create `/apps/media/pubweb/` owned by the user pm2 runs as; nginx can read
- [ ] Add the `/media/` location and `client_max_body_size 25m;` to nginx; `nginx -t`; reload
- [ ] Test: a file placed in `/apps/media/pubweb/` loads at `https://pubweb.noodev8.com/media/<file>`, then remove it
- [ ] Add `MEDIA_ROOT` and `MEDIA_BASE_URL` to the production `.env`
- [ ] Add `/apps/media/pubweb` to the existing backup method (record how)

**Code (Windows)**
- [ ] Migration SQL: add `storage_path`, make `cloudinary_public_id` nullable (+ undo SQL)
- [ ] API: `/api/media/upload`, file deletion, URL building from `storage_path`
- [ ] Admin: uploads go to the API instead of Cloudinary
- [ ] Lint + build; push

**Switch over (VPS, then Windows)**
- [ ] Apply the migration SQL (backup first)
- [ ] Deploy the API with `deploy.txt`
- [ ] Test a new upload and delete in the admin on a test menu/gallery image
- [ ] Inglenook: copy images across; check site + admin
- [ ] Inglenook site repo: `remotePatterns` for `/media/`, remove Cloudinary loader; deploy
- [ ] One week later: Nags Head copy; check site + admin; update its site code
- [ ] Final clean-up (see above)

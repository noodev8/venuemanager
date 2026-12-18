# Rename pubweb → venuemanager

Shared checklist for Andreas, Claude on Windows and Claude on the VPS.
Done in one sitting: a half-renamed system is worse than no rename.

**One writer:** only Windows edits and commits this file (same rule as
MEDIA.md). The VPS side reports what it did to Andreas, who passes it on.

## New names

| What | Old | New |
|---|---|---|
| GitHub repo | `noodev8/pubweb` | `noodev8/venuemanager` |
| Windows folder | `D:\projects\pubweb` | `D:\projects\venuemanager` |
| Subfolders | `pubweb-server/`, `pubweb-web/` | `venuemanager-server/`, `venuemanager-web/` |
| Domain | `pubweb.noodev8.com` | `venuemanager.noodev8.com` |
| VPS clone | `/apps/pubweb` | `/apps/venuemanager` |
| VPS production | `/apps/production/pubweb-server` | `/apps/production/venuemanager-server` |
| VPS media | `/apps/media/pubweb` | `/apps/media/venuemanager` |
| pm2 process | `pubweb-prod` | `venuemanager-prod` |
| Database | `pubweb` | `venuemanager` |
| Database user | `pubweb_user` | `venuemanager_user` |
| Drive backup folders | `media-pubweb`, `media-pubweb-deleted` | `media-venuemanager`, `media-venuemanager-deleted` |

The admin's Vercel project is already called `venuemanager`. The admin UI
already says "Venue Manager".

## 0. Checks before the sitting (VPS, read-only)

- [x] `pubweb_user`'s password is SCRAM: survives the rename. PostgreSQL 16.16.
      DB owner is `postgres`. No open connections (the pool connects on demand) (2026-12-18)
- [x] Everything on the VPS that names pubweb, reported by VPS (2026-12-18):
      - **`/etc/postgresql/16/main/pg_hba.conf:137`** `host pubweb pubweb_user 0.0.0.0/0 md5`.
        The API (and Windows) connect by public IP, so only this line lets them in.
        Must be renamed + postgres reloaded in step 2, before the API starts.
      - `/apps/scripts/db-maint/pg_backup.sh`: line 37 DATABASES "pubweb" (dump file
        names follow), 104 MEDIA_DIR, 105-106 Drive folders, comments/messages; also
        `db-maint/README.md:41-45`. Crontab path has no pubweb in it.
      - bcweb backup monitor: nothing pubweb-specific (reads the OK/FAILED log row).
      - nginx `/etc/nginx/sites-available/pubweb.noodev8.com` (+ sites-enabled link):
        server_name ×2, `/media/` alias, cert paths, host redirect. Certbot renewal
        `/etc/letsencrypt/renewal/pubweb.noodev8.com.conf`.
      - pm2 `pubweb-prod` (id 4), cwd `/apps/production/pubweb-server`; in `dump.pm2`;
        startup via `pm2-root.service`. No ecosystem file.
      - Production `.env`: DB_NAME, DB_USER, MEDIA_ROOT, MEDIA_BASE_URL.
      - `/root/server-rebuild/README.md` (lines 17, 66, 90-93, 120) and its `snapshot/`
        (the backup's snapshot step refreshes it; README needs a manual edit).
      - Cloudinary folder names `pubweb/gallery`, `pubweb/menus` in the Cloudinary code:
        real paths in old URLs; they go with the January Cloudinary clean-up.
      - No other app uses the pubweb DB or domain. `/root/*bak*` leftovers: no action.

## 1. Prepare (no downtime)

- [x] Andreas: DNS A record `venuemanager.noodev8.com` → 217.154.35.5 (2026-12-18)
- [x] VPS: new cert `venuemanager.noodev8.com` covering both names (old `pubweb` cert
      still there, unused). nginx site file (still named `pubweb.noodev8.com`): both
      names in `server_name`, new cert paths, http→https redirect for both. Backup
      `/root/pubweb.noodev8.com.nginx.bak-2026-12-18-step1`. Checked on both names:
      /health 200, media 200 with immutable header, listing/missing 404, POST 403,
      http→https 301 (2026-12-18)
- [x] Windows: `venuemanager.noodev8.com/media/**` added to `remotePatterns`, old kept:
      admin 5489669, Inglenook 8e3d25a, Nags Head cea1e4f. After the Vercel builds:
      both sites and the admin load; images load via both names (2026-12-18)

## 2. VPS switch (admin offline a few minutes; sites unaffected)

- [x] Database backup (existing method), then `pm2 stop pubweb-prod`.
- [x] `ALTER DATABASE pubweb RENAME TO venuemanager;`
      `ALTER ROLE pubweb_user RENAME TO venuemanager_user;` (SCRAM: password kept).
- [x] `pg_hba.conf:137` → `host venuemanager venuemanager_user 0.0.0.0/0 md5`;
      `systemctl reload postgresql`. Must happen before the API starts.
- [x] Move `/apps/pubweb`, `/apps/production/pubweb-server`, `/apps/media/pubweb`
      to the new names. (The clone's git remote changes in step 3, after the GitHub
      rename; until then `git pull` still uses the old address.)
- [x] `.env`: `DB_NAME`, `DB_USER`, `MEDIA_ROOT=/apps/media/venuemanager`,
      `MEDIA_BASE_URL=https://venuemanager.noodev8.com/media`.
- [x] nginx: `/media/` alias → `/apps/media/venuemanager/`; rename the site file
      to `venuemanager.noodev8.com` (and its sites-enabled link); `nginx -t`; reload.
- [x] `pg_backup.sh` (DATABASES, MEDIA_DIR, Drive folders, messages) and
      `db-maint/README.md`; rename the Drive folders. `/root/server-rebuild/README.md`.
- [x] `pm2 delete pubweb-prod`, start as `venuemanager-prod`, `pm2 save`,
      refresh startup. Check the API on both names.
- Done 2026-12-18; API down ~2 min (20:16-20:18 UTC). Pre-rename DB backup
  `/apps/backups/pubweb_backup_prerename_2026-12-18-2015.dump.gz` (+ Drive; trimmed
  automatically after 3/10 days). File backups in `/root/*-2026-12-18-rename` and
  `*-step2`. No `media-pubweb` Drive folders existed yet (first media sync is tonight),
  so nothing to rename. pm2 process recreated from a clean env (the first start had
  picked up the VPS Claude session's variables); dump.pm2 clean. Full backup not run:
  check the bcweb dashboard after tonight's 01:00 run. `pg_backup.sh` changes are
  uncommitted in the `/apps/scripts` repo.
  Checked by VPS: gallery/menus/venue for venues 1 and 2 byte-identical apart from
  image URLs, now all 59 on `venuemanager.noodev8.com/media/` and 200. Checked from
  Windows: /health 200 on both names; galleries 30 + 7 images, none on the old
  domain; both sites 200.

## 3. Windows, GitHub, Vercel (together)

- [x] Andreas: rename the repo on GitHub.
- [x] Windows: rename the folder and subfolders; update the git remote, package
      names, docs, comments, CLAUDE.md, `.vercelignore`, `deploy.txt`; move
      Claude's memory to the new project path. Site repos: comments.
      Windows `.env`: DB_NAME, DB_USER (Windows connects to production too).
- [x] Andreas, Vercel: admin Root Directory → `venuemanager-web`; API address
      variable for the admin and both sites → `https://venuemanager.noodev8.com`.
- [x] VPS: clone's git remote → `https://github.com/noodev8/venuemanager.git`; `git pull`.
- [x] Windows: push.
- Done 2026-12-18. GitHub renamed (old URL redirects). Vercel admin: Root Directory
  `venuemanager-web`, `NEXT_PUBLIC_API_URL` new domain, Cloudinary variables deleted
  (no code reads them). Inglenook and Nags Head: `API_URL` new domain, redeployed.
  Windows: 01dbe8f (subfolders, names, docs, deploy.txt now `pm2 restart
  venuemanager-prod`), site comments c32b968 / 31bc9da; local `.env` DB name/user
  (login checked); memory copied to the new project path. Admin bundle uses only
  the new domain. VPS: remote `git@github.com:noodev8/venuemanager.git`, deployed
  01dbe8f (6 files, nothing deleted), restarted from a clean env, pm2 saved;
  /health 200 on both names; galleries 30 + 7 on the new domain.

## 4. Publish and check

- [x] Inglenook and the Nags Head rebuilt with the new `API_URL` (Vercel redeploy,
      same as Publish): menus and gallery images all from `venuemanager.noodev8.com`;
      Nags Head 8 pages 200, gallery 144 / menus 114 image refs as before (2026-12-18)
- [x] Admin logs in; upload, replace, delete work; file appears/disappears
      under `/apps/media/venuemanager` (2026-12-18). Andreas logged in and, on the
      venue 2 gallery, did upload + delete, then upload, replace, delete; VPS watched
      the folder: each file appeared/was swapped/removed on disk at the right moment,
      URLs 200 then 404, venue 2 back to 7 rows (ids 59-65) and the same files as
      before; `/apps/media/pubweb` absent; pm2 logs clean throughout. From Windows:
      galleries 30 + 7, all on the new domain and 200.
- [x] Both sites: all pages 200; images from the new domain (2026-12-18)
- [x] Next backup (or a manual run) reports OK on the bcweb dashboard (2026-12-18).
      Manual run by VPS with a cron-like env, 21:00-21:08, exit 0, no warnings;
      bclog row OK. `venuemanager_backup_2026-12-18.dump.gz` 20,831 bytes (pre-rename
      dump 20,829), on Drive. Drive `media-venuemanager` created, 59 files = disk.
      `media-venuemanager-deleted` appears on the first sync that removes a file.
      Old `pubweb_backup_*` dumps age out (3 days local, 10 on Drive).
      `pg_backup.sh` + README changes committed and pushed by VPS with Andreas's OK:
      a132647 in `noodev8/scripts`.

## 5. Remove the old name

- [ ] Remove `pubweb.noodev8.com` from nginx, DNS and every `remotePatterns`;
      certificate: `certbot certonly --nginx --cert-name venuemanager.noodev8.com
      -d venuemanager.noodev8.com` (drops pubweb), then
      `certbot delete --cert-name pubweb.noodev8.com`.
      remotePatterns done 2026-12-18: admin ce64281, Inglenook 7b02d53, Nags Head
      ee8e0e5. After the Vercel builds: both sites' home/menus/contact/gallery 200,
      gallery images through `/_next/image` 200 (Nags Head 12, Inglenook 7), the old
      domain now refused (400), no pubweb in the HTML. Admin checked by Andreas.
      VPS done 2026-12-18 with Andreas's OK: nginx backup
      `/root/nginx-backups/venuemanager.noodev8.com.20261218-211617`; cert reissued for
      `venuemanager.noodev8.com` only (expires 2027-03-18); pubweb out of both
      server_name lines and the redirect; old cert deleted; /health 200, media 200,
      http→https 301, `certbot renew --dry-run` OK for all 6 certs; no pubweb left
      under /etc/nginx or /etc/letsencrypt. From Windows: the old name now fails TLS.
      Still to do: Andreas deletes the DNS record.
- [x] `git grep -i pubweb` in all three repos returns nothing (MEDIA.md and this
      file excepted, as history; the Cloudinary code until the January clean-up).
      Checked 2026-12-18: the sites have none; venuemanager only the Cloudinary code
      and docs (cloudinary-optimisation, deployment-checklist preset, get_gallery
      example), plus history notes in project-overview.md and LEAFLET_DRAFT.md.
- [ ] Delete pre-rename backups after a week.

**Undo, up to step 3:** rename back. The old domain keeps working until step 5.

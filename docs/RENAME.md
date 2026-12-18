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

- [ ] How `pubweb_user`'s password is stored
      (`SELECT rolpassword LIKE 'SCRAM%' FROM pg_authid WHERE rolname='pubweb_user';`).
      SCRAM survives a rename; MD5 is cleared and must be set again right after.
- [ ] Everything on the VPS that names pubweb: `pg_backup.sh`, the bcweb backup
      monitor, crontab, nginx sites, pm2 list/startup, other `.env` files,
      log rotation. Report the list; change nothing yet.

## 1. Prepare (no downtime)

- [ ] Andreas: DNS record `venuemanager.noodev8.com` → the VPS (same as `pubweb`).
- [ ] VPS: nginx answers on both names; certificate for the new name;
      `nginx -t`; reload. Check the API and `/media/` respond on the new name.
- [ ] Windows: add `venuemanager.noodev8.com/media/**` to `remotePatterns` in the
      admin and both site repos, keeping the old entry. Push. Sites unchanged.

## 2. VPS switch (admin offline a few minutes; sites unaffected)

- [ ] Database backup (existing method), then `pm2 stop pubweb-prod`.
- [ ] `ALTER DATABASE pubweb RENAME TO venuemanager;`
      `ALTER ROLE pubweb_user RENAME TO venuemanager_user;`
      (reset its password if it was MD5).
- [ ] Move `/apps/pubweb`, `/apps/production/pubweb-server`, `/apps/media/pubweb`
      to the new names. Point the clone's git remote at `noodev8/venuemanager`.
- [ ] `.env`: `DB_NAME`, `DB_USER`, `MEDIA_ROOT=/apps/media/venuemanager`,
      `MEDIA_BASE_URL=https://venuemanager.noodev8.com/media`.
- [ ] nginx: `/media/` alias → `/apps/media/venuemanager/`; reload.
- [ ] Backup script: database name and media path; rename the Drive folders.
- [ ] `pm2 delete pubweb-prod`, start as `venuemanager-prod`, `pm2 save`,
      refresh startup. Check the API on both names.

## 3. Windows, GitHub, Vercel (together)

- [ ] Andreas: rename the repo on GitHub.
- [ ] Windows: rename the folder and subfolders; update the git remote, package
      names, docs, comments, CLAUDE.md, `.vercelignore`, `deploy.txt`; move
      Claude's memory to the new project path. Site repos: comments.
- [ ] Andreas, Vercel: admin Root Directory → `venuemanager-web`; API address
      variable for the admin and both sites → `https://venuemanager.noodev8.com`.
- [ ] Windows: push.

## 4. Publish and check

- [ ] Publish Inglenook and the Nags Head.
- [ ] Admin logs in; upload, replace, delete work; file appears/disappears
      under `/apps/media/venuemanager`.
- [ ] Both sites: all pages 200; images from the new domain.
- [ ] Next backup (or a manual run) reports OK on the bcweb dashboard.

## 5. Remove the old name

- [ ] Remove `pubweb.noodev8.com` from nginx, DNS and every `remotePatterns`.
- [ ] `git grep -i pubweb` in all three repos returns nothing (MEDIA.md and this
      file excepted, as history).
- [ ] Delete pre-rename backups after a week.

**Undo, up to step 3:** rename back. The old domain keeps working until step 5.

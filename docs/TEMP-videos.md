# Client-made videos in Venue Manager

**Goal:** a client picks a template, uploads one photo, types a few words, presses Create, comes back later and downloads the video.
Temporary working document: tick things off as we go, delete it when the feature is finished. This repo is public, so no server details here.

## The screen
- New "Videos" page, only for venues with `videos` switched on. The API checks this as well.
- Steps: choose a template, add the photo, type the words, watch the preview, press Create.
- After Create: "Thanks, we're making your video. It usually takes a few minutes, so please come back shortly." A Refresh button checks again.
- The list below shows each video as Waiting, Making, Ready (Download) or Failed (try again), with "available until" its date.

## Templates, built in this order
- **Contact card:** strapline, phone, address. Already works in HyperFrames for both venues.
- **Big text:** a headline and a smaller line over the photo, for offers and notices. New design.
- **Close-up reveal:** two close-ups, then the whole dish with its name. Rebuilt without the 3D effect; the client marks the two close-ups on the photo.
- Music is optional, five tracks. Logo, colours, fonts and timing are set by us for each venue.

## Keeping the text safe
- English letters, numbers, spaces and `. , ' " & ! ? £ % : / - ( )` only. No emoji, line breaks or web code.
- Each box has a character limit and a counter, tested with the widest letters. The API applies the same rules.

## Photo and server limits
- One current photo per venue; a new upload replaces it. A video being made keeps its own copy.
- JPG, PNG or WebP, up to 10 MB, at least 1080 x 1080, with a cap on total pixels and on uploads per day.
- One video made at a time on the whole server, one in the queue per venue, with a time limit on each.
- Videos and their photos live in their own folder, outside the images folder and the nightly backup.

## Four a week, ready for payments later
- Four per venue per week, resetting Monday 00:00 UK time. The page shows "2 of 4 left, resets Monday" and Create switches off at zero.
- Failed videos don't count. The API counts under a lock, so double-clicks can't get past it.
- One shared allowance check that any feature can use. A small `venue_allowances` table can raise a venue's limit; Stripe would later write to that table, with no change to the video code. No Stripe work now.
- Each video stores an expiry date 7 days ahead. Nothing is deleted until we add the cron job.

## Order of work
1. Back up the database, then add the new tables: `videos`, `video_photos`, `venue_allowances`. No existing table changes.
2. API, screen and contact card on this PC, making real videos and testing as the Inglenook. PC and server requests are kept apart.
3. Server speed test between 04:00 and 06:00 UTC, clear of the nightly jobs, capped at 1 CPU and 1.5 GB, checking the API before, during and after.
4. Pass (under 10 minutes a video, API no slower): deploy the API and worker, then the admin, then switch on the Inglenook.
5. Big text, then close-up reveal, each tested the same way before going live.

## If something goes wrong
- Speed test fails or the API slows: stop, remove the worker, leave the feature off, and carry on building on this PC.
- Never overnight: rebooting the server (one is pending), Nags Head data, other apps, deleting anything I didn't create.

## Progress (approved by Andreas 28 Dec 2026)
- [x] Database backed up, new tables added
- [x] API: allowance check, photo upload, preview, create, list, download
- [x] Worker making real videos on the PC
- [x] Admin page, desktop and phone
- [x] Contact card tested end to end on the PC
- [x] Big text (built and tested)
- [x] Close-up reveal (the same)
- [x] Extra choices: colours, picture movement, how the picture arrives, music
- [x] Page polish: style thumbnails, listen to music, watch videos, drag and drop, updates by itself
- [x] Limits on downloads and previews, and a cap on video file size
- [ ] Server speed test
- [ ] Deployed, Inglenook switched on (all three styles)
- [ ] Music files copied to the server (not in this repo, see docs/VIDEOS.md)
- [ ] Test entries removed, this file deleted

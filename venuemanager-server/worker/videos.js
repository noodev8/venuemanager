/*
=======================================================================
Video worker
=======================================================================
A separate program from the API: takes the oldest waiting video, makes it
with HyperFrames, and goes back for the next. One at a time. An image is
one still of the same page, at the moment the preview rests on.

Start: npm run videos   (needs the same .env as the API, plus FFmpeg and
       HyperFrames: npm install --prefix video-engine)

It only takes videos asked for on its own machine (VIDEO_ORIGIN), and a
database lock means a second copy started by mistake stops straight away.
A video interrupted by a restart is tried once more.
=======================================================================
*/

const fs = require('fs/promises');
const os = require('os');
const path = require('path');
const { spawn, execFile } = require('child_process');
const sharp = require('sharp');
const config = require('../config/config');
const { query, getClient, pool } = require('../database');
const { isConfigured, fullPath, newPath, releasePhoto } = require('../utils/videos');
const { getBrand, allTemplates, build } = require('../videos');
const { WIDTH, HEIGHT } = require('../videos/kit');
const { NO_MUSIC, trackFile } = require('../videos/music');

const WAIT_MS = 5000;
const MAX_ATTEMPTS = 2;
const { origin, engine, renderMinutes, expiryDays } = config.videos;

let stopping = false;
let rendering = null; // the HyperFrames process, while there is one

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const log = (...message) => console.log(new Date().toISOString(), ...message);

/** Stop HyperFrames and the browser and encoder it started. */
function stopRender(child) {
  if (process.platform === 'win32') {
    execFile('taskkill', ['/pid', String(child.pid), '/T', '/F'], () => {});
  } else {
    // A negative id means the whole group it leads (see detached below)
    try { process.kill(-child.pid, 'SIGKILL'); } catch { /* already gone */ }
  }
}

/** Run HyperFrames in a folder. Rejects if it fails or takes too long. */
function hyperframes(dir, args) {
  return new Promise((resolve, reject) => {
    // Only what it needs: no database password or login secret
    const keep = ['PATH', 'Path', 'HOME', 'USERPROFILE', 'LOCALAPPDATA', 'APPDATA', 'SystemRoot', 'TEMP', 'TMP', 'TMPDIR',
      'HYPERFRAMES_BROWSER_PATH', 'HYPERFRAMES_FFMPEG_PATH', 'HYPERFRAMES_FFPROBE_PATH', 'HYPERFRAMES_CHROME_SANDBOX'];
    const env = Object.fromEntries(keep.filter((k) => process.env[k]).map((k) => [k, process.env[k]]));
    Object.assign(env, {
      HYPERFRAMES_NO_TELEMETRY: '1',
      DO_NOT_TRACK: '1',
      HYPERFRAMES_NO_UPDATE_CHECK: '1',
      HYPERFRAMES_SKIP_SKILLS: '1',
      HYPERFRAMES_NO_AUTO_INSTALL: '1',
    });

    const child = spawn(
      process.execPath,
      [engine, ...args],
      { cwd: dir, env, detached: process.platform !== 'win32', stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true }
    );
    rendering = child;

    let tail = '';
    const collect = (data) => { tail = (tail + data).slice(-2000); };
    child.stdout.on('data', collect);
    child.stderr.on('data', collect);

    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; stopRender(child); }, renderMinutes * 60 * 1000);
    const finish = (error) => {
      clearTimeout(timer);
      rendering = null;
      if (error) reject(error); else resolve();
    };
    child.on('error', finish);
    child.on('close', (code) => {
      if (timedOut) finish(new Error(`Took longer than ${renderMinutes} minutes`));
      else if (code !== 0) finish(new Error(`HyperFrames stopped with code ${code}: ${tail.trim()}`));
      else finish();
    });
  });
}

/** Put a track under a silent video, fading out at the end. The picture is not touched. */
function addMusic(silent, track, seconds, output) {
  return new Promise((resolve, reject) => {
    execFile(
      process.env.HYPERFRAMES_FFMPEG_PATH || 'ffmpeg',
      ['-v', 'error', '-i', silent, '-i', track, '-map', '0:v', '-map', '1:a', '-c:v', 'copy',
        '-af', `afade=t=in:d=0.1,afade=t=out:st=${seconds - 1.5}:d=1.5`,
        '-c:a', 'aac', '-b:a', '160k', '-t', String(seconds), '-movflags', '+faststart', output],
      { timeout: 60000, windowsHide: true },
      (error) => (error ? reject(error) : resolve())
    );
  });
}

/** Length of a video in seconds, which also proves it can be read. */
function videoSeconds(file) {
  return new Promise((resolve, reject) => {
    execFile(
      process.env.HYPERFRAMES_FFPROBE_PATH || 'ffprobe',
      ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'format=duration', '-of', 'csv=p=0', file],
      { timeout: 30000, windowsHide: true },
      (error, stdout) => (error ? reject(error) : resolve(Number(stdout.trim())))
    );
  });
}

/** Film the page in a folder. Returns the finished file. */
async function makeVideo(dir, template, { music }) {
  let made = path.join(dir, 'video.mp4');
  await hyperframes(dir, ['render', dir, '--output', made, '--workers', '1', '--max-bitrate', '6M', '--no-best-effort', '--quiet']);

  if (music !== NO_MUSIC) {
    const track = trackFile(music);
    if (!track) throw new Error(`Music file missing: ${music}`);
    const silent = made;
    made = path.join(dir, 'with-music.mp4');
    await addMusic(silent, track, template.duration, made);
  }

  const seconds = await videoSeconds(made);
  if (!(Math.abs(seconds - template.duration) < 0.5)) {
    throw new Error(`Video is ${seconds}s long, expected ${template.duration}s`);
  }
  return made;
}

/** Take a still of the page in a folder. Returns the finished file. */
async function makeImage(dir, template) {
  const stills = path.join(dir, 'stills');
  await hyperframes(dir, ['snapshot', dir, '--at', String(template.restAt), '--no-end', '--keep', '--output', stills, '--no-browser-gpu']);
  const still = (await fs.readdir(stills)).find((name) => name.endsWith('.png'));
  if (!still) throw new Error('No image was made');

  const made = path.join(dir, 'image.jpg');
  const { width, height } = await sharp(path.join(stills, still)).flatten().jpeg({ quality: 92 }).toFile(made);
  if (width !== WIDTH || height !== HEIGHT) throw new Error(`Image is ${width} x ${height}`);
  return made;
}

/** Make one video or image. Throws if anything is wrong with the result. */
async function make(video) {
  const template = allTemplates.find((t) => t.id === video.template);
  const brand = getBrand(video.venue_id);
  if (!template || !brand) throw new Error(`No template or brand for ${video.template}`);

  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'venue-video-'));
  try {
    // Everything the page uses is copied beside it, so nothing is fetched while filming
    await fs.copyFile(fullPath(video.photo_path), path.join(dir, 'photo.jpg'));
    const { width, height } = await sharp(path.join(dir, 'photo.jpg')).metadata();
    const fonts = new Set();
    const html = build(template, brand, video.content, { url: 'photo.jpg', width, height }, (font) => {
      fonts.add(font);
      return font;
    });
    for (const font of fonts) {
      await fs.copyFile(path.join(__dirname, '../videos/fonts', font), path.join(dir, font));
    }
    await fs.writeFile(path.join(dir, 'index.html'), html);

    const isImage = video.kind === 'image';
    const made = isImage ? await makeImage(dir, template) : await makeVideo(dir, template, video.content.options);

    const filePath = await newPath(video.venue_id, isImage ? 'images' : 'videos');
    await fs.copyFile(made, fullPath(filePath));
    return { filePath, bytes: (await fs.stat(made)).size };
  } finally {
    await fs.rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 })
      .catch((error) => log('Could not clear', dir, error.message));
  }
}

/** Take the oldest waiting video, or null. */
async function next() {
  const result = await query(
    `UPDATE videos SET status = 'rendering', started_at = now(), attempts = attempts + 1
      WHERE id = (SELECT id FROM videos WHERE origin = $1 AND status = 'queued'
                   ORDER BY created_at, id LIMIT 1 FOR UPDATE SKIP LOCKED)
      RETURNING id, venue_id, kind, template, content, photo_path, attempts`,
    [origin]
  );
  return result.rows[0] || null;
}

async function handle(video) {
  const started = Date.now();
  try {
    const { filePath, bytes } = await make(video);
    await query(
      `UPDATE videos SET status = 'ready', file_path = $2, file_bytes = $3, error = NULL,
              finished_at = now(), expires_at = now() + make_interval(days => $4)
        WHERE id = $1`,
      [video.id, filePath, bytes, expiryDays]
    );
    log(`${video.kind} ${video.id} (${video.template}) ready in ${Math.round((Date.now() - started) / 1000)}s, ${Math.round(bytes / 1024)} KB`);
  } catch (error) {
    // Stopped by us: put it back for the next start
    const status = stopping && video.attempts < MAX_ATTEMPTS ? 'queued' : 'failed';
    await query(
      `UPDATE videos SET status = $2::varchar, error = $3, finished_at = CASE WHEN $2::varchar = 'failed' THEN now() END
        WHERE id = $1`,
      [video.id, status, String(error.message).slice(0, 2000)]
    );
    log(`${video.kind} ${video.id} (${video.template}) ${status}: ${error.message}`);
  }
  await releasePhoto(video.photo_path);
}

async function main() {
  if (!isConfigured()) throw new Error('VIDEO_ROOT and VIDEO_ORIGIN must be set');
  await fs.access(engine);

  // Held for as long as this connection lives
  const lock = await getClient();
  let lockLost = false;
  lock.on('error', () => { lockLost = true; });
  const held = await lock.query('SELECT pg_try_advisory_lock(hashtext($1)) AS ok', [`video-worker:${origin}`]);
  if (!held.rows[0].ok) throw new Error(`Another video worker is already running for "${origin}"`);

  // Left over from a crash: try once more, then give up
  await query(
    `UPDATE videos SET status = CASE WHEN attempts < $2 THEN 'queued' ELSE 'failed' END,
            error = 'Interrupted', finished_at = CASE WHEN attempts < $2 THEN NULL ELSE now() END
      WHERE origin = $1 AND status = 'rendering'`,
    [origin, MAX_ATTEMPTS]
  );
  log(`Video worker ready (${origin})`);

  while (!stopping) {
    // Checked every time round: without the lock another worker may have started
    if (lockLost) throw new Error('Lost the database connection');
    let video = null;
    try {
      video = await next();
    } catch (error) {
      log('Database problem, will try again:', error.message);
    }
    if (video) await handle(video);
    else await sleep(WAIT_MS);
  }
  lock.release(true);
}

const stop = () => {
  stopping = true;
  if (rendering) stopRender(rendering);
};
process.on('SIGTERM', stop);
process.on('SIGINT', stop);

main()
  .then(() => pool.end())
  .then(() => process.exit(0))
  .catch((error) => {
    log('Video worker stopped:', error.message);
    process.exit(1);
  });

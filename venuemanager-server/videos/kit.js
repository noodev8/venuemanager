/*
=======================================================================
Video template kit
=======================================================================
What every video template shares: fonts, safe text, text that shrinks to
fit, photo cropping and the page itself. A template is an ordinary web
page moved only by CSS, so the same page is the admin's live preview and
what HyperFrames films. No scripts are ever put in it.
=======================================================================
*/

const widths = require('./fonts/widths.json');
const { NO_MUSIC, availableTracks } = require('./music');

const WIDTH = 1080;
const HEIGHT = 1350;
const FPS = 30;

// style and weights are what each file holds
const FONTS = {
  'Instrument Serif': { file: 'instrument-serif-italic.woff2', style: 'italic', weight: '400' },
  'Bricolage Grotesque': { file: 'bricolage-grotesque.woff2', style: 'normal', weight: '600 800' },
  'Cormorant Garamond': { file: 'cormorant-garamond-italic.woff2', style: 'italic', weight: '500 600' },
  'Crimson Pro': { file: 'crimson-pro.woff2', style: 'normal', weight: '400 600' },
};

const EASE = {
  in: 'cubic-bezier(.33333,0,.66667,0)',
  out: 'cubic-bezier(.33333,1,.66667,1)',
  inOut: 'cubic-bezier(.65,0,.35,1)',
};

const escapeHtml = (text) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Printer's quotes and dashes, so typed text looks set. Expects cleaned text. */
const typeset = (text) =>
  text
    .replace(/(^|[\s(])"/g, '$1“')
    .replace(/"/g, '”')
    .replace(/(^|[\s(])'(?=\D)/g, '$1‘')
    .replace(/'/g, '’')
    .replace(/ - /g, ' – ');

const show = (text) => escapeHtml(typeset(text));

/** Width of a line in pixels, from each letter's measured width. */
function textWidth(text, font, weight, size) {
  const table = widths[font][weight];
  return [...typeset(text)].reduce((sum, c) => sum + (table[c] ?? 1000), 0) * (size / 1000);
}

/** Largest size, from max down to min, at which one line fits. Null if it never does. */
function fitLine(text, font, weight, { width, max, min }) {
  const size = Math.min(max, Math.floor(width / textWidth(text || ' ', font, weight, 1)));
  return size >= min ? size : null;
}

/** Break text into evenly filled lines at the largest size that fits. Null if it never does. */
function fitLines(text, font, weight, { width, max, min, maxLines }) {
  const words = text.split(' ');
  let best = null;
  // Every way of cutting the words into up to maxLines lines (the texts are short)
  const tryLines = (start, lines) => {
    if (start === words.length) {
      const size = Math.min(...lines.map((l) => fitLine(l, font, weight, { width, max, min }) ?? 0));
      const spread = Math.max(...lines.map((l) => textWidth(l, font, weight, 1)));
      if (size >= min && (!best || size > best.size || (size === best.size && lines.length <= best.lines.length && spread < best.spread))) {
        best = { size, lines, spread };
      }
      return;
    }
    if (lines.length === maxLines) return;
    for (let end = start + 1; end <= words.length; end++) {
      tryLines(end, [...lines, words.slice(start, end).join(' ')]);
    }
  };
  tryLines(0, []);
  return best && { size: best.size, lines: best.lines };
}

/**
 * Where to draw a photo so it fills a box with the chosen spot as near the
 * middle as the photo's edges allow. Returns the image's left, top and scale.
 */
function cover(photo, spot, zoom, boxWidth, boxHeight) {
  const scale = Math.max(boxWidth / photo.width, boxHeight / photo.height) * zoom;
  const place = (box, size, at) => Math.min(0, Math.max(box - size * scale, box / 2 - at * size * scale));
  return {
    scale,
    left: place(boxWidth, photo.width, spot.x),
    top: place(boxHeight, photo.height, spot.y),
  };
}

/** The same placement as a CSS transform on an image drawn at its own size. */
const coverTransform = (c) =>
  `translate(${c.left.toFixed(2)}px,${c.top.toFixed(2)}px) scale(${c.scale.toFixed(5)})`;

const photoTag = (photo, id) =>
  photo.url
    ? `<img id="${id}" src="${escapeHtml(photo.url)}" alt="" style="position:absolute;left:0;top:0;width:${photo.width}px;height:${photo.height}px;max-width:none;transform-origin:0 0">`
    : `<div id="${id}"></div>`;

/*
  Choices a template can offer. Each is a short list we set, so any mix still
  looks right. A template's options() returns the ones it uses.
*/
const OPTIONS = {
  colours: (brand) => ({
    key: 'colours',
    label: 'Colours',
    choices: brand.colours.map(({ id, label, background, ink }) => ({ id, label, swatch: [background, ink] })),
    value: brand.colours[0].id,
  }),
  motion: () => ({
    key: 'motion',
    label: 'Picture movement',
    choices: [
      { id: 'out', label: 'Slow zoom out' },
      { id: 'in', label: 'Slow zoom in' },
      { id: 'still', label: 'Still' },
    ],
    value: 'out',
  }),
  arrive: (brand) => ({
    key: 'arrive',
    label: 'Picture arrives',
    choices: [
      { id: 'slide', label: 'Slide down' },
      { id: 'fade', label: 'Fade in' },
    ],
    value: brand.arrive,
  }),
  // Added to the finished video by the worker, and played beside the preview by
  // the admin, so the page itself stays silent
  music: () => ({
    key: 'music',
    label: 'Music',
    choices: [
      { id: NO_MUSIC, label: 'No music' },
      ...availableTracks().map(({ id, label }) => ({ id, label, audio: `/api/videos/music/${id}.mp3` })),
    ],
    value: NO_MUSIC,
  }),
};

/** Keyframes for the chosen picture movement. */
const settleKeyframes = (motion) => {
  const [from, to] = { out: [1.12, 1], in: [1, 1.12], still: [1, 1] }[motion];
  return `@keyframes settle{from{transform:scale(${from})}to{transform:scale(${to})}}`;
};

/** Round logo badge. Its own opening starts at `at` seconds. */
const logoTag = (brand, id, at = 0) => `<div id="${id}" style="--t:${-at}s">${brand.logo}</div>`;

/** The finished page. assetUrl turns a font file name into its address. */
function page({ id, duration, brand, assetUrl, css, body }) {
  const { look } = brand;
  const faces = [...new Set([look.straplineFont, look.font])]
    .map((name) => {
      const f = FONTS[name];
      return `@font-face{font-family:'${name}';src:url(${assetUrl(f.file)}) format('woff2');font-style:${f.style};font-weight:${f.weight}}`;
    })
    .join('\n');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8">
<style>
${faces}
html,body{margin:0;overflow:hidden}
#root{position:relative;width:${WIDTH}px;height:${HEIGHT}px;overflow:hidden;background:${look.background};color:${look.ink};font-family:'${look.font}';text-align:center}
#root svg{display:block}
.script{font-family:'${look.straplineFont}';font-style:${FONTS[look.straplineFont].style};font-weight:${look.straplineWeight};color:${look.accent}}
.line{white-space:nowrap}
@keyframes rise{from{opacity:0;transform:translateY(28px)}}
${css}
</style>
</head>
<body>
<div id="root" data-composition-id="${id}" data-no-timeline data-start="0" data-duration="${duration}" data-fps="${FPS}" data-width="${WIDTH}" data-height="${HEIGHT}">
${body}
</div>
</body>
</html>
`;
}

module.exports = { WIDTH, HEIGHT, EASE, show, fitLine, fitLines, cover, coverTransform, photoTag, OPTIONS, settleKeyframes, logoTag, page };

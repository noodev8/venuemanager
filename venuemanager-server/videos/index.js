/*
=======================================================================
Videos
=======================================================================
The templates, and the check that everything a venue sends is safe to put
in one. The API uses this for the preview and when a video is asked for;
the worker uses the same build() for the real thing, so they can't differ.

To add a template: add a file in ./templates and list it here. The admin
draws its form from fields, options and spots, so it needs no change. isDraft keeps
a template hidden unless VIDEO_DRAFT_TEMPLATES=yes.
=======================================================================
*/

const { getBrand } = require('./brands');
const config = require('../config/config');

const TEMPLATES = [
  require('./templates/contact-card'),
  require('./templates/big-text'),
  require('./templates/close-up'),
];

const MAX_ZOOM = 1.8;

// The only characters allowed. The fonts hold all of these.
const TEXT_PATTERN = /^[A-Za-z0-9 .,'"&!?£%:/()-]*$/;
const PHONE_PATTERN = /^[0-9 +()]*$/;

const listTemplates = () => TEMPLATES.filter((t) => !t.isDraft || config.videos.showDrafts);
const findTemplate = (id) => listTemplates().find((t) => t.id === id) || null;

/** Phones type curly quotes and long dashes by themselves: turn them back, and tidy spaces. */
const cleanText = (text) =>
  text
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();

const fail = (code, message, field) => ({ ok: false, code, message, field });
const isFraction = (n) => typeof n === 'number' && n >= 0 && n <= 1;

/**
 * Check wording and picture position. Returns only known, cleaned values,
 * or the first problem in words the venue can act on.
 */
function checkContent(template, brand, venue, input) {
  const text = {};
  for (const field of template.fields(venue, brand)) {
    const raw = input?.text?.[field.key];
    if (typeof raw !== 'string') return fail('MISSING_FIELDS', `${field.label} is missing`, field.key);
    const value = cleanText(raw.slice(0, 500));
    if (!value) return fail('MISSING_FIELDS', `Please fill in: ${field.label}`, field.key);
    if (value.length > field.max) {
      return fail('TEXT_TOO_LONG', `${field.label} can be up to ${field.max} characters`, field.key);
    }
    const pattern = field.kind === 'phone' ? PHONE_PATTERN : TEXT_PATTERN;
    if (!pattern.test(value)) {
      return fail(
        'INVALID_TEXT',
        field.kind === 'phone'
          ? `${field.label} can only have numbers, spaces, + and brackets`
          : `${field.label} can only have English letters, numbers and simple punctuation (no emoji)`,
        field.key
      );
    }
    text[field.key] = value;
  }

  // Even at its smallest size the text may not fit, e.g. all capital Ws
  const sizes = template.layout(text, brand);
  for (const field of template.fields(venue, brand)) {
    if (sizes[field.key] === null) {
      return fail('TEXT_TOO_LONG', `${field.label} is too wide to fit. Please shorten it`, field.key);
    }
  }

  const options = {};
  for (const option of template.options(brand)) {
    const value = input?.options?.[option.key];
    if (!option.choices.some((c) => c.id === value)) {
      return fail('INVALID_OPTION', `Please choose: ${option.label}`, option.key);
    }
    options[option.key] = value;
  }

  const spots = template.spots.map((_, i) => input?.spots?.[i]);
  if (!spots.every((s) => s && isFraction(s.x) && isFraction(s.y))) {
    return fail('INVALID_POSITION', 'Picture position is not valid');
  }
  const zoom = template.hasZoom ? input?.zoom : 1;
  if (typeof zoom !== 'number' || !(zoom >= 1 && zoom <= MAX_ZOOM)) {
    return fail('INVALID_POSITION', 'Picture zoom is not valid');
  }

  return { ok: true, content: { text, options, spots: spots.map(({ x, y }) => ({ x, y })), zoom } };
}

/**
 * Build the page. photo: { url, width, height }; a missing url gives a plain
 * panel, for the preview before a photo is chosen.
 */
const build = (template, brand, content, photo, assetUrl) =>
  template.build({
    // The chosen colours, with the venue's fixed fonts
    brand: { ...brand, look: { ...brand.look, ...brand.colours.find((c) => c.id === content.options.colours) } },
    content: { ...content.text, ...content.options },
    photo: { ...photo, spots: content.spots, zoom: content.zoom },
    assetUrl,
  });

module.exports = { MAX_ZOOM, getBrand, listTemplates, findTemplate, allTemplates: TEMPLATES, checkContent, build };

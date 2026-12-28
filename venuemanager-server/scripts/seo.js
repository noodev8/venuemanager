/*
  Checks what Google sees on every live website (see docs/SEO.md).
  Only reads public pages and the public API. Changes nothing.

  npm run seo                 every site with a "Live at" address in docs/SITES.md
  npm run seo -- inglenook    only sites whose name or address contains this
*/

const fs = require('fs');
const path = require('path');

const SITES_FILE = path.join(__dirname, '../../docs/SITES.md');
const API_URL = 'https://venuemanager.noodev8.com';
const TIMEOUT_MS = 15000;
const PAGES_AT_ONCE = 4;

// ---- Which sites -----------------------------------------------------------

// Rows of the main table, plus "Our own sites" bullets that say: Live at `address`
function readSites(markdown) {
  const sites = [];
  const lines = markdown.split(/\r?\n/);
  const cells = (line) => line.split('|').slice(1, -1).map((cell) => cell.trim());
  const header = lines.findIndex((line) => /^\|\s*Venue id\s*\|/.test(line));
  if (header >= 0) {
    const names = cells(lines[header]);
    for (const line of lines.slice(header + 2)) {
      if (!line.startsWith('|')) break;
      const row = Object.fromEntries(cells(line).map((cell, i) => [names[i], cell]));
      const host = (row['Live at'] || '').match(/[a-z0-9-]+(\.[a-z0-9-]+)+/i);
      if (host) sites.push({ name: row.Venue, url: `https://${host[0]}`, venueId: Number(row['Venue id']) });
    }
  }
  for (const [, name, text] of markdown.matchAll(/^- \*\*(.+?)\*\*((?:.|\r?\n(?!- |#|\r?\n))*)/gm)) {
    const host = text.match(/Live at `([^`]+)`/);
    if (host) sites.push({ name, url: `https://${host[1]}`, venueId: null });
  }
  return sites;
}

// ---- Reading pages ---------------------------------------------------------

async function get(url, options = {}) {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, { ...options, signal: AbortSignal.timeout(TIMEOUT_MS) });
      return { status: response.status, url: response.url, body: await response.text() };
    } catch (error) {
      if (attempt === 2) return { status: 0, url, body: '', error: error.message };
    }
  }
}

const decode = (text) =>
  text
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

function tags(html, name) {
  return [...html.matchAll(new RegExp(`<${name}\\b[^>]*>`, 'gi'))].map(([tag]) =>
    Object.fromEntries([...tag.matchAll(/([a-z:-]+)\s*=\s*"([^"]*)"/gi)].map(([, key, value]) => [key.toLowerCase(), decode(value)]))
  );
}

function readPage(html) {
  const visible = html.replace(/<!--[\s\S]*?-->/g, '');
  const meta = (name) => tags(visible, 'meta').find((tag) => tag.name === name)?.content?.trim() || '';
  const data = [];
  let brokenData = false;
  for (const [, json] of visible.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      data.push(...[JSON.parse(json)].flat());
    } catch {
      brokenData = true;
    }
  }
  return {
    title: decode(visible.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '').trim(),
    description: meta('description'),
    hidden: /noindex/i.test(meta('robots')),
    canonical: tags(visible, 'link').find((tag) => tag.rel === 'canonical')?.href || '',
    links: tags(visible, 'a').map((tag) => tag.href).filter(Boolean),
    data,
    brokenData,
  };
}

// Same page, however it is written: no #, no ?, no slash at the end. Blank if it isn't a web address.
function tidy(address, base) {
  try {
    const url = new URL(address, base);
    if (!/^https?:$/.test(url.protocol)) return '';
    return url.origin + url.pathname.replace(/\/(index\.html)?$/, '');
  } catch {
    return '';
  }
}

// ---- Opening hours ---------------------------------------------------------

const hoursFromData = (specs) =>
  [specs || []].flat().flatMap((spec) =>
    [spec.dayOfWeek || []].flat().map((day) => `${day.split('/').pop().toLowerCase()} ${spec.opens}-${spec.closes}`)
  );

const hoursFromVenue = (regular) =>
  regular.filter((day) => !day.isClosed).flatMap((day) => (day.periods || []).map((p) => `${day.day} ${p.open}-${p.close}`));

async function venueHours(venueId) {
  const reply = await get(`${API_URL}/api/hours/get_hours`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ venue_id: venueId }),
  });
  try {
    const result = JSON.parse(reply.body);
    return result.return_code === 'SUCCESS' ? result.hours.regular : null;
  } catch {
    return null;
  }
}

// ---- The checks ------------------------------------------------------------

async function checkSite({ url, venueId }, loadHours = venueHours) {
  const problems = [];
  const home = await get(url);
  if (home.status !== 200) return { problems: [`The home page doesn't open (${home.error || home.status})`], pages: 0 };

  // Where the visitor ends up is the main address (with or without www)
  const base = new URL(home.url).origin;
  const [robots, sitemap, regular] = await Promise.all([
    get(`${base}/robots.txt`),
    get(`${base}/sitemap.xml`),
    venueId ? loadHours(venueId) : null,
  ]);

  const listed = [];
  if (sitemap.status !== 200) {
    problems.push('No sitemap.xml');
  } else {
    for (const [, loc] of sitemap.body.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)) {
      const page = tidy(loc, base);
      if (page === base || page.startsWith(`${base}/`)) listed.push(page);
      else problems.push(`The sitemap uses the wrong address: ${loc} (should start ${base})`);
    }
    if (!listed.length) problems.push('The sitemap has no pages for this address');
  }

  if (robots.status !== 200) {
    problems.push('No robots.txt');
  } else {
    if (/^disallow:\s*\/\s*$/im.test(robots.body)) problems.push('robots.txt blocks the whole site from Google');
    const pointsTo = robots.body.match(/^sitemap:\s*(\S+)/im)?.[1];
    if (pointsTo !== `${base}/sitemap.xml`) problems.push(`robots.txt should point to ${base}/sitemap.xml (it has: ${pointsTo || 'nothing'})`);
  }

  const homePage = readPage(home.body);
  const linked = homePage.links
    .map((link) => tidy(link, base))
    .filter((link) => link === base || link.startsWith(`${base}/`))
    .filter((link) => !/^\/(api|_next|media)\//.test(new URL(link).pathname) && !/\.(?!html$)[a-z0-9]{2,5}$/i.test(new URL(link).pathname));

  const addresses = [...new Set([base, ...listed, ...linked])];
  const pages = [];
  for (let i = 0; i < addresses.length; i += PAGES_AT_ONCE) {
    pages.push(
      ...(await Promise.all(
        addresses.slice(i, i + PAGES_AT_ONCE).map(async (address) => {
          const reply = address === base ? home : await get(address);
          return { address, short: address.slice(base.length) || '/', status: reply.status, ...readPage(reply.body) };
        })
      ))
    );
  }

  for (const page of pages) {
    const inSitemap = listed.includes(page.address);
    if (page.status !== 200) {
      problems.push(`${page.short} doesn't open (${page.status || 'no answer'}), but ${inSitemap ? 'the sitemap lists it' : 'the home page links to it'}`);
      continue;
    }
    if (page.hidden) {
      if (inSitemap) problems.push(`${page.short} is in the sitemap but hidden from Google (noindex)`);
      continue;
    }
    if (listed.length && !inSitemap) problems.push(`${page.short} is missing from the sitemap`);
    if (!page.title) problems.push(`${page.short} has no title`);
    if (!page.description) problems.push(`${page.short} has no description`);
    if (!page.canonical) problems.push(`${page.short} doesn't give its main address (canonical)`);
    else if (tidy(page.canonical, base) !== page.address) problems.push(`${page.short} gives the wrong main address: ${page.canonical}`);
    if (page.brokenData) problems.push(`${page.short} has structured data that can't be read`);
  }

  const shown = pages.filter((page) => page.status === 200 && !page.hidden);
  for (const field of ['title', 'description']) {
    const groups = new Map();
    for (const page of shown) if (page[field]) groups.set(page[field], [...(groups.get(page[field]) || []), page.short]);
    for (const [text, same] of groups) if (same.length > 1) problems.push(`Same ${field} on ${same.join(', ')}: "${text}"`);
  }

  if (!homePage.data.length) {
    if (!homePage.brokenData) problems.push('No structured data (business details for Google)');
  } else if (venueId) {
    if (!regular) {
      problems.push("Couldn't get the opening hours from Venue Manager to compare");
    } else {
      const google = hoursFromData(homePage.data.find((item) => item.openingHoursSpecification)?.openingHoursSpecification).sort();
      const venue = hoursFromVenue(regular).sort();
      if (google.join() !== venue.join()) {
        const only = (a, b) => a.filter((entry) => !b.includes(entry)).join(', ') || 'none';
        problems.push(`Opening hours differ. Only on the website: ${only(google, venue)}. Only in Venue Manager: ${only(venue, google)}. (Changed in the last 5 minutes? Try again.)`);
      }
    }
  }
  return { problems, pages: pages.length, base };
}

async function main() {
  const wanted = (process.argv[2] || '').toLowerCase();
  const sites = readSites(fs.readFileSync(SITES_FILE, 'utf8')).filter((site) => `${site.name} ${site.url}`.toLowerCase().includes(wanted));
  if (!sites.length) throw new Error(wanted ? `No live site matches "${wanted}" in docs/SITES.md` : 'No live sites found in docs/SITES.md');

  const results = await Promise.all(sites.map((site) => checkSite(site)));
  let total = 0;
  results.forEach(({ problems, pages, base }, i) => {
    total += problems.length;
    console.log(`\n${sites[i].name}  ${base || sites[i].url}  (${pages} pages)`);
    if (!problems.length) console.log('  All good');
    for (const problem of problems) console.log(`  - ${problem}`);
  });
  console.log(`\n${total ? `${total} to fix` : 'Nothing to fix'} across ${sites.length} site${sites.length === 1 ? '' : 's'}`);
  if (total) process.exitCode = 1;
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

module.exports = { readSites, checkSite };

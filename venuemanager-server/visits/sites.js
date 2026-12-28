/*
=======================================================================
Visit counting: which websites, and what each one counts
=======================================================================
The one place these rules live. See docs/VISITS.md.

  address  the site's main address. Counts are only accepted from here,
           so test copies and other people's sites are ignored. It also
           tells us which venue a count belongs to.
  pages    every page of the site ('home' is the front page). Anything
           else is ignored, so add a new page here when the site gets one.
  taps     links worth counting there. Leave out what the site hasn't got
           (e.g. 'book' for a venue without online booking) and it never
           appears in that venue's figures.

Taps available: call, email, directions, facebook, instagram, book.
What counts as each one is at the top of visits/browser.js.
=======================================================================
*/

const SITES = {
  // The Nags Head Inn. Its map is embedded, with no directions link to tap.
  1: {
    address: 'https://www.nagsheadgarthmyl.co.uk',
    pages: ['home', 'menus', 'restaurant', 'accommodation', 'events', 'gallery', 'explore', 'contact'],
    taps: ['book', 'call', 'email', 'facebook', 'instagram'],
  },
  // The Inglenook. No online booking, and no email address on the site (add 'email' if it gets one).
  2: {
    address: 'https://www.inglenookcafe.co.uk',
    pages: ['home', 'menus', 'specials', 'buffets', 'community', 'gallery', 'visit', 'credits'],
    taps: ['call', 'directions', 'facebook'],
  },
};

// Where a visit came from. The same for every site.
const SOURCES = ['google', 'facebook', 'instagram', 'search', 'other', 'unknown'];

/** Everything a site may count, in the order the report shows it. */
function actionsFor(site) {
  return [
    ...SOURCES.map((name) => `from/${name}`),
    ...site.pages.map((name) => `page/${name}`),
    ...site.taps.map((name) => `tap/${name}`),
  ];
}

// By address, ready for the route: { venueId, actions }
const BY_ADDRESS = new Map(
  Object.entries(SITES).map(([id, site]) => [site.address, { venueId: Number(id), actions: new Set(actionsFor(site)) }])
);

/** The site a request came from, or undefined if it isn't one of ours. */
const siteAt = (address) => BY_ADDRESS.get(address);

module.exports = { SITES, SOURCES, actionsFor, siteAt };

/*
  Counts visits to this website: which pages are opened, and taps on things
  like the phone number. Totals only. No cookies, and nothing about who you are.

  To not be counted on this device, open any page with ?dontcount on the end
  (?count to undo). That choice is the only thing ever saved in the browser.

  Served to the sites by the Venue Manager API. See docs/VISITS.md.
*/
(function () {
  'use strict';

  // What each tap is, by where the link goes. The first match wins.
  // Which of these a site counts is set on the server, in visits/sites.js.
  var TAPS = [
    ['call', /^tel:/i],
    ['email', /^mailto:/i],
    ['book', /^https?:\/\/([^/]+\.)?eviivo\.com\//i],
    ['directions', /^https?:\/\/(maps\.google\.|(www\.)?google\.[^/]+\/maps|maps\.app\.goo\.gl\/|goo\.gl\/maps|maps\.apple\.com)/i],
    ['facebook', /^https?:\/\/([^/]+\.)?(facebook\.com|fb\.com|fb\.me)\//i],
    ['instagram', /^https?:\/\/([^/]+\.)?instagram\.com\//i]
  ];

  // The page has to be on screen this long, or be touched, before anything counts
  var SIGN_OF_LIFE_MS = 5000;

  var script = document.currentScript;
  if (!script || window.visitCounter || !navigator.sendBeacon) return;
  window.visitCounter = true;
  var countUrl = new URL('/api/visits/count', script.src).href;

  // --- Our own devices -----------------------------------------------------
  var params = new URLSearchParams(location.search);
  var skip = false;
  try {
    if (params.has('dontcount')) { localStorage.setItem('dontcount', 'yes'); say('Visits from this device won’t be counted.'); }
    if (params.has('count')) { localStorage.removeItem('dontcount'); say('Visits from this device will be counted.'); }
    skip = localStorage.getItem('dontcount') === 'yes';
  } catch (_e) {
    if (params.has('dontcount')) say('This browser won’t save that choice. Try outside a private window.');
  }
  // webdriver is true when a program is driving the browser
  if (skip || navigator.webdriver) return;

  // --- Counting ------------------------------------------------------------
  var done = {};      // each thing counts once per visit
  var waiting = [];   // held back until there's a sign of life
  var alive = false;

  function count(action) {
    if (done[action]) return;
    done[action] = true;
    waiting.push(action);
    if (alive) send();
  }

  function send() {
    // Sent as plain text so the browser doesn't have to ask permission first
    if (waiting.length) navigator.sendBeacon(countUrl, JSON.stringify(waiting.splice(0)));
  }

  function pageName() {
    return location.pathname.split('/')[1] || 'home';
  }

  function cameFrom() {
    var host = '';
    try { host = new URL(document.referrer).hostname; } catch (_e) { /* no referrer */ }
    if (host === location.hostname) return null; // a link opened in a new tab: the same visit
    // Facebook's and Instagram's own browsers often hide where the visit came from
    if (/instagram/i.test(host) || /Instagram/.test(navigator.userAgent)) return 'instagram';
    if (/(^|\.)(facebook\.com|fb\.com|fb\.me)$/i.test(host) || /FBAN|FBAV/.test(navigator.userAgent) || params.has('fbclid')) return 'facebook';
    if (/(^|\.)google\.[a-z.]+$/i.test(host) || /googlequicksearchbox/i.test(host)) return 'google';
    if (/(^|\.)(bing|duckduckgo|yahoo|ecosia|brave)\.[a-z.]+$/i.test(host)) return 'search';
    return host ? 'other' : 'unknown';
  }

  // Reloading, or coming back with the Back button, isn't a new visit
  var entry = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
  if (entry && (entry.type === 'reload' || entry.type === 'back_forward')) {
    done['page/' + pageName()] = true;
  } else {
    var source = cameFrom();
    if (source) count('from/' + source);
    count('page/' + pageName());
  }

  // Moving between pages doesn't reload the site, so watch for the address changing
  var pushState = history.pushState;
  history.pushState = function () {
    var result = pushState.apply(this, arguments);
    count('page/' + pageName());
    return result;
  };
  window.addEventListener('popstate', function () { count('page/' + pageName()); });

  document.addEventListener('click', function (event) {
    var link = event.target.closest && event.target.closest('a[href]');
    if (!link) return;
    for (var i = 0; i < TAPS.length; i++) {
      if (TAPS[i][1].test(link.href)) { count('tap/' + TAPS[i][0]); return; }
    }
  }, true);

  // --- Sign of life: most bots never touch the page or stay on it ------------
  var touches = ['pointerdown', 'touchstart', 'wheel', 'keydown'];
  var timer;
  function wake() {
    if (alive) return;
    alive = true;
    clearTimeout(timer);
    touches.forEach(function (name) { window.removeEventListener(name, wake, true); });
    send();
  }
  function watch() {
    clearTimeout(timer);
    if (!alive && document.visibilityState === 'visible') timer = setTimeout(wake, SIGN_OF_LIFE_MS);
  }
  touches.forEach(function (name) { window.addEventListener(name, wake, { capture: true, passive: true }); });
  document.addEventListener('visibilitychange', watch);
  watch();

  // A short message at the bottom of the screen, for ?dontcount
  function say(text) {
    var note = document.createElement('p');
    note.setAttribute('role', 'status');
    note.textContent = text;
    note.style.cssText = 'position:fixed;left:16px;right:16px;bottom:16px;z-index:9999;max-width:26rem;margin:0 auto;padding:14px 18px;border-radius:10px;background:#1b2420;color:#fff;font:600 16px/1.4 system-ui,sans-serif;text-align:center';
    document.body.appendChild(note);
    setTimeout(function () { note.remove(); }, 6000);
  }
})();

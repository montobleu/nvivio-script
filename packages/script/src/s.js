// Nvivio tracking script. Budget: <= 1024 bytes gzipped for every build (build.mjs).
// One source, several builds. s.js reads data-site and does everything; the builds per
// site (served as nviv.io/js/<site-code>.js) carry the code and only what that site uses:
// SITE the code (false in s.js), COOKIE cookie mode, LINKS outbound links and downloads,
// HASH hash routes (#/page) as pages.
// Payload keys are single letters to keep both the script and each request small:
// s site, n event name, u url, r referrer, t title, w screen width, i pageview id,
// c cookie id, p props, d seconds on page, x max scroll %, a whether the visitor did anything
// on the page (scrolled or moved a pointer: 1 or 0), b whether the browser says software
// drives it (navigator.webdriver). The language is not sent: the browser's Accept-Language
// header says it with every request.
// Short event names: pv pageview, en engagement, ln a click on a link.
(function (w, d) {
  var el = d.currentScript;
  var early = w.nvivio;
  // Installed twice (theme and plugin, or tag manager and by hand): the first copy counts,
  // every other copy stops here. The waiting line from the install page (early.q) is no
  // copy: what it holds is sent once we run.
  if (!el || (early && !early.q)) return;
  var site = SITE || el.getAttribute('data-site');
  // Events go next to the script: nviv.io/e, or /stats/e when a proxy on the site's own
  // domain serves the script as /stats/js/<code>.js (or /stats/s.js).
  var api = el.getAttribute('data-api') || el.src.replace(/\/(js\/)?[^/]+$/, '/e');
  var loc = w.location;
  var CK = '_nvivio_sid';
  var pv, start, scroll, lastUrl;
  // Whether a person did something here: a scroll or a pointer that moved (a tap
  // that leads somewhere is an event or the next page). A browser
  // driven by software usually does none of it (the ingest and the app's waves.ts use it).
  var act = 0;

  function cookie() {
    return (d.cookie.match(CK + '=([^;]+)') || [])[1];
  }

  // Sets the first-party id cookie on the widest domain the browser accepts
  // (e.g. .site.be instead of app.site.be) so sessions span subdomains.
  function setCookie() {
    if (COOKIE)
      for (var id = Date.now().toString(36) + Math.random().toString(36).slice(2), parts = loc.hostname.split('.'), i = parts.length - 1; !cookie() && i--; )
        d.cookie = CK + '=' + id + ';path=/;max-age=34190000;SameSite=Lax;domain=' + parts.slice(i).join('.');
  }

  function send(n, extra) {
    var b = { s: site, n: n, u: loc.href, i: pv };
    if (COOKIE) b.c = cookie();
    for (var k in extra) b[k] = extra[k];
    // A keepalive fetch (text/plain, so no CORS preflight) also leaves when the page is
    // closing, like a beacon, but blocklists do not drop it as one: EasyPrivacy blocks every
    // beacon to another domain ("*$ping,third-party"), whoever sends it. A request a blocker
    // stops anyway ends quietly. Nothing leaves once the visitor objected: then the cookie
    // holds 0 instead of an id (optout.js, on the site's privacy page). .catch(cookie): the
    // cookie reader as a no-op handler, shorter than an empty function.
    cookie() == 0 || fetch(api, { method: 'POST', body: JSON.stringify(b), keepalive: true }).catch(cookie);
  }

  function engagement() {
    if (!start) return;
    onScroll();
    send('en', { d: ((Date.now() - start) / 1e3) | 0, x: scroll, a: act });
    start = 0;
  }

  // A jump to #prijzen on the same page is no new page, unless the site routes by hash.
  function pageview() {
    var u = HASH ? loc.href : loc.href.split('#')[0];
    if (u == lastUrl) return;
    engagement();
    lastUrl = u;
    pv = Math.random().toString(36).slice(2);
    start = Date.now();
    scroll = 0;
    send('pv', {
      r: d.referrer,
      t: d.title,
      w: screen.width,
      b: navigator.webdriver
    });
  }

  // Also the listener for a scroll and for a pointer that moves: with an event, someone did something.
  function onScroll(e) {
    act |= !!e;
    var h = d.documentElement.scrollHeight - w.innerHeight;
    // The share scrolled as it is; the ingest rounds it down to steps of 25% (parseWire).
    var p = h > 0 ? (w.scrollY / h) * 100 | 0 : 100;
    if (p > scroll) scroll = p;
  }

  // SPA support: wrap pushState so client-side navigations count as pageviews.
  var push = history.pushState;
  history.pushState = function () {
    push.apply(this, arguments);
    pageview();
  };
  w.addEventListener('popstate', pageview);
  if (HASH) w.addEventListener('hashchange', pageview);
  w.addEventListener('scroll', onScroll);
  d.addEventListener('pointermove', onScroll);

  d.addEventListener('visibilitychange', function () {
    // In view again: the time on the page counts from now (also for a page opened in a tab
    // in the background, which was never in view before).
    if (d.hidden) engagement();
    else start = Date.now();
  });

  // One delegated listener: data-event attributes, outbound links and downloads.
  d.addEventListener('click', function (e) {
    var t = e.target.closest(LINKS ? '[data-event],a' : '[data-event]');
    if (!t) return;
    var ev = t.getAttribute('data-event');
    if (ev) {
      var p = {};
      for (var a of t.attributes) a.name.indexOf('data-event-') || (p[a.name.slice(11)] = a.value);
      return track(ev, p);
    }
    // A link that leaves the site, or ends in a file name: the ingest tells a download from
    // an outbound link (linkClick in packages/shared), so the list of file types costs the
    // script nothing. The link text travels along ("Boek nu"), so a visit can end with the
    // words clicked.
    if (LINKS && ((t.host && t.host != loc.host) || /\.(?!html?$|php$)\w{2,4}$/i.test(t.pathname)))
      track('ln', { url: t.href, text: t.text });
  });

  function track(n, p) {
    send(n, { p: p });
  }
  w.nvivio = { track: track, consent: setCookie };

  // A page Chrome renders ahead (prerender) counts once the visitor actually opens it.
  // Then whatever the page asked before we ran: consent first, so the first pageview
  // already carries the cookie, then the events.
  function go() {
    if (COOKIE && ((early && early.c) || el.getAttribute('data-consent') == 'none')) setCookie();
    pageview();
    if (early) for (var a of early.q) track(a[0], a[1]);
  }
  d.prerendering ? d.addEventListener('prerenderingchange', go) : go();
})(window, document);

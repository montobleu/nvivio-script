// Nvivio Health: the optional module next to the script, loaded only on a site that switched
// Health on (the ingest adds one line to the site's script, apps/ingest/src/script.ts) and
// served as nviv.io/h/<site-code>.js, or /stats/h/<site-code>.js through the site's own proxy.
// It measures three things and sends each to /e, next to the script's own events, under a
// name no site's event can have:
// $v Web Vitals of the page load, once, when the page is hidden or left:
//    v [LCP ms, INP ms, CLS x 1000, TTFB ms] (a metric the browser does not measure is absent),
//    w screen width.
// $s the page itself answered with an error (404, 500…): st the status, r the referrer.
// $e a JavaScript error nobody caught, or a promise nobody handled: k kind, m message
//    (300 characters at most), f file, l line, c column. Never a stack trace. At most
//    5 per page load, each one once.
// No cookie, no id, nothing that tells visitors apart; the ingest cuts e-mail addresses,
// query strings and tokens out of messages before anything is kept (packages/shared/src/health.ts).
(function (w, d) {
  var el = d.currentScript;
  // Loaded twice, or the visitor objected (optout.js: the cookie holds 0): nothing is measured.
  if (!el || w.nvivioH || /_nvivio_sid=0/.test(d.cookie)) return;
  w.nvivioH = 1;
  var api = el.src.replace(/\/h\/[^/]+$/, '/e');
  var nav = {};
  // What this browser measures, per entry type.
  var can = {};
  try {
    nav = performance.getEntriesByType('navigation')[0] || nav;
  } catch (e) {
    // A browser without navigation timing: no TTFB and no status, the rest still works.
  }
  // The page as it loaded: an app without reloads moves on, its vitals belong to where it began.
  var url = w.location.href;
  // A page opened in a tab in the background paints when it is looked at: its LCP says nothing.
  var behind = d.hidden;
  var errs = 0;
  var seen = {};
  var sent, lcp, inp;
  var cls = 0;
  var win = 0;
  var first = 0;
  var last = 0;
  var taps = {};

  function send(n, x) {
    x.s = SITE;
    x.n = n;
    x.u = url;
    fetch(api, { method: 'POST', body: JSON.stringify(x), keepalive: true }).catch(function () {});
  }

  function watch(type, fn) {
    try {
      if (PerformanceObserver.supportedEntryTypes.includes(type)) {
        new PerformanceObserver(function (l) {
          l.getEntries().forEach(fn);
        }).observe({ type: type, buffered: true, durationThreshold: 40 });
        can[type] = 1;
      }
    } catch (e) {
      // This browser does not measure it.
    }
  }

  if (nav.responseStatus > 399) send('$s', { st: nav.responseStatus, r: d.referrer });

  watch('largest-contentful-paint', function (e) {
    lcp = e.startTime;
  });
  // CLS: the worst burst of shifts (a second apart at most, five seconds long at most).
  watch('layout-shift', function (e) {
    if (e.hadRecentInput) return;
    if (e.startTime - last > 1e3 || e.startTime - first > 5e3) {
      win = 0;
      first = e.startTime;
    }
    last = e.startTime;
    win += e.value;
    if (win > cls) cls = win;
  });
  // INP: the slowest interaction, leaving one out per fifty.
  watch('event', function (e) {
    if (e.interactionId) taps[e.interactionId] = Math.max(taps[e.interactionId] || 0, e.duration);
  });

  function vitals() {
    if (sent || d.prerendering) return;
    sent = 1;
    var all = Object.values(taps).sort(function (a, b) {
      return b - a;
    });
    inp = all[(all.length / 50) | 0];
    // A page Chrome rendered ahead counts from the moment the visitor opened it.
    var from = nav.activationStart || 0;
    send('$v', {
      v: [behind || !lcp ? null : Math.max(lcp - from, 0) | 0, inp, can['layout-shift'] ? (cls * 1e3) | 0 : null, nav.responseStart > 0 ? Math.max(nav.responseStart - from, 0) | 0 : null],
      w: screen.width
    });
  }
  d.addEventListener('visibilitychange', function () {
    if (d.hidden) vitals();
  });
  w.addEventListener('pagehide', vitals);

  function error(k, m, f, l, c) {
    m = String(m).slice(0, 300);
    var key = k + m + f + l;
    if (errs > 4 || seen[key]) return;
    seen[key] = ++errs;
    send('$e', { k: k, m: m, f: f, l: l, c: c });
  }
  w.addEventListener('error', function (e) {
    // An image or a script that failed to load has no message: that is no JavaScript error.
    if (e.message) error((e.error && e.error.name) || 'Error', e.message, e.filename, e.lineno, e.colno);
  });
  w.addEventListener('unhandledrejection', function (e) {
    var r = e.reason;
    error((r && r.name) || 'UnhandledRejection', (r && r.message) || r);
  });
})(window, document);

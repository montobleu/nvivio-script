// The Health module (src/h.js, built to dist/v/h.js) in a DOM: what it sends for a page that
// answered 404, for the page's Web Vitals and for JavaScript errors, and when it stays quiet.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { Window } from 'happy-dom';
import { SITE_CODE_PLACEHOLDER, HEALTH_LOADER } from '../../shared/src/site-id.ts';

const SITE_CODE = 'NV-6T78AE9';
const code = readFileSync(new URL('../dist/v/h.js', import.meta.url), 'utf8').replaceAll(SITE_CODE_PLACEHOLDER, SITE_CODE);

// Boots the module with a navigation entry and performance observers that the test feeds.
function boot({ nav = { responseStart: 180 }, types = ['largest-contentful-paint', 'layout-shift', 'event'], src = `https://nviv.io/h/${SITE_CODE}.js`, cookie, referrer = 'https://www.google.com/' } = {}) {
  const window = new Window({ url: 'https://www.site.be/tarieven?email=an@example.com' });
  const { document } = window;
  const sent = [];
  window.fetch = (endpoint, init) => {
    sent.push({ endpoint, ...JSON.parse(init.body), how: { method: init.method, keepalive: init.keepalive } });
    return Promise.resolve({ ok: true });
  };
  Object.defineProperty(document, 'referrer', { value: referrer });
  if (cookie) document.cookie = cookie;
  const observers = {};
  window.performance.getEntriesByType = (type) => (type === 'navigation' && nav ? [nav] : []);
  window.PerformanceObserver = class {
    static supportedEntryTypes = types;
    constructor(fn) {
      this.fn = fn;
    }
    observe(o) {
      observers[o.type] = (entries) => this.fn({ getEntries: () => entries });
    }
  };
  const script = document.createElement('script');
  script.src = src;
  Object.defineProperty(document, 'currentScript', { value: script, configurable: true });
  window.eval(code);
  const hide = () => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new window.Event('visibilitychange'));
  };
  return { window, document, sent, observers, hide };
}

test('the module has a budget of its own and the loader stays one short line', () => {
  assert.ok(gzipSync(code, { level: 9 }).length <= 1024, 'h.js is over 1 kB gzipped');
  assert.ok(HEALTH_LOADER.length < 160);
  // No stack traces, no cookies written, no storage.
  assert.doesNotMatch(code, /\.stack|localStorage|sessionStorage|cookie\s*=/);
});

test('the loader loads the module from next to the script, also behind a proxy', () => {
  for (const [from, to] of [
    ['https://nviv.io/js/NV-6T78AE9.js', 'https://nviv.io/h/NV-6T78AE9.js'],
    ['https://www.site.be/stats/js/NV-6T78AE9.js', 'https://www.site.be/stats/h/NV-6T78AE9.js'],
    ['https://www.site.be/js/stats/js/NV-6T78AE9.js', 'https://www.site.be/js/stats/h/NV-6T78AE9.js']
  ]) {
    const window = new Window({ url: 'https://www.site.be/' });
    const script = window.document.createElement('script');
    script.src = from;
    Object.defineProperty(window.document, 'currentScript', { value: script, configurable: true });
    const added = [];
    window.document.head.appendChild = (el) => (added.push(el), el);
    window.eval(HEALTH_LOADER);
    assert.equal(added.length, 1);
    assert.equal(added[0].src, to);
  }
});

test('reports a page that answered 404, with the referrer, next to the script’s events', () => {
  const { sent } = boot({ nav: { responseStatus: 404, responseStart: 90 } });
  assert.equal(sent.length, 1);
  assert.equal(sent[0].endpoint, 'https://nviv.io/e');
  assert.equal(sent[0].n, '$s');
  assert.equal(sent[0].s, SITE_CODE);
  assert.equal(sent[0].st, 404);
  assert.equal(sent[0].r, 'https://www.google.com/');
  assert.deepEqual(sent[0].how, { method: 'POST', keepalive: true });
});

test('says nothing about a page that answered 200, or when the browser tells no status', () => {
  assert.equal(boot({ nav: { responseStatus: 200, responseStart: 90 } }).sent.length, 0);
  assert.equal(boot({ nav: { responseStart: 90 } }).sent.length, 0);
});

test('sends the Web Vitals once, when the page is hidden', () => {
  const { sent, observers, hide, window } = boot({ nav: { responseStart: 182.4 } });
  observers['largest-contentful-paint']([{ startTime: 800 }, { startTime: 1934.6 }]);
  // Two bursts of shifts: the worst one counts; a shift right after input does not.
  observers['layout-shift']([{ startTime: 100, value: 0.02 }, { startTime: 300, value: 0.03 }, { startTime: 400, value: 0.5, hadRecentInput: true }, { startTime: 4000, value: 0.12 }]);
  observers.event([{ interactionId: 1, duration: 96 }, { interactionId: 1, duration: 240 }, { interactionId: 2, duration: 56 }, { interactionId: 0, duration: 900 }]);
  assert.equal(sent.length, 0);
  hide();
  hide();
  window.dispatchEvent(new window.Event('pagehide'));
  assert.equal(sent.length, 1);
  assert.equal(sent[0].n, '$v');
  assert.deepEqual(sent[0].v, [1934, 240, 120, 182]);
  assert.equal(typeof sent[0].w, 'number');
  // The page as it loaded, whole: the ingest drops the query string.
  assert.equal(sent[0].u, 'https://www.site.be/tarieven?email=an@example.com');
});

test('a metric the browser does not measure is absent, not zero', () => {
  const { sent, hide } = boot({ types: [] });
  hide();
  assert.deepEqual(sent[0].v, [null, null, null, 180]);
});

test('reports an uncaught error with kind, message, file and line, never a stack', () => {
  const { sent, window } = boot();
  const e = new window.Event('error');
  Object.assign(e, { message: "Cannot read properties of undefined (reading 'price')", filename: 'https://www.site.be/app.js?v=3', lineno: 12, colno: 345, error: { name: 'TypeError', stack: 'TypeError: …\n at secret' } });
  window.dispatchEvent(e);
  assert.equal(sent.length, 1);
  const { endpoint: _, how: __, ...body } = sent[0];
  assert.deepEqual(body, { k: 'TypeError', m: "Cannot read properties of undefined (reading 'price')", f: 'https://www.site.be/app.js?v=3', l: 12, c: 345, s: SITE_CODE, n: '$e', u: 'https://www.site.be/tarieven?email=an@example.com' });
});

test('reports a rejected promise nobody handled, and cuts a long message', () => {
  const { sent, window } = boot();
  const e = new window.Event('unhandledrejection');
  e.reason = { name: 'AbortError', message: 'x'.repeat(900) };
  window.dispatchEvent(e);
  const plain = new window.Event('unhandledrejection');
  plain.reason = 'timeout';
  window.dispatchEvent(plain);
  assert.equal(sent.length, 2);
  assert.equal(sent[0].k, 'AbortError');
  assert.equal(sent[0].m.length, 300);
  assert.equal(sent[1].k, 'UnhandledRejection');
  assert.equal(sent[1].m, 'timeout');
});

test('each error once, at most five per page load, and no resource that failed to load', () => {
  const { sent, window } = boot();
  const fire = (message) => {
    const e = new window.Event('error');
    Object.assign(e, { message, filename: 'https://www.site.be/app.js', lineno: 1, colno: 1 });
    window.dispatchEvent(e);
  };
  fire('a');
  fire('a');
  fire(undefined);
  assert.equal(sent.length, 1);
  for (const m of ['b', 'c', 'd', 'e', 'f', 'g']) fire(m);
  assert.equal(sent.length, 5);
});

test('measures nothing once the visitor objected, and only once when loaded twice', () => {
  const objected = boot({ cookie: '_nvivio_sid=0', nav: { responseStatus: 404 } });
  objected.hide();
  assert.equal(objected.sent.length, 0);

  const twice = boot({ nav: { responseStatus: 404 } });
  twice.window.eval(code);
  assert.equal(twice.sent.length, 1);
});

test('through the site’s own proxy the measurements go to the proxy', () => {
  const { sent } = boot({ src: `https://www.site.be/stats/h/${SITE_CODE}.js`, nav: { responseStatus: 500 } });
  assert.equal(sent[0].endpoint, 'https://www.site.be/stats/e');
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { Window } from 'happy-dom';
import { SITE_CODE_PLACEHOLDER } from '../../shared/src/site-id.ts';

const code = await readFile(new URL('../dist/s.js', import.meta.url), 'utf8');

// A build per site (dist/v/<cookie><links><hash>.js) as the ingest Worker serves it.
const SITE_CODE = 'NV-6T78AE9';
const siteBuild = (name) => readFileSync(new URL(`../dist/v/${name}.js`, import.meta.url), 'utf8').replaceAll(SITE_CODE_PLACEHOLDER, SITE_CODE);

// Stands in for fetch: records every event the script sends, with how it was sent. A beacon
// fails the test: blocklists drop every beacon to another domain (EasyPrivacy's
// "*$ping,third-party"), so the script must never use one.
function catchEvents(window, sent, answer = () => Promise.resolve({ ok: true })) {
  window.fetch = (endpoint, init) => {
    sent.push({ endpoint, ...JSON.parse(init.body), how: { method: init.method, keepalive: init.keepalive } });
    return answer();
  };
  window.navigator.sendBeacon = () => {
    throw new Error('the script sent a beacon');
  };
}

// Boots the minified script in a fresh DOM and records every event it sends. `before`
// runs first, like an inline script above the tag would.
function boot({ attrs = {}, url = 'https://www.site.be/tarieven?utm_source=x', referrer = 'https://www.google.com/', build = code, before, src = 'https://nviv.io/s.js', answer } = {}) {
  const window = new Window({ url });
  const { document } = window;
  const sent = [];
  Object.defineProperty(document, 'referrer', { value: referrer });
  catchEvents(window, sent, answer);
  document.title = 'Tarieven';
  document.body.innerHTML = `
    <a id="out" href="https://youtube.com/watch?v=1">Bekijk de video</a>
    <a id="pdf" href="/files/prijslijst.pdf">Prijslijst</a>
    <a id="in" href="/contact">contact</a>
    <button id="cta" data-event="signup" data-event-plan="pro">Start</button>`;
  const script = document.createElement('script');
  script.src = src;
  script.setAttribute('data-site', 'abc123');
  for (const [k, v] of Object.entries(attrs)) script.setAttribute(k, v);
  // Run the code with currentScript pointing at our tag, as a browser would.
  Object.defineProperty(document, 'currentScript', { value: script, configurable: true });
  before?.(window, document);
  window.eval(build);
  return { window, document, sent };
}

test('sends a pageview on load with referrer, title and screen width', () => {
  const { sent } = boot();
  assert.equal(sent.length, 1);
  const [pv] = sent;
  assert.equal(pv.endpoint, 'https://nviv.io/e');
  assert.equal(pv.s, 'abc123');
  assert.equal(pv.n, 'pv');
  assert.equal(pv.u, 'https://www.site.be/tarieven?utm_source=x');
  assert.equal(pv.r, 'https://www.google.com/');
  assert.equal(pv.t, 'Tarieven');
  assert.equal(typeof pv.w, 'number');
  assert.match(pv.i, /^[a-z0-9]+$/);
  // The language is the browser's Accept-Language header; the script leaves it out.
  assert.equal(pv.l, undefined);
  // A keepalive fetch, so it also leaves when the page is closing, like a beacon would.
  assert.deepEqual(pv.how, { method: 'POST', keepalive: true });
  // No cookie id without consent: the field is left out (ingest reads that as none).
  assert.equal(pv.c, undefined);
});

test('uses data-api for first-party proxies', () => {
  const { sent } = boot({ attrs: { 'data-api': '/stats/e' } });
  assert.equal(sent[0].endpoint, '/stats/e');
});

test("sends events next to the script, so a proxy on the site's own domain needs no data-api", () => {
  assert.equal(boot({ src: 'https://nviv.io/js/NV-6T78AE9.js', build: siteBuild('000') }).sent[0].endpoint, 'https://nviv.io/e');
  assert.equal(boot({ src: 'https://www.site.be/stats/js/NV-6T78AE9.js', build: siteBuild('000') }).sent[0].endpoint, 'https://www.site.be/stats/e');
  assert.equal(boot({ src: 'https://www.site.be/stats/s.js' }).sent[0].endpoint, 'https://www.site.be/stats/e');
});

test('a request a blocker stops ends quietly, without an error on the page', async () => {
  const failures = [];
  const onRejection = (e) => failures.push(e);
  process.on('unhandledRejection', onRejection);
  const { window } = boot({ answer: () => Promise.reject(new TypeError('Failed to fetch')) });
  window.nvivio.track('signup');
  await new Promise((r) => setTimeout(r, 20));
  process.off('unhandledRejection', onRejection);
  assert.deepEqual(failures, []);
});

test('SPA navigation via pushState sends engagement for the old page and a new pageview', () => {
  const { window, sent } = boot();
  const firstPv = sent[0].i;
  window.history.pushState({}, '', '/hoe-het-werkt');
  assert.deepEqual(sent.map((e) => e.n), ['pv', 'en', 'pv']);
  assert.equal(sent[1].i, firstPv);
  assert.equal(sent[2].u, 'https://www.site.be/hoe-het-werkt');
  assert.notEqual(sent[2].i, firstPv);
});

test('pushState to the same URL does not double count', () => {
  const { window, sent } = boot();
  window.history.pushState({}, '', '/tarieven?utm_source=x');
  assert.equal(sent.length, 1);
});

test('installed twice on one page, it still counts everything once', () => {
  const { window, document, sent } = boot();
  // A second copy, say from a plugin next to the theme: a newer file and another tag.
  const second = document.createElement('script');
  second.src = 'https://nviv.io/s.e39d6ffa.js';
  second.setAttribute('data-site', 'abc123');
  Object.defineProperty(document, 'currentScript', { value: second, configurable: true });
  window.eval(code);
  assert.equal(sent.length, 1);

  document.getElementById('cta').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  window.history.pushState({}, '', '/hoe-het-werkt');
  window.nvivio.track('checkout');
  assert.deepEqual(sent.map((e) => e.n), ['pv', 'signup', 'en', 'pv', 'checkout']);
});

test('visibilitychange to hidden sends engagement with duration and scroll', () => {
  const { window, document, sent } = boot();
  Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
  Object.defineProperty(document, 'hidden', { value: true, configurable: true });
  document.dispatchEvent(new window.Event('visibilitychange'));
  const en = sent.find((e) => e.n === 'en');
  assert.ok(en);
  assert.equal(typeof en.d, 'number');
  assert.equal(typeof en.x, 'number');
  // A second hidden event without becoming visible again must not send twice.
  document.dispatchEvent(new window.Event('visibilitychange'));
  assert.equal(sent.filter((e) => e.n === 'en').length, 1);
});

// What the ingest and the app's waves.ts tell a person from software by: a person scrolls or
// moves a pointer, a browser driven by software says so itself (navigator.webdriver).
test('engagement says whether the visitor scrolled or moved a pointer', () => {
  const hide = ({ window, document }) => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new window.Event('visibilitychange'));
  };
  const still = boot();
  hide(still);
  assert.equal(still.sent.find((e) => e.n === 'en').a, 0);

  const moved = boot();
  moved.document.dispatchEvent(new moved.window.Event('pointermove', { bubbles: true }));
  hide(moved);
  assert.equal(moved.sent.find((e) => e.n === 'en').a, 1);

  const scrolled = boot();
  scrolled.window.dispatchEvent(new scrolled.window.Event('scroll'));
  hide(scrolled);
  assert.equal(scrolled.sent.find((e) => e.n === 'en').a, 1);
});

test('a browser driven by software says so with its pageview', () => {
  const driven = boot({ before: (window) => Object.defineProperty(window.navigator, 'webdriver', { value: true, configurable: true }) });
  assert.equal(driven.sent[0].b, true);
  const person = boot({ before: (window) => Object.defineProperty(window.navigator, 'webdriver', { value: false, configurable: true }) });
  assert.equal(person.sent[0].b, false);
});

test('reports clicks on links that leave the site or end in a file name, never on pages of the site', () => {
  const { document, sent } = boot();
  document.body.insertAdjacentHTML('beforeend', '<a id="page" href="/over-ons.html">Over ons</a><a id="php" href="/index.php?p=2">Home</a>');
  const click = (id) => document.getElementById(id).dispatchEvent(new document.defaultView.MouseEvent('click', { bubbles: true }));
  // happy-dom follows links on click, so the outbound one goes last.
  click('pdf');
  click('in');
  click('page');
  click('php');
  click('out');
  // "ln": the ingest tells the download from the outbound link (linkClick in packages/shared).
  // The link text travels along, so a visit can end with "clicked 'Bekijk de video'".
  assert.deepEqual(sent.slice(1).map((e) => [e.n, e.p.url, e.p.text]), [
    ['ln', 'https://www.site.be/files/prijslijst.pdf', 'Prijslijst'],
    ['ln', 'https://youtube.com/watch?v=1', 'Bekijk de video']
  ]);
});

test('data-event attributes become custom events with props', () => {
  const { document, sent } = boot();
  document.getElementById('cta').dispatchEvent(new document.defaultView.MouseEvent('click', { bubbles: true }));
  const ev = sent.at(-1);
  assert.equal(ev.n, 'signup');
  assert.deepEqual(ev.p, { plan: 'pro' });
});

test('window.nvivio.track sends custom events', () => {
  const { window, sent } = boot();
  window.nvivio.track('checkout', { value: 49 });
  assert.equal(sent.at(-1).n, 'checkout');
  assert.deepEqual(sent.at(-1).p, { value: 49 });
});

test('an amount travels as the property revenue, from track() and from data-event-revenue, as it was given', () => {
  // The ingest reads it (packages/shared/src/revenue.ts): the script needs no code of its own for it.
  const { window, document, sent } = boot();
  window.nvivio.track('purchase', { revenue: { amount: 49.95, currency: 'EUR' }, plan: 'pro' });
  assert.equal(sent.at(-1).n, 'purchase');
  assert.deepEqual(sent.at(-1).p, { revenue: { amount: 49.95, currency: 'EUR' }, plan: 'pro' });
  document.body.insertAdjacentHTML('beforeend', '<button id="buy" data-event="purchase" data-event-revenue="49.95 EUR">Pay</button>');
  document.getElementById('buy').dispatchEvent(new document.defaultView.MouseEvent('click', { bubbles: true }));
  assert.deepEqual(sent.at(-1).p, { revenue: '49.95 EUR' });
});

test('every build stays within the budget: at most 1,018 bytes gzip', () => {
  const builds = ['s.js', ...['000', '001', '010', '011', '100', '101', '110', '111'].map((v) => `v/${v}.js`)];
  for (const b of builds) {
    const size = gzipSync(readFileSync(new URL(`../dist/${b}`, import.meta.url)), { level: 9 }).length;
    assert.ok(size <= 1018, `${b} is ${size} bytes gzip`);
  }
});

test('privacy mode: no cookie until consent() is called', () => {
  const { window, document, sent } = boot();
  assert.equal(document.cookie, '');
  window.nvivio.consent();
  assert.match(document.cookie, /_nvivio_sid=[a-z0-9]+/);
  window.nvivio.track('after');
  assert.match(sent.at(-1).c, /^[a-z0-9]+$/);
});

test('data-consent="none" sets the cookie immediately', () => {
  const { document, sent } = boot({ attrs: { 'data-consent': 'none' } });
  assert.match(document.cookie, /_nvivio_sid=/);
  assert.match(sent[0].c, /^[a-z0-9]+$/);
});

test('a visitor who objected sends nothing, in every build, and consent does not undo it', () => {
  for (const build of [code, siteBuild('110'), siteBuild('010')]) {
    // optout.js on the site's privacy page stores the objection as _nvivio_sid=0.
    const { window, document, sent } = boot({ build, before: (w, d) => (d.cookie = '_nvivio_sid=0; path=/') });
    window.history.pushState({}, '', '/hoe-het-werkt');
    document.getElementById('cta').click();
    window.nvivio.track('signup');
    window.nvivio.consent();
    assert.equal(sent.length, 0);
    assert.match(document.cookie, /_nvivio_sid=0(;|$)/);
  }
});

test('an objection counts from that moment, and withdrawing it lets the page count again', () => {
  const { window, document, sent } = boot();
  assert.equal(sent.length, 1);
  document.cookie = '_nvivio_sid=0; path=/';
  window.nvivio.track('signup');
  assert.equal(sent.length, 1);
  document.cookie = '_nvivio_sid=; path=/; max-age=0';
  window.nvivio.track('signup');
  assert.deepEqual(sent.map((e) => e.n), ['pv', 'signup']);
});

test('never writes localStorage or sessionStorage', () => {
  const { window } = boot();
  window.nvivio.consent();
  assert.equal(window.localStorage.length, 0);
  assert.equal(window.sessionStorage.length, 0);
});

test('calls made before the script loaded wait in line: consent first, then the events', () => {
  const { sent } = boot({
    before(window) {
      // The optional line from the install page, then a page that tracks right away.
      window.eval('window.nvivio=window.nvivio||{q:[],track:function(n,p){this.q.push([n,p])},consent:function(){this.c=1}}');
      window.nvivio.track('early', { from: 'inline' });
      window.nvivio.consent();
    }
  });
  assert.deepEqual(sent.map((e) => e.n), ['pv', 'early']);
  assert.match(sent[0].c, /^[a-z0-9]+$/, 'the first pageview already carries the cookie');
  assert.equal(sent[1].i, sent[0].i);
  assert.deepEqual(sent[1].p, { from: 'inline' });
});

test('a page Chrome renders ahead counts only once the visitor opens it', () => {
  const { document, window, sent } = boot({
    before(window, document) {
      Object.defineProperty(document, 'prerendering', { value: true, configurable: true });
    }
  });
  assert.equal(sent.length, 0);
  Object.defineProperty(document, 'prerendering', { value: false, configurable: true });
  document.dispatchEvent(new window.Event('prerenderingchange'));
  assert.deepEqual(sent.map((e) => e.n), ['pv']);
});

test('a jump to an anchor on the same page is no new pageview', () => {
  const { window, sent } = boot();
  window.history.pushState({}, '', '/tarieven?utm_source=x#prijzen');
  window.dispatchEvent(new window.PopStateEvent('popstate'));
  assert.equal(sent.length, 1);
});

test('a build per site carries its code and only what the site uses', () => {
  // Privacy mode, no link clicks, no hash routes: the smallest build.
  const { window, document, sent } = boot({ build: siteBuild('000'), attrs: { 'data-site': 'ignored' } });
  assert.equal(sent[0].s, SITE_CODE);
  assert.equal('c' in sent[0], false);
  window.nvivio.consent();
  assert.equal(document.cookie, '', 'privacy mode never sets a cookie, consent or not');
  document.getElementById('pdf').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  document.getElementById('cta').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  assert.deepEqual(sent.map((e) => e.n), ['pv', 'signup']);
});

test('with hash routes on, every #/route is a page of its own', () => {
  const { window, document, sent } = boot({ build: siteBuild('111'), url: 'https://www.site.be/#/home' });
  window.history.pushState({}, '', '/#/prijzen');
  assert.deepEqual(sent.map((e) => e.n), ['pv', 'en', 'pv']);
  assert.equal(sent[0].u, 'https://www.site.be/#/home');
  assert.equal(sent[1].i, sent[0].i, 'the time on #/home belongs to its pageview');
  assert.equal(sent[2].u, 'https://www.site.be/#/prijzen');
  window.nvivio.consent();
  assert.match(document.cookie, /_nvivio_sid=/);
  document.getElementById('pdf').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  assert.equal(sent.at(-1).n, 'ln');
});

// The objection box (dist/optout.js) on a site's privacy page, in the page's language.
const optoutCode = readFileSync(new URL('../dist/optout.js', import.meta.url), 'utf8');

function optoutBox({ lang = 'nl', url = 'https://www.site.be/privacy', gpc = false, before } = {}) {
  // The tag sits in the page, so happy-dom would fetch the live optout.js too: never.
  const window = new Window({ url, settings: { disableJavaScriptFileLoading: true, handleDisabledFileLoadingAsSuccess: true } });
  const { document } = window;
  document.documentElement.lang = lang;
  if (gpc) Object.defineProperty(window.navigator, 'globalPrivacyControl', { value: true });
  document.body.innerHTML = '<h2>Statistieken</h2><p>Deze site meet bezoeken met Nvivio.</p>';
  const tag = document.createElement('script');
  tag.src = 'https://nviv.io/optout.js';
  document.body.append(tag);
  Object.defineProperty(document, 'currentScript', { value: tag, configurable: true });
  before?.(window, document);
  window.eval(optoutCode);
  const box = document.querySelector('.nvivio-optout');
  return { window, document, box, input: box?.querySelector('input') };
}

test('the objection box asks in the page language and stores an objection the script obeys', () => {
  const { window, document, box, input } = optoutBox();
  assert.equal(box.nextElementSibling.tagName, 'SCRIPT');
  assert.match(box.textContent, /Tel mijn bezoeken mee/);
  assert.match(box.textContent, /Je bezoeken worden meegeteld\./);
  assert.equal(input.checked, true);

  input.checked = false;
  input.dispatchEvent(new window.Event('change'));
  assert.match(document.cookie, /_nvivio_sid=0/);
  assert.match(box.textContent, /niet meegeteld/);

  // The script on the same page counts nothing from now on.
  const sent = [];
  catchEvents(window, sent);
  const tag = document.createElement('script');
  tag.src = 'https://nviv.io/s.js';
  tag.setAttribute('data-site', 'abc123');
  Object.defineProperty(document, 'currentScript', { value: tag, configurable: true });
  window.eval(code);
  window.nvivio.track('signup');
  assert.equal(sent.length, 0);

  // Ticking it again withdraws the objection.
  input.checked = true;
  input.dispatchEvent(new window.Event('change'));
  assert.doesNotMatch(document.cookie, /_nvivio_sid/);
  window.nvivio.track('signup');
  assert.deepEqual(sent.map((e) => e.n), ['signup']);
});

test('the objection box shows the cookie code, also after an objection, and English for other languages', () => {
  const { window, box, input } = optoutBox({ lang: 'ja', before: (w, d) => (d.cookie = '_nvivio_sid=k3x9q2m1abc; path=/') });
  assert.match(box.textContent, /Count my visits/);
  assert.match(box.textContent, /c:k3x9q2m1abc/);
  input.checked = false;
  input.dispatchEvent(new window.Event('change'));
  assert.match(box.textContent, /not counted/);
  assert.match(box.textContent, /c:k3x9q2m1abc/);
});

test('the objection box says that Global Privacy Control already stops the counting', () => {
  const { box, input } = optoutBox({ lang: 'fr-BE', gpc: true });
  assert.equal(input, null);
  assert.match(box.textContent, /Global Privacy Control/);
  assert.match(box.textContent, /ne sont donc pas comptées/);
});

test('the objection box speaks all 24 EU languages', () => {
  for (const lang of ['bg', 'cs', 'da', 'de', 'el', 'en', 'es', 'et', 'fi', 'fr', 'ga', 'hr', 'hu', 'it', 'lt', 'lv', 'mt', 'nl', 'pl', 'pt', 'ro', 'sk', 'sl', 'sv']) {
    const { box } = optoutBox({ lang });
    const english = lang !== 'en' && /Count my visits/.test(box.textContent);
    assert.equal(english, false, lang);
  }
});

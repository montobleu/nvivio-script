// The badge (src/badge.js) against the dashboard's code to copy (packages/shared/src/badge.ts):
// the same text, link and style, drawn where the page wants it, and a plain HTML link only
// checked. It tells nviv.io/badge once the link is really visible.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Window } from 'happy-dom';
import { BADGE_TEXT, badgeCode, badgeCss, badgeIcon, badgeLink, badgeRing, badgeText } from '../../shared/src/badge.ts';

const code = await readFile(new URL('../dist/badge.js', import.meta.url), 'utf8');

// timers: run each timer at once (the default), or collect them in an array to run later.
function boot({ attrs = {}, body = '', lang = 'nl', tracker = true, rect = { left: 10, top: 2000, width: 140, height: 20 }, url = 'https://www.bakkerij.be/over-ons', timers = null } = {}) {
  const window = new Window({ url });
  const { document } = window;
  const sent = [];
  document.documentElement.lang = lang;
  document.body.innerHTML = `${tracker ? '<script src="https://nviv.io/js/NV-6T78AE9.js"></script>' : ''}${body}`;
  window.fetch = (url, init) => {
    sent.push({ url, ...JSON.parse(init.body) });
    return Promise.resolve(new window.Response(''));
  };
  window.setTimeout = (fn, ms) => (timers ? timers.push({ fn, ms }) : fn());
  window.HTMLElement.prototype.getBoundingClientRect = () => ({ ...rect, right: rect.left + rect.width, bottom: rect.top + rect.height });
  const script = document.createElement('script');
  script.src = 'https://nviv.io/badge.js';
  for (const [k, v] of Object.entries(attrs)) script.setAttribute(k, v);
  Object.defineProperty(document, 'currentScript', { value: script, configurable: true });
  window.eval(code);
  return { window, document, sent };
}

// The ring as the dashboard's code draws it, serialised by the same DOM as the badge's (happy-dom
// writes <circle></circle> where badgeIcon writes <circle/>), so the two compare attribute for attribute.
function ring(document, size, theme) {
  const box = document.createElement('div');
  box.innerHTML = badgeIcon(size, theme);
  return box.firstChild.outerHTML;
}

test('carries the same text in every language as the dashboard', () => {
  for (const [lang, text] of Object.entries(BADGE_TEXT)) assert.ok(code.includes(JSON.stringify(text).slice(1, -1)) || code.includes(text), lang);
});

test('draws the small badge in the footer element, in the page language, and tells nviv.io once visible', () => {
  const { document, sent } = boot({ body: '<footer><div id="nvivio-badge"></div></footer>' });
  const a = document.querySelector('#nvivio-badge a');
  assert.equal(a.textContent, badgeText('nl'));
  assert.equal(a.getAttribute('href'), badgeLink('bakkerij.be'));
  assert.equal(a.getAttribute('style'), badgeCss('small', 'light', 'footer', true));
  assert.equal(a.querySelector('svg circle').getAttribute('stroke'), badgeRing('light'));
  assert.equal(a.querySelector('svg').outerHTML, ring(document, 'small', 'light'));
  assert.deepEqual(sent, [{ url: 'https://nviv.io/badge', s: 'NV-6T78AE9', u: 'https://www.bakkerij.be/over-ons' }]);
});

test('every size and theme looks as the dashboard shows it; without a place it goes in the corner', () => {
  for (const [size, theme] of [['standard', 'dark'], ['small', 'dark'], ['text', 'light']]) {
    const { document } = boot({ attrs: { 'data-size': size, 'data-theme': theme }, body: '<div id="nvivio-badge"></div>', lang: 'de' });
    const a = document.getElementById('nvivio-badge-link');
    assert.equal(a.getAttribute('style'), badgeCss(size, theme, 'footer', true), size);
    assert.equal(a.textContent, BADGE_TEXT.de);
    // The ring keeps the brand blue in a text link, whatever the site's colours.
    assert.equal(a.querySelector('circle').getAttribute('stroke'), badgeRing(size === 'text' ? 'light' : theme), size);
    assert.equal(a.querySelector('svg').outerHTML, ring(document, size, theme), size);
  }
  // A text link needs a place in the page: in the corner it is the small badge.
  const { document } = boot({ attrs: { 'data-size': 'text' }, lang: 'fr-BE' });
  assert.equal(document.getElementById('nvivio-badge-link').getAttribute('style'), badgeCss('small', 'light', 'corner', true));
  assert.equal(document.getElementById('nvivio-badge-link').textContent, BADGE_TEXT.fr);
});

test('takes the site from data-site when the Nvivio script is not on the page (yet), and draws nothing without either', () => {
  const own = boot({ attrs: { 'data-site': 'NV-6T78AE9' }, tracker: false, body: '<div id="nvivio-badge"></div>' });
  assert.equal(own.document.querySelectorAll('#nvivio-badge a').length, 1);
  assert.deepEqual(own.sent, [{ url: 'https://nviv.io/badge', s: 'NV-6T78AE9', u: 'https://www.bakkerij.be/over-ons' }]);
  const none = boot({ tracker: false, body: '<div id="nvivio-badge"></div>' });
  assert.equal(none.document.querySelectorAll('a').length, 0);
  assert.equal(none.sent.length, 0);
});

test('leaves the ring out with data-icon="off"', () => {
  const { document } = boot({ attrs: { 'data-icon': 'off' }, body: '<div id="nvivio-badge"></div>' });
  const a = document.getElementById('nvivio-badge-link');
  assert.equal(a.querySelector('svg'), null);
  assert.equal(a.getAttribute('style'), badgeCss('small', 'light', 'footer'));
  assert.equal(a.textContent, BADGE_TEXT.nl);
});

test('marks the badge nofollow: the one it draws, the HTML link, and an HTML link from before that', () => {
  // Drawn by the script: opens in a new tab, so noopener too.
  const drawn = boot({ body: '<div id="nvivio-badge"></div>' });
  assert.equal(drawn.document.getElementById('nvivio-badge-link').rel, 'nofollow noopener');
  // The HTML link to copy has it in the code itself, so a crawler that runs no script sees it.
  const html = badgeCode({ size: 'standard', theme: 'light', place: 'footer', lang: 'nl', icon: true }, 'www.bakkerij.be').html.split('\n')[0];
  assert.match(html, /^<a href="https:\/\/nvivio\.com\/\?via=bakkerij\.be" rel="nofollow" data-nvivio-badge /);
  assert.equal(boot({ body: html }).document.querySelector('a').rel, 'nofollow');
  // A link copied before that gets it from the script, next to what it had; one that has it stays as it is.
  const old = '<a data-nvivio-badge href="https://nvivio.com/?via=bakkerij.be">Nvivio</a>';
  assert.equal(boot({ body: old }).document.querySelector('a').rel, 'nofollow');
  assert.equal(boot({ body: old.replace('<a ', '<a rel="noopener" ') }).document.querySelector('a').rel, 'noopener nofollow');
  assert.equal(boot({ body: old.replace('<a ', '<a rel="sponsored NoFollow" ') }).document.querySelector('a').rel, 'sponsored NoFollow');
  // A link to somewhere else is not the badge, and is left alone.
  assert.equal(boot({ body: '<a data-nvivio-badge href="https://elders.example/">x</a>' }).document.querySelector('a').rel, '');
});

test('only checks a plain HTML link, and only one that links to nvivio.com', () => {
  const html = badgeCode({ size: 'standard', theme: 'light', place: 'footer', lang: 'nl', icon: true }, 'www.bakkerij.be').html.split('\n')[0];
  const ok = boot({ body: html });
  assert.equal(ok.document.querySelectorAll('a').length, 1);
  assert.equal(ok.document.querySelector('a').textContent, BADGE_TEXT.nl);
  assert.equal(ok.sent.length, 1);
  const elsewhere = boot({ body: '<a data-nvivio-badge href="https://elders.example/">Privacyvriendelijke analytics door Nvivio</a>' });
  assert.equal(elsewhere.sent.length, 0);
});

test('tells nothing when the badge is hidden, too small or transparent', () => {
  assert.equal(boot({ body: '<div id="nvivio-badge" style="display:none"></div>' }).sent.length, 0);
  assert.equal(boot({ body: '<div id="nvivio-badge"></div>', rect: { left: 0, top: 2000, width: 20, height: 5 } }).sent.length, 0);
  assert.equal(boot({ body: '<div id="nvivio-badge" style="opacity:.2"></div>' }).sent.length, 0);
});

test('sends the page without its query', () => {
  const { sent } = boot({ body: '<div id="nvivio-badge"></div>', url: 'https://www.bakkerij.be/over-ons?email=jan@example.com#team' });
  assert.deepEqual(sent, [{ url: 'https://nviv.io/badge', s: 'NV-6T78AE9', u: 'https://www.bakkerij.be/over-ons' }]);
});

// An app that builds its footer in the browser: the script ran before the footer was there.
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const run = (timers, ms) => timers.filter((t) => t.ms === ms).forEach((t) => t.fn());

test('with data-place="footer" it waits for a footer the app builds later, and draws again in a new one', async () => {
  const timers = [];
  const { document, sent } = boot({ attrs: { 'data-place': 'footer' }, timers });
  assert.equal(document.getElementById('nvivio-badge-link'), null);
  document.body.insertAdjacentHTML('beforeend', '<footer><div id="nvivio-badge"></div></footer>');
  await tick();
  const a = document.querySelector('#nvivio-badge a');
  assert.ok(a, 'drawn in the footer');
  assert.equal(a.getAttribute('style'), badgeCss('small', 'light', 'footer', true));
  run(timers, 1500);
  assert.equal(sent.length, 1);
  // Another route: the app replaces its footer. The badge comes back, and is told only once.
  document.querySelector('footer').remove();
  document.body.insertAdjacentHTML('beforeend', '<footer><div id="nvivio-badge"></div></footer>');
  await tick();
  assert.equal(document.querySelectorAll('#nvivio-badge a').length, 1);
  run(timers, 1500);
  run(timers, 10000);
  assert.equal(sent.length, 1);
  assert.equal(document.querySelectorAll('a').length, 1);
});

test('with data-place="footer" it also waits for an HTML link, and goes in the corner when no footer comes', async () => {
  const timers = [];
  const html = badgeCode({ size: 'standard', theme: 'light', place: 'footer', lang: 'nl', icon: true }, 'www.bakkerij.be').html.split('\n')[0];
  const later = boot({ attrs: { 'data-place': 'footer' }, timers });
  later.document.body.insertAdjacentHTML('beforeend', html);
  await tick();
  run(timers, 1500);
  assert.equal(later.document.querySelectorAll('a').length, 1);
  assert.equal(later.sent.length, 1);

  const never = [];
  const lone = boot({ attrs: { 'data-place': 'footer' }, timers: never });
  await tick();
  assert.equal(lone.document.getElementById('nvivio-badge-link'), null);
  run(never, 10000);
  assert.equal(lone.document.getElementById('nvivio-badge-link').getAttribute('style'), badgeCss('small', 'light', 'corner', true));
  run(never, 1500);
  assert.equal(lone.sent.length, 1);
});

test('code from before data-place is placed at once, as it always was', () => {
  const timers = [];
  const { document } = boot({ timers });
  // No footer on the page yet: the corner, right away.
  assert.equal(document.getElementById('nvivio-badge-link').getAttribute('style'), badgeCss('small', 'light', 'corner', true));
  assert.ok(!timers.some((t) => t.ms === 10000));
});

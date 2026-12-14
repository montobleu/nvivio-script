// The Nvivio badge: "Privacy-friendly analytics by Nvivio", a link to nvivio.com/?via=example.com.
//
//   <script defer src="https://nviv.io/badge.js" data-size="small" data-theme="light"></script>
//
// draws it in the element with id "nvivio-badge" if the page has one, otherwise in the bottom
// right corner. data-size: "text" (a link in the site's own font and colour), "small" (the
// default) or "standard"; data-theme: "light" or "dark"; data-icon="off" leaves out the Nvivio
// ring before the text; the text follows data-lang, else the page's <html lang>. A page that already has the link as plain HTML (<a data-nvivio-badge>,
// the code on Badge and referrals) gets nothing drawn: this script only checks that link.
//
// data-place="footer" (the dashboard's code since November 2026) waits for that element or
// link: an app that builds its footer in the browser has neither when this script runs. When
// the app builds a new footer, the badge is drawn in it again; if no footer comes within
// 10 seconds, the badge goes in the corner after all. Without data-place (older code) it is
// placed at once, as it always was.
//
// Once the link is really visible (laid out, not hidden or transparent, not covered) it tells
// nviv.io/badge, which notes it for the site: Free with the badge counts more pageviews and
// events, a paid plan pays less (packages/shared/src/plans.ts). Nothing about the visitor is
// sent or stored, and of the page only its address without the query. The site code comes from data-site on this tag, or from the page's Nvivio
// script. Texts and styles are those of packages/shared/src/badge.ts (test/badge.test.mjs).
(function () {
  var me = document.currentScript;
  var base = me ? new URL(me.src).origin : 'https://nviv.io';
  var T = {
    en: 'Privacy-friendly analytics by Nvivio',
    bg: 'Аналитика с грижа за поверителността от Nvivio',
    cs: 'Analytika šetrná k soukromí od Nvivio',
    da: 'Privatlivsvenlig webanalyse fra Nvivio',
    de: 'Datenschutzfreundliche Webanalyse von Nvivio',
    el: 'Στατιστικά φιλικά προς το απόρρητο από το Nvivio',
    es: 'Analítica respetuosa con la privacidad por Nvivio',
    et: 'Privaatsussõbralik analüütika: Nvivio',
    fi: 'Yksityisyyttä kunnioittava analytiikka: Nvivio',
    fr: 'Analytics respectueux de la vie privée par Nvivio',
    ga: 'Anailísíocht chairdiúil don phríobháideacht ó Nvivio',
    hr: 'Analitika koja poštuje privatnost: Nvivio',
    hu: 'Adatvédelem-barát webanalitika: Nvivio',
    it: 'Statistiche rispettose della privacy con Nvivio',
    lt: 'Privatumą gerbianti analitika: Nvivio',
    lv: 'Privātumam draudzīga analītika: Nvivio',
    mt: 'Analitika favur il-privatezza minn Nvivio',
    nl: 'Privacyvriendelijke analytics door Nvivio',
    pl: 'Analityka szanująca prywatność od Nvivio',
    pt: 'Analítica que respeita a privacidade, por Nvivio',
    ro: 'Statistici care respectă confidențialitatea, de la Nvivio',
    sk: 'Analytika šetrná k súkromiu od Nvivio',
    sl: 'Do zasebnosti prijazna analitika Nvivio',
    sv: 'Integritetsvänlig webbanalys från Nvivio'
  };
  var THEME = { light: ['#fff', '#2b2f6b', '#d7d9ee'], dark: ['#1d1f2e', '#e8e9f5', '#3a3d55'] };
  var FONT = 'system-ui,-apple-system,sans-serif';

  function attr(name) {
    return (me && me.getAttribute(name)) || '';
  }

  function siteCode() {
    var own = attr('data-site');
    if (own) return own;
    var tags = document.querySelectorAll('script[src]');
    for (var i = 0; i < tags.length; i++) {
      var m = /\/js\/(NV-[0-9A-Za-z]{7})\.js/.exec(tags[i].src);
      if (m) return m[1];
      if (tags[i].getAttribute('data-site')) return tags[i].getAttribute('data-site');
    }
    return null;
  }

  function css(size, theme, place, icon) {
    if (size === 'text') return 'font:inherit;color:inherit;text-decoration:underline';
    var c = THEME[theme] || THEME.light;
    var box = size === 'small' ? 'font:500 11px/1.25 ' + FONT + ';padding:3px 8px' : 'font:500 13px/1.25 ' + FONT + ';padding:5px 12px';
    return (
      (icon ? 'display:inline-flex;align-items:center;gap:.4em;' : 'display:inline-block;') + box + ';color:' + c[1] + ';background:' + c[0] + ';border:1px solid ' + c[2] +
      ';border-radius:999px;text-decoration:none;max-width:100%' +
      (place === 'corner' ? ';position:fixed;right:12px;bottom:12px;z-index:2147483000;box-shadow:0 1px 3px rgba(0,0,0,.12);max-width:calc(100vw - 24px)' : '')
    );
  }

  // The ring from Nvivio's logo, as tall as the text; in a text link it sits on the line.
  function ring(size, theme) {
    var line = size === 'text' ? ' style="vertical-align:-.125em;margin-right:.3em"' : '';
    var color = size !== 'text' && theme === 'dark' ? '#7b93ff' : '#3257fc';
    return '<svg width="1em" height="1em" viewBox="0 0 16 16" aria-hidden="true"' + line + '><circle cx="8" cy="8" r="5.5" fill="none" stroke="' + color + '" stroke-width="3"/></svg>';
  }

  function visible(el) {
    var r = el.getBoundingClientRect();
    if (r.width < 40 || r.height < 10) return false;
    for (var p = el; p && p.nodeType === 1; p = p.parentElement) {
      var c = getComputedStyle(p);
      if (c.display === 'none' || c.visibility === 'hidden' || parseFloat(c.opacity) < 0.5) return false;
    }
    var x = r.left + r.width / 2, y = r.top + r.height / 2;
    // In view: nothing may cover it. Below the fold (a footer) counts as on the page.
    if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return true;
    var top = document.elementFromPoint(x, y);
    return top === el || el.contains(top);
  }

  function draw() {
    var host = document.getElementById('nvivio-badge');
    var size = attr('data-size');
    if (size !== 'text' && size !== 'standard') size = 'small';
    // A text link takes the site's own colours, so it needs a place in the page.
    if (size === 'text' && !host) size = 'small';
    var name = location.hostname.toLowerCase().replace(/^www\./, '');
    var lang = (attr('data-lang') || document.documentElement.lang || 'en').slice(0, 2).toLowerCase();
    var theme = attr('data-theme') === 'dark' ? 'dark' : 'light';
    var icon = attr('data-icon') !== 'off';
    var a = document.createElement('a');
    a.id = 'nvivio-badge-link';
    a.href = 'https://nvivio.com/?via=' + encodeURIComponent(name);
    a.target = '_blank';
    // nofollow: the badge is a link a site places for something in return (more units, a
    // discount, Community), so it must not pass ranking to nvivio.com (Google's link spam policy).
    a.rel = 'nofollow noopener';
    if (icon) a.innerHTML = ring(size, theme);
    a.appendChild(document.createTextNode(T[lang] || T.en));
    a.setAttribute('style', css(size, theme, host ? 'footer' : 'corner', icon));
    (host || document.body).appendChild(a);
    return a;
  }

  // Once per page: the first badge that is really visible after a moment tells nviv.io.
  var told = false;
  function check(code, a) {
    setTimeout(function () {
      if (told || !visible(a)) return;
      told = true;
      fetch(base + '/badge', { method: 'POST', body: JSON.stringify({ s: code, u: location.origin + location.pathname }), keepalive: true, credentials: 'omit' }).catch(function () {});
    }, 1500);
  }

  // The badge in its place: the HTML link if the page has one (it counts when it links to
  // nvivio.com; then nothing is drawn), else drawn in #nvivio-badge, or in the corner when
  // anywhere is allowed. False while the place is not there yet.
  function place(code, anywhere) {
    if (document.getElementById('nvivio-badge-link')) return true;
    var a = document.querySelector('a[data-nvivio-badge]');
    if (a) {
      if (a.href.indexOf('https://nvivio.com/') === 0 && !a.hasAttribute('data-nvivio-checked')) {
        a.setAttribute('data-nvivio-checked', '');
        // An HTML link copied before the code had rel="nofollow" gets it here, next to what it has.
        if (!/(^|\s)nofollow(\s|$)/i.test(a.rel)) a.rel = (a.rel ? a.rel + ' ' : '') + 'nofollow';
        check(code, a);
      }
      return true;
    }
    if (!anywhere && !document.getElementById('nvivio-badge')) return false;
    check(code, draw());
    return true;
  }

  function show() {
    var code = siteCode();
    if (!code) return;
    if (attr('data-place') !== 'footer' || typeof MutationObserver !== 'function') return void place(code, true);
    var found = place(code, false);
    // Watch for as long as the page lives: an app may build its footer later, or anew on
    // every route. place() is a lookup by id first, so this stays cheap.
    new MutationObserver(function () {
      if (place(code, false)) found = true;
    }).observe(document.documentElement, { childList: true, subtree: true });
    // Ten seconds for the footer, then the corner after all.
    setTimeout(function () {
      if (!found) found = place(code, true);
    }, 10 * 1000);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', show);
  else show();
})();

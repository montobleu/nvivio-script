// The Nvivio badge on a customer's site: "Privacy-friendly analytics by Nvivio", linking to
// nvivio.com/?via=example.com (the site's own name is in the link, not in the text). Three sizes (a text link in the site's own font, a small pill,
// the standard pill), light or dark, in the site's footer or in the bottom right corner, with
// or without the Nvivio ring in front of the text.
// Two ways to put it there, both checked by nviv.io/badge.js (packages/script/src/badge.js):
//
//   script   badge.js draws the link itself, in the page's language
//   html     the link is plain HTML (shows without JavaScript); badge.js only checks it
//
// The dashboard builds the code to copy from here (badgeCode). badge.js carries the same texts
// and styles; packages/script/test/badge.test.mjs keeps the two the same. No imports at run
// time, so that test can load this file as it is.

import type { Locale } from './i18n';

export const BADGE_SIZES = ['text', 'small', 'standard'] as const;
export const BADGE_THEMES = ['light', 'dark'] as const;
export const BADGE_PLACES = ['footer', 'corner'] as const;
export type BadgeSize = (typeof BADGE_SIZES)[number];
export type BadgeTheme = (typeof BADGE_THEMES)[number];
export type BadgePlace = (typeof BADGE_PLACES)[number];

/** How the badge looks, as chosen in Subscription (organizations.badge_style). */
export interface BadgeStyle {
  size: BadgeSize;
  theme: BadgeTheme;
  place: BadgePlace;
  /** The language of the HTML link; the script follows the page's own. */
  lang: Locale;
  /** The Nvivio ring before the text, so the badge is recognised at a glance. */
  icon: boolean;
}

export const DEFAULT_BADGE_STYLE: BadgeStyle = { size: 'small', theme: 'light', place: 'footer', lang: 'en', icon: true };

/**
 * "Privacy-friendly analytics by Nvivio" in each language: what Nvivio is, and why the site uses
 * it, short enough for the small badge. The visitor is on the site already, so its name is not
 * in it; the link carries it for the referral.
 */
export const BADGE_TEXT: Record<Locale, string> = {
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

const pick = <T extends string>(list: readonly T[], v: unknown, fallback: T): T => (list.includes(v as T) ? (v as T) : fallback);

/** A style from the API or the database: every field known, else the default. */
export function cleanBadgeStyle(v: unknown, locales: readonly string[] = Object.keys(BADGE_TEXT)): BadgeStyle {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const size = pick(BADGE_SIZES, o.size, DEFAULT_BADGE_STYLE.size);
  return {
    size,
    theme: pick(BADGE_THEMES, o.theme, DEFAULT_BADGE_STYLE.theme),
    // A text link takes the site's own colours: it only goes in the footer.
    place: size === 'text' ? 'footer' : pick(BADGE_PLACES, o.place, DEFAULT_BADGE_STYLE.place),
    lang: pick(locales as readonly Locale[], o.lang, DEFAULT_BADGE_STYLE.lang),
    icon: typeof o.icon === 'boolean' ? o.icon : DEFAULT_BADGE_STYLE.icon
  };
}

/** A host as the badge names it: lower case, without www. */
export const badgeHost = (host: string) => host.trim().toLowerCase().replace(/^www\./, '');

/** Where the badge links: the referral link of a site. */
export const badgeLink = (host: string) => `https://nvivio.com/?via=${encodeURIComponent(badgeHost(host))}`;

/** The badge's text in a language. */
export const badgeText = (lang: Locale) => BADGE_TEXT[lang] ?? BADGE_TEXT.en;

const FONT = 'system-ui,-apple-system,sans-serif';
const THEME = { light: ['#fff', '#2b2f6b', '#d7d9ee'], dark: ['#1d1f2e', '#e8e9f5', '#3a3d55'] } as const;

/** The link's inline style (badge.js builds the same one). */
export function badgeCss(size: BadgeSize, theme: BadgeTheme, place: BadgePlace, icon = false): string {
  if (size === 'text') return 'font:inherit;color:inherit;text-decoration:underline';
  const [bg, fg, line] = THEME[theme];
  // Never wider than its place (a long language on a phone): then the text goes on two lines.
  const box = size === 'small' ? `font:500 11px/1.25 ${FONT};padding:3px 8px` : `font:500 13px/1.25 ${FONT};padding:5px 12px`;
  return (
    `${icon ? 'display:inline-flex;align-items:center;gap:.4em' : 'display:inline-block'};${box};color:${fg};background:${bg};border:1px solid ${line};border-radius:999px;text-decoration:none;max-width:100%` +
    (place === 'corner' ? ';position:fixed;right:12px;bottom:12px;z-index:2147483000;box-shadow:0 1px 3px rgba(0,0,0,.12);max-width:calc(100vw - 24px)' : '')
  );
}

/** The ring from Nvivio's logo, as tall as the text: brand blue, lighter on the dark badge. */
export const badgeRing = (theme: BadgeTheme) => (theme === 'dark' ? '#7b93ff' : '#3257fc');

/** The ring before the text (badge.js draws the same); in a text link it sits on the line. */
export function badgeIcon(size: BadgeSize, theme: BadgeTheme): string {
  const line = size === 'text' ? ' style="vertical-align:-.125em;margin-right:.3em"' : '';
  return `<svg width="1em" height="1em" viewBox="0 0 16 16" aria-hidden="true"${line}><circle cx="8" cy="8" r="5.5" fill="none" stroke="${badgeRing(size === 'text' ? 'light' : theme)}" stroke-width="3"/></svg>`;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * The code to copy for a site: the script line (with the element it goes in, for the footer),
 * and the HTML link with the line that checks it. Both name the site's code (data-site), so the
 * badge counts even when the Nvivio script comes later, through a tag manager for instance;
 * without it badge.js takes the code from the Nvivio script on the page. For the footer both
 * say data-place="footer": badge.js then waits for the footer, which an app may build in the
 * browser after the script ran (code without it, from before, is placed at once as before).
 */
export function badgeCode(style: BadgeStyle, host: string, site = '', ingest = 'https://nviv.io'): { script: string; html: string } {
  const footer = style.place === 'footer' || style.size === 'text';
  const own = (site ? ` data-site="${esc(site)}"` : '') + (footer ? ' data-place="footer"' : '');
  const attrs =
    own +
    (style.size === DEFAULT_BADGE_STYLE.size ? '' : ` data-size="${style.size}"`) +
    (style.theme === 'light' || style.size === 'text' ? '' : ` data-theme="${style.theme}"`) +
    (style.icon ? '' : ' data-icon="off"');
  const line = (a: string) => `<script defer src="${ingest}/badge.js"${a}></script>`;
  const here = footer ? '<div id="nvivio-badge"></div>\n' : '';
  const css = badgeCss(style.size, style.theme, style.place, style.icon);
  // rel="nofollow": a site places the badge for something in return (more units, a discount,
  // Community), so the link must not pass ranking to nvivio.com (Google's link spam policy).
  const link = `<a href="${esc(badgeLink(host))}" rel="nofollow" data-nvivio-badge style="${css}">${style.icon ? badgeIcon(style.size, style.theme) : ''}${esc(badgeText(style.lang))}</a>`;
  return { script: `${here}${line(attrs)}`, html: `${link}\n${line(own)}` };
}

/**
 * A prompt for an AI coding assistant (Claude Code, Cursor, Lovable, Bolt) that places the
 * badge as chosen: the code from badgeCode, where it goes per framework, and what keeps it
 * counting. In English, like the install prompt (apps/app/src/install.ts).
 */
export function badgePrompt(style: BadgeStyle, host: string, way: 'script' | 'html', site = '', origin = 'https://nvivio.com', ingest = 'https://nviv.io'): string {
  const code = badgeCode(style, host, site, ingest);
  const domain = badgeHost(host);
  const text = badgeText(style.lang);
  const corner = style.place === 'corner' && style.size !== 'text';
  const lines = way === 'html' ? code.html : code.script;
  const what =
    way === 'html'
      ? `The link shows without JavaScript; the script line after it only checks that the link is visible on the page.`
      : corner
        ? `The script draws the badge in the bottom right corner, in the language of the page.`
        : `The script draws the badge inside the div, in the language of the page.`;
  const where = corner
    ? `Insert exactly ${way === 'html' ? 'these lines' : 'this line'} once, just before </body> in the shared layout, so it is on every page.`
    : `Insert exactly these lines once, in the site's footer (the shared footer component, partial or layout), so the badge is on every page.`;
  const placed = corner ? '' : ' data-place="footer"';
  return `Add the Nvivio badge to this project: a small link "${text}" that links to Nvivio with ${domain} as the referral. On a paid Nvivio plan it lowers the price; on Free it allows more pageviews. It sets no cookies and sends nothing about visitors.

${where}

${lines}

${what}${
    corner
      ? ''
      : ` It waits for the footer, so it also works when the app builds the footer in the browser.`
  }

Where to put it, by framework:
- Plain HTML: in every page${corner ? '' : "'s footer"} (or the shared ${corner ? 'layout' : 'footer partial'}).
- Next.js: in ${corner ? 'app/layout.tsx' : 'the shared footer component (or app/layout.tsx)'}; write the script as <Script src="${ingest}/badge.js" strategy="afterInteractive"${site ? ` data-site="${site}"` : ''}${placed}${way === 'script' && style.size !== DEFAULT_BADGE_STYLE.size ? ` data-size="${style.size}"` : ''}${way === 'script' && style.theme === 'dark' && style.size !== 'text' ? ' data-theme="dark"' : ''}${way === 'script' && !style.icon ? ' data-icon="off"' : ''} /> from next/script${way === 'html' ? ', the link as JSX (style as an object)' : corner ? '' : ', and the div as JSX'}.
- Astro: in the shared ${corner ? 'layout' : 'footer or layout'}; add the script tag with is:inline.
- SvelteKit, Nuxt, Vue, React (Vite): ${corner ? 'the script tag' : 'the markup in the footer component; the script tag once'} in src/app.html, index.html or nuxt.config app.head.script, never inside a component (a script tag in JSX or a template does not run).
- WordPress: a Custom HTML block in the footer (widgets or the site editor), or the theme's footer.php.
- Google Tag Manager: ${way === 'html' || !corner ? 'put the markup in the footer itself; the script line can go in a Custom HTML tag on All Pages.' : 'a Custom HTML tag with the line, trigger All Pages.'}

Rules:
- Keep it visible: not hidden, not transparent, not covered, at least 40 by 10 pixels. A badge Nvivio cannot see does not count.
- It only counts on ${domain} and its subdomains.
- ${way === 'html' ? `Keep the link as it is: ${badgeLink(host)} carries the referral.` : `Keep the script line as it is: it builds the link to ${badgeLink(host)}, which carries the referral.`} The Nvivio analytics script stays as it is too; this comes on top.
- Content-Security-Policy: allow ${ingest} in script-src and connect-src.

Once the change is live, visit a page with the badge, then open ${origin}/app/badge in Nvivio: it says where the badge was seen.`;
}

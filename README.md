# The Nvivio tracking script

This is the script that [Nvivio](https://nvivio.com) puts on a website: cookieless, privacy-first
web analytics, made and hosted in the EU. It is open source (Apache 2.0) so that anyone can read
what it does in a visitor's browser, and check that the script we serve is built from this source.

Under 1 kB gzipped, no dependencies, one file.

## What is here

| Path | What |
| --- | --- |
| `packages/script/src/s.js` | The tracking script. One source, several builds. |
| `packages/script/src/h.js` | Health: Web Vitals, error pages and JavaScript errors. Loaded only on a site that switched Health on. |
| `packages/script/src/optout.js` | The objection checkbox for a site's privacy page, in 24 languages. |
| `packages/script/src/badge.js` | The optional "Privacy-friendly analytics by Nvivio" badge. |
| `packages/script/build.mjs` | The build: minifies, and fails when a build is over its size budget. |
| `packages/script/test/` | The tests, run against the built files in a browser stand-in (happy-dom). |
| `packages/shared/src/` | Two small files the build and the tests read: the site code placeholder and the badge texts. |
| `integrations/gtm/` | The Google Tag Manager template, tested here against the real builds. |

## What the script sends

One small JSON request per event, to the address next to the script (`nviv.io/e`, or your own
domain when you proxy it). The keys are single letters to keep it small:

| Key | What | When |
| --- | --- | --- |
| `s` | The site code, such as `NV-6T78AE9` | Always |
| `n` | The event: `pv` pageview, `en` engagement, `ln` a click on a link, or the name of your own event | Always |
| `u` | The address of the page | Always |
| `i` | A random id for this pageview, made new on every page | Always |
| `r` | The referrer | Pageview |
| `t` | The page title | Pageview |
| `w` | The screen width | Pageview |
| `b` | Whether the browser says software drives it (`navigator.webdriver`) | Pageview |
| `d` | Seconds on the page | Engagement |
| `x` | How far down the visitor scrolled, in percent | Engagement |
| `a` | Whether the visitor scrolled or moved a pointer (1 or 0) | Engagement |
| `p` | Properties: of your own event, or the address and text of an outbound link or download | Events |
| `c` | The id from the first-party cookie | Cookie mode only, after consent |

## What it does not do

- **No cookies and no storage in privacy mode.** The script does not touch `localStorage`,
  `sessionStorage` or IndexedDB in any mode. Only the cookie build (`COOKIE`) can set one
  first-party cookie, `_nvivio_sid`, and only after the site asked for it: `nvivio.consent()`,
  or `data-consent="none"`.
- **No fingerprinting.** It reads no fonts, canvas, plugins, battery or device memory. The screen
  width is the only thing it reads about the device.
- **No other parties.** It loads nothing and sends to one address only.
- **Nothing after an objection.** Once the cookie holds `0` (set by `optout.js`), nothing leaves.
  With Global Privacy Control, the server answers the per-site script with an empty file.

What the server does with a request (it never stores the IP address) is described in the
[privacy documentation](https://nvivio.com/docs/privacy).

## The builds

`s.js` reads `data-site` and does everything. A site's own script, `nviv.io/js/<site code>.js`,
is one of eight builds that carry only what that site uses: `COOKIE` (cookie mode), `LINKS`
(outbound links and downloads) and `HASH` (hash routes as pages). The server puts the site's
code in place of the placeholder `NV-0000000`, and nothing else.

```bash
cd packages/script
npm install
npm run build   # writes dist/ and prints the size of every build
npm test        # builds, then runs the tests
```

Node 22.18 or newer.

## Check that we serve this source

The build is deterministic. Build it, and compare with what `nviv.io` serves:

```bash
shasum -a 256 packages/script/dist/s.js
curl -s https://nviv.io/s.js | shasum -a 256
```

The two lines are the same when this repository is at the version that is live. For a site's
own script, replace the placeholder first:

```bash
sed 's/NV-0000000/NV-6T78AE9/' packages/script/dist/v/010.js | shasum -a 256
curl -s https://nviv.io/js/NV-6T78AE9.js | shasum -a 256
```

`010` is cookie mode off, links on, hash routes off; use the three settings of your own site.
A site with Health on gets one extra line behind it, `HEALTH_LOADER` in
`packages/shared/src/site-id.ts`. `nviv.io/s.js` is cached for a day, so right after a release
it can still be the version before.

## Changes and questions

Nvivio develops the script in its own repository and publishes every release here, as one commit
with a version tag. Issues are welcome; a pull request is read and, when we take it over, lands
here with the next release. Found a vulnerability? Please write to security@nvivio.com instead of
opening an issue: https://nvivio.com/security.

## Licence

Apache License 2.0, see `LICENSE`. "Nvivio" and the Nvivio logo are trademarks of Monto Bleu BV;
the licence does not cover them.

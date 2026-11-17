# Nvivio for Google Tag Manager

A custom tag template for Google Tag Manager, in the format of the Community Template Gallery: `template.tpl`, `metadata.yaml` and `LICENSE` (Apache 2.0, as the gallery requires).

- **Load Nvivio** injects the site's own script, `https://nviv.io/js/<site code>.js`, on the trigger All Pages.
- **Custom event** calls `nvivio.track()` with a name and up to 20 properties.
- **Cookie** (cookie mode only): when the script sets its cookie. Only when the page calls `nvivio.consent()` (the default), when Consent Mode grants `analytics_storage`, or right away (like `data-consent="none"`).

Calls that come before the script runs wait in `window.nvivio` (`q` for events, `c` for consent), the queue for early calls that `packages/script/src/s.js` reads. Permissions: inject scripts from `https://nviv.io/js/*` only, read and write `window.nvivio` and its `track`, `q`, `consent` and `c`, read the consent state `analytics_storage`, log in preview only.

User documentation: https://nvivio.com/docs/google-tag-manager (`apps/app/web/src/site/docs/google-tag-manager.md`). The website serves this file at `/downloads/nvivio-gtm-template.tpl` (`apps/app/web/src/pages/downloads`).

## Changing the template

`template.tpl` is the source. Edit it here, or in Tag Manager's template editor and export it back over this file. Then run:

```bash
pnpm --filter @nvivio/script test
```

`packages/script/test/gtm.test.mjs` runs the template's code against the real script builds, with the permissions above enforced as Tag Manager does, and runs the template's own tests (`___TESTS___`) with a small stand-in for the editor's test runner. Run those tests in Tag Manager's template editor as well before a release: the stand-in is not Tag Manager's sandbox.

## The Community Template Gallery

The gallery takes a public GitHub repository with `template.tpl`, `metadata.yaml` and `LICENSE` at its root, one template per repository. To list this template, copy this folder into such a repository, put that repository's commit in `metadata.yaml` under `versions`, and submit it to the gallery. Every new version adds a commit sha and change notes at the top of `versions`.

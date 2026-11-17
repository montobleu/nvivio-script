// Minifies s.js into every build and fails when one exceeds the 1 kB budget. dist/s.js (plus a content-hashed copy) is the script for any site, reading
// data-site. dist/v/<cookie><links><hash>.js are the builds per site setting: the ingest
// Worker serves them as /js/<site-code>.js with the placeholder replaced by the site's code.
import { minify } from 'terser';
import { readFile, writeFile, mkdir, copyFile, rm } from 'node:fs/promises';
import { gzipSync, brotliCompressSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { SITE_CODE_PLACEHOLDER, HEALTH_LOADER } from '../shared/src/site-id.ts';

const BUDGET = 1024;
// zlib on Linux (CI) packs the same code a few bytes worse than on macOS, so every build
// keeps this much room: a build that only fits here would still fail in CI.
const HEADROOM = 6;
const src = await readFile(new URL('./src/s.js', import.meta.url), 'utf8');

async function build(defs) {
  const { code } = await minify(src, {
    compress: { passes: 3, unsafe: true, global_defs: defs },
    mangle: true,
    format: { comments: false }
  });
  return { code, gz: gzipSync(code, { level: 9 }).length, br: brotliCompressSync(code).length };
}

// Start clean so an old hashed copy is never deployed next to the new one.
const dist = new URL('./dist/', import.meta.url);
await rm(dist, { recursive: true, force: true });
await mkdir(new URL('./v/', dist), { recursive: true });

const all = await build({ SITE: false, COOKIE: true, LINKS: true, HASH: false });
const hash = createHash('sha256').update(all.code).digest('hex').slice(0, 8);
await writeFile(new URL('./s.js', dist), all.code);
await writeFile(new URL(`./s.${hash}.js`, dist), all.code);
await copyFile(new URL('./_headers', import.meta.url), new URL('./_headers', dist));

const sizes = { 's.js': all };
for (const cookie of [0, 1])
  for (const links of [0, 1])
    for (const hashRoutes of [0, 1]) {
      const name = `${cookie}${links}${hashRoutes}`;
      const b = await build({ SITE: SITE_CODE_PLACEHOLDER, COOKIE: !!cookie, LINKS: !!links, HASH: !!hashRoutes });
      if (!b.code.includes(SITE_CODE_PLACEHOLDER)) throw new Error(`build ${name} lost the site code placeholder`);
      await writeFile(new URL(`./v/${name}.js`, dist), b.code);
      sizes[`v/${name}.js`] = b;
    }

// The objection box for a site's privacy page (src/optout.js): loaded on that one page
// only, so it carries its 24 languages and falls outside the budget.
const optout = await minify(await readFile(new URL('./src/optout.js', import.meta.url), 'utf8'), { compress: { passes: 2 }, mangle: true, format: { comments: false } });
await writeFile(new URL('./optout.js', dist), optout.code);
console.log(`optout.js  ${optout.code.length} B raw, ${gzipSync(optout.code, { level: 9 }).length} B gzip (no budget)`);

// The Nvivio badge (src/badge.js): only on sites that chose it, outside the budget.
const badge = await minify(await readFile(new URL('./src/badge.js', import.meta.url), 'utf8'), { compress: { passes: 2 }, mangle: true, format: { comments: false } });
await writeFile(new URL('./badge.js', dist), badge.code);
console.log(`badge.js   ${badge.code.length} B raw, ${gzipSync(badge.code, { level: 9 }).length} B gzip (no budget)`);

// Health (src/h.js): the optional module for Web Vitals, 404s and JavaScript errors, loaded
// only on a site that switched Health on, so outside the script's budget. It has a budget of
// its own, so it never grows unseen. HEALTH_LOADER is the one line the ingest adds to such a
// site's script (apps/ingest/src/script.ts); its weight is measured on the heaviest build.
const HEALTH_BUDGET = 1024;
const health = await minify(await readFile(new URL('./src/h.js', import.meta.url), 'utf8'), {
  compress: { passes: 3, unsafe: true, global_defs: { SITE: SITE_CODE_PLACEHOLDER } },
  mangle: true,
  format: { comments: false }
});
if (!health.code.includes(SITE_CODE_PLACEHOLDER)) throw new Error('h.js lost the site code placeholder');
await writeFile(new URL('./v/h.js', dist), health.code);
const healthGz = gzipSync(health.code, { level: 9 }).length;
console.log(`v/h.js     ${health.code.length} B raw, ${healthGz} B gzip, ${brotliCompressSync(health.code).length} B brotli (own budget: ${HEALTH_BUDGET} B)`);
const withLoader = gzipSync(sizes['v/110.js'].code + HEALTH_LOADER, { level: 9 }).length;
console.log(`health loader: ${HEALTH_LOADER.length} B raw, +${withLoader - sizes['v/110.js'].gz} B gzip on v/110.js (${withLoader} B)`);
if (healthGz > HEALTH_BUDGET) {
  console.error(`v/h.js is ${healthGz - HEALTH_BUDGET} B over its ${HEALTH_BUDGET} B gzip budget`);
  process.exit(1);
}

await writeFile(
  new URL('./manifest.json', dist),
  JSON.stringify({ file: `s.${hash}.js`, hash, bytes: all.code.length, gzip: all.gz, brotli: all.br }, null, 2)
);

let over = false;
for (const [name, b] of Object.entries(sizes)) {
  console.log(`${name.padEnd(10)} ${b.code.length} B raw, ${b.gz} B gzip, ${b.br} B brotli`);
  if (b.gz > BUDGET - HEADROOM) {
    console.error(`${name} is ${b.gz - (BUDGET - HEADROOM)} B over the ${BUDGET} B gzip budget minus ${HEADROOM} B headroom`);
    over = true;
  }
}
if (over) process.exit(1);

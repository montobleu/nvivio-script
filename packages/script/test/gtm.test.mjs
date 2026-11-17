// The Google Tag Manager template (integrations/gtm/template.tpl) against the real script.
// Its code runs here with the sandbox APIs it uses, on a DOM, and only with the permissions
// the template declares, as Tag Manager would enforce them; the builds come from dist/v as
// nviv.io serves them. The template leans on what s.js reads from window.nvivio before it
// runs (q and c, the queue for early calls), so a change there must keep these passing.
// The template's own tests (___TESTS___) run at the end, with a small stand-in for the test
// runner of Tag Manager's template editor.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { Window } from 'happy-dom';
import { SITE_CODE_PLACEHOLDER } from '../../shared/src/site-id.ts';

const tpl = readFileSync(new URL('../../../integrations/gtm/template.tpl', import.meta.url), 'utf8');
const sections = Object.fromEntries(
  tpl.split(/^___([A-Z_]+)___$/m).slice(1).reduce((out, part, i, all) => (i % 2 ? out : [...out, [part, all[i + 1].trim()]]), [])
);
const CODE = sections.SANDBOXED_JS_FOR_WEB_TEMPLATE;
const SITE_CODE = 'NV-9Y5FVJQ';
const build = (name) => readFileSync(new URL(`../dist/v/${name}.js`, import.meta.url), 'utf8');
// The queue for early calls from the install page (apps/app/src/install.ts, QUEUE_JS).
const QUEUE_JS = 'window.nvivio=window.nvivio||{q:[],track:function(n,p){this.q.push([n,p])},consent:function(){this.c=1}}';

// What the template may touch, read from ___WEB_PERMISSIONS___.
function declared() {
  const perms = Object.fromEntries(JSON.parse(sections.WEB_PERMISSIONS).map((p) => [p.instance.key.publicId, p.instance.param]));
  const list = (param, key) => param.find((p) => p.key === key).value.listItem;
  const row = (item) => Object.fromEntries(item.mapKey.map((k, i) => [k.string, item.mapValue[i].string ?? item.mapValue[i].boolean]));
  return {
    publicIds: Object.keys(perms).sort(),
    scripts: list(perms.inject_script, 'urls').map((u) => u.string),
    globals: Object.fromEntries(list(perms.access_globals, 'keys').map(row).map((r) => [r.key, r])),
    consent: list(perms.access_consent, 'consentTypes').map(row),
    logging: perms.logging.find((p) => p.key === 'environments').value.string
  };
}
const PERMS = declared();

const getType = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v);

// A page with Tag Manager on it: the sandbox APIs the template uses, working on a happy-dom
// window, refusing what the template did not declare. Scripts it injects wait until
// load() runs them, as a network would.
function page({ site = '010', url = 'https://www.site.be/prijzen', before } = {}) {
  const window = new Window({ url });
  const { document } = window;
  const sent = [];
  const logs = [];
  const pending = [];
  const tokens = new Map();
  const listeners = [];
  const consentState = {};
  let injected = 0;
  // The script sends with a keepalive fetch (s.js); a beacon would be blocked by EasyPrivacy.
  window.fetch = (endpoint, init) => {
    sent.push({ endpoint, ...JSON.parse(init.body) });
    return Promise.resolve({ ok: true });
  };

  const allow = (ok, what) => assert.ok(ok, `the template has no permission to ${what}`);
  const may = (key, mode) => PERMS.globals[key]?.[mode] === true;
  const walk = (path) => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), window);
  // Like Tag Manager: a path whose parent does not exist throws.
  const parentOf = (path) => {
    const keys = path.split('.');
    const last = keys.pop();
    const parent = keys.length ? walk(keys.join('.')) : window;
    if (parent === null || (typeof parent !== 'object' && typeof parent !== 'function')) throw new Error(`window.${keys.join('.')} does not exist`);
    return [parent, last];
  };

  // Runs a script as the browser would, with document.currentScript pointing at its tag.
  function run(src, source) {
    const script = document.createElement('script');
    script.src = src;
    Object.defineProperty(document, 'currentScript', { value: script, configurable: true });
    window.eval(source);
    Object.defineProperty(document, 'currentScript', { value: null, configurable: true });
  }

  const api = {
    copyFromWindow(key) {
      allow(may(key, 'read'), `read window.${key}`);
      return walk(key);
    },
    setInWindow(key, value, overrideExisting) {
      allow(may(key, 'write'), `write window.${key}`);
      const [parent, k] = parentOf(key);
      if (parent[k] !== undefined && !overrideExisting) return false;
      parent[k] = value;
      return true;
    },
    createArgumentsQueue(fnKey, arrayKey) {
      for (const key of [fnKey, arrayKey]) allow(may(key, 'read') && may(key, 'write'), `read and write window.${key}`);
      const [ap, ak] = parentOf(arrayKey);
      if (ap[ak] === undefined) ap[ak] = [];
      const queue = ap[ak];
      const [fp, fk] = parentOf(fnKey);
      if (fp[fk] === undefined)
        fp[fk] = function () {
          queue.push(arguments);
        };
      return fp[fk];
    },
    // A path that leads nowhere gives undefined, as in Tag Manager.
    callInWindow(path, ...args) {
      allow(may(path, 'execute'), `call window.${path}`);
      const keys = path.split('.');
      const last = keys.pop();
      const parent = keys.length ? walk(keys.join('.')) : window;
      return typeof parent?.[last] === 'function' ? parent[last].apply(parent, args) : undefined;
    },
    injectScript(src, onSuccess, onFailure, cacheToken) {
      allow(PERMS.scripts.some((p) => (p.endsWith('*') ? src.startsWith(p.slice(0, -1)) : src === p)), `inject ${src}`);
      const known = cacheToken && tokens.get(cacheToken);
      if (known?.done) return known.ok ? onSuccess() : onFailure();
      if (known) return known.waiting.push([onSuccess, onFailure]);
      const entry = { waiting: [[onSuccess, onFailure]] };
      if (cacheToken) tokens.set(cacheToken, entry);
      injected++;
      pending.push(() => {
        const code = /^https:\/\/nviv\.io\/js\/(NV-[0-9A-Z]{7})\.js$/.exec(src)?.[1];
        entry.done = true;
        entry.ok = code === SITE_CODE;
        if (entry.ok) run(src, build(site).replaceAll(SITE_CODE_PLACEHOLDER, code));
        for (const [ok, fail] of entry.waiting) entry.ok ? ok() : fail();
      });
    },
    isConsentGranted(type) {
      allow(PERMS.consent.some((c) => c.consentType === type && c.read), `read consent ${type}`);
      return consentState[type] !== false;
    },
    addConsentListener(type, fn) {
      allow(PERMS.consent.some((c) => c.consentType === type && c.read), `read consent ${type}`);
      listeners.push([type, fn]);
    },
    encodeUriComponent: encodeURIComponent,
    getType,
    makeString: String,
    logToConsole: (...args) => logs.push(args.join(' '))
  };

  const result = { success: 0, failure: 0 };
  function fire(data) {
    const require = (name) => {
      assert.ok(name in api, `the template needs ${name}, which this test does not provide`);
      return api[name];
    };
    new Function('require', 'data', CODE)(require, { ...data, gtmOnSuccess: () => result.success++, gtmOnFailure: () => result.failure++ });
  }

  before?.(window, document, consentState);
  return {
    window,
    document,
    sent,
    logs,
    result,
    injected: () => injected,
    /** The All Pages tag: Load Nvivio. */
    loadTag: (extra = {}) => fire({ type: 'pageview', siteCode: SITE_CODE, cookie: 'page', ...extra }),
    eventTag: (eventName, properties) => fire({ type: 'event', eventName, properties }),
    /** The scripts arrive and run. */
    load: () => pending.splice(0).forEach((go) => go()),
    /** The cookie banner updates Consent Mode. */
    consent(type, granted) {
      consentState[type] = granted;
      for (const [t, fn] of listeners) if (t === type) fn(type, granted);
    },
    /** A script tag pasted by hand, which runs first. */
    byHand: () => run(`https://nviv.io/js/${SITE_CODE}.js`, build(site).replaceAll(SITE_CODE_PLACEHOLDER, SITE_CODE))
  };
}

test('loads the site\'s own build from nviv.io and counts the pageview', () => {
  const p = page();
  p.loadTag();
  assert.equal(p.sent.length, 0, 'nothing before the script arrives');
  p.load();
  assert.equal(p.sent.length, 1);
  assert.equal(p.sent[0].endpoint, 'https://nviv.io/e');
  assert.equal(p.sent[0].s, SITE_CODE);
  assert.equal(p.sent[0].n, 'pv');
  assert.equal(p.sent[0].u, 'https://www.site.be/prijzen');
  assert.equal(p.result.success, 1);
  assert.equal(typeof p.window.nvivio.track, 'function');
  assert.equal(p.window.nvivio.q, undefined, 'the script replaced the queue with its own API');
});

test('the tag fails in preview for a code nviv.io does not know', () => {
  const p = page();
  p.loadTag({ siteCode: 'NV-6T78AE9' });
  p.load();
  assert.equal(p.result.failure, 1);
  assert.equal(p.sent.length, 0);
  assert.match(p.logs[0], /did not load/);
});

test('an event before the script waits, and leaves right after the first pageview', () => {
  const p = page();
  p.eventTag('signup', [{ name: 'plan', value: 'pro' }, { name: 'seats', value: 3 }]);
  p.loadTag();
  p.load();
  assert.deepEqual(p.sent.map((e) => e.n), ['pv', 'signup']);
  assert.deepEqual(p.sent[1].p, { plan: 'pro', seats: 3 });
  assert.equal(p.sent[1].i, p.sent[0].i, 'the event belongs to that pageview');
});

test('an event once the script runs goes out at once', () => {
  const p = page();
  p.loadTag();
  p.load();
  p.eventTag('Download brochure');
  assert.deepEqual(p.sent.map((e) => e.n), ['pv', 'Download brochure']);
  assert.equal(p.sent[1].p, undefined);
});

test('cookie mode, cookie right away: the first pageview already carries the cookie', () => {
  const p = page({ site: '110' });
  p.loadTag({ cookie: 'none' });
  p.load();
  assert.match(p.document.cookie, /_nvivio_sid=[a-z0-9]+/);
  assert.match(p.sent[0].c, /^[a-z0-9]+$/);
});

test('cookie mode, Consent Mode granted at load: the first pageview carries the cookie', () => {
  const p = page({ site: '110', before: (w, d, consent) => (consent.analytics_storage = true) });
  p.loadTag({ cookie: 'analytics_storage' });
  p.load();
  assert.match(p.sent[0].c, /^[a-z0-9]+$/);
});

test('cookie mode, Consent Mode denied: counted without the cookie until analytics_storage is granted', () => {
  const p = page({ site: '110', before: (w, d, consent) => (consent.analytics_storage = false) });
  p.loadTag({ cookie: 'analytics_storage' });
  p.load();
  assert.equal(p.sent[0].n, 'pv', 'the visit is still counted');
  assert.equal(p.sent[0].c, undefined);
  assert.equal(p.document.cookie, '');
  p.consent('analytics_storage', true);
  assert.match(p.document.cookie, /_nvivio_sid=[a-z0-9]+/);
  p.eventTag('signup');
  assert.match(p.sent.at(-1).c, /^[a-z0-9]+$/);
});

test('cookie mode, cookie left to the page: no cookie until the page calls nvivio.consent()', () => {
  const p = page({ site: '110' });
  p.loadTag();
  p.load();
  p.consent('analytics_storage', true);
  assert.equal(p.document.cookie, '');
  p.window.nvivio.consent();
  assert.match(p.document.cookie, /_nvivio_sid=/);
});

test('without cookies, the default, no choice sets a cookie', () => {
  for (const cookie of ['none', 'analytics_storage']) {
    const p = page({ site: '010' });
    p.loadTag({ cookie });
    p.load();
    assert.equal(p.document.cookie, '');
    assert.equal(p.sent[0].c, undefined);
  }
});

test('the page\'s own queue line stays, and takes the consent and the events', () => {
  const p = page({ site: '110', before: (w) => w.eval(QUEUE_JS) });
  const queue = p.window.nvivio;
  p.loadTag({ cookie: 'none' });
  p.eventTag('signup', [{ name: 'plan', value: 'pro' }]);
  assert.equal(p.window.nvivio, queue);
  assert.equal(queue.c, 1);
  p.load();
  assert.deepEqual(p.sent.map((e) => e.n), ['pv', 'signup']);
  assert.match(p.sent[0].c, /^[a-z0-9]+$/);
});

test('the page may call nvivio.track() and consent() on the template\'s queue before the script runs', () => {
  const p = page({ site: '110' });
  p.loadTag();
  p.window.eval('window.nvivio.consent(); window.nvivio.track("chat opened", { page: "home" })');
  p.load();
  assert.deepEqual(p.sent.map((e) => e.n), ['pv', 'chat opened']);
  assert.match(p.sent[0].c, /^[a-z0-9]+$/);
  assert.deepEqual(p.sent[1].p, { page: 'home' });
});

test('the tag fired twice (All Pages and History Change) loads the script once and counts once', () => {
  const p = page();
  p.loadTag();
  p.loadTag();
  p.load();
  p.loadTag();
  assert.equal(p.injected(), 1);
  assert.equal(p.sent.length, 1);
  assert.equal(p.result.success, 3);
});

test('next to a script line pasted by hand, every pageview counts once', () => {
  const p = page();
  p.byHand();
  p.loadTag();
  p.load();
  p.window.history.pushState({}, '', '/contact');
  assert.deepEqual(p.sent.map((e) => e.n), ['pv', 'en', 'pv']);
});

test('the template asks only for nviv.io/js/*, window.nvivio, analytics_storage and logs in preview', () => {
  assert.deepEqual(PERMS.publicIds, ['access_consent', 'access_globals', 'inject_script', 'logging']);
  assert.deepEqual(PERMS.scripts, ['https://nviv.io/js/*']);
  assert.deepEqual(Object.keys(PERMS.globals).sort(), ['nvivio', 'nvivio.c', 'nvivio.consent', 'nvivio.q', 'nvivio.track']);
  assert.deepEqual(PERMS.consent, [{ consentType: 'analytics_storage', read: true, write: false }]);
  assert.equal(PERMS.logging, 'debug');
  const apis = [...CODE.matchAll(/require\('(\w+)'\)/g)].map((m) => m[1]).sort();
  assert.deepEqual(apis, ['addConsentListener', 'callInWindow', 'copyFromWindow', 'createArgumentsQueue', 'encodeUriComponent', 'getType', 'injectScript', 'isConsentGranted', 'logToConsole', 'makeString', 'setInWindow']);
});

// ___TESTS___: scenarios with code, and setup that runs before each, as Tag Manager exports them.
function scenarios(yaml) {
  const lines = yaml.split('\n');
  const out = [];
  let setup = '';
  const block = (i, indent) => {
    const body = [];
    for (; i < lines.length && (lines[i] === '' || lines[i].startsWith(indent)); i++) body.push(lines[i].slice(indent.length));
    return [body.join('\n').trim(), i];
  };
  for (let i = 0; i < lines.length; ) {
    const line = lines[i];
    if (line.startsWith('- name: ')) {
      out.push({ name: line.slice(8).trim() });
      i++;
    } else if (line === '  code: |-') [out.at(-1).code, i] = block(i + 1, '    ');
    else if (line === 'setup: |-') [setup, i] = block(i + 1, '  ');
    else i++;
  }
  return out.map((s) => ({ ...s, setup }));
}

// The test API of the template editor: mock, runCode, assertApi and assertThat.
function runScenario({ setup, code }) {
  const mocks = new Map();
  const calls = new Map();
  const defaults = {
    gtmOnSuccess() {},
    gtmOnFailure() {},
    encodeUriComponent: encodeURIComponent,
    getType,
    makeString: String,
    logToConsole() {},
    isConsentGranted: () => true,
    addConsentListener() {}
  };
  const apiFn = (name) => (...args) => {
    calls.set(name, [...(calls.get(name) ?? []), args]);
    const impl = mocks.get(name) ?? defaults[name];
    assert.ok(impl, `${name} runs for real in this test; mock it`);
    return impl(...args);
  };
  const mock = (name, impl) => mocks.set(name, typeof impl === 'function' ? impl : () => impl);
  const runCode = (data) =>
    new Function('require', 'data', CODE)(apiFn, { ...data, gtmOnSuccess: apiFn('gtmOnSuccess'), gtmOnFailure: apiFn('gtmOnFailure') });
  const assertApi = (name) => {
    const made = () => calls.get(name) ?? [];
    return {
      wasCalled: () => assert.ok(made().length, `${name} was not called`),
      wasNotCalled: () => assert.equal(made().length, 0, `${name} was called`),
      wasCalledWith: (...args) => assert.ok(made().some((a) => isDeepStrictEqual(a, args)), `${name} was not called with ${JSON.stringify(args)}`),
      wasNotCalledWith: (...args) => assert.ok(!made().some((a) => isDeepStrictEqual(a, args)), `${name} was called with ${JSON.stringify(args)}`)
    };
  };
  const assertThat = (actual) => ({
    isEqualTo: (expected) => assert.deepStrictEqual(actual, expected),
    isNotEqualTo: (expected) => assert.notDeepStrictEqual(actual, expected),
    isTrue: () => assert.equal(actual, true),
    isFalse: () => assert.equal(actual, false),
    isDefined: () => assert.notEqual(actual, undefined),
    isUndefined: () => assert.equal(actual, undefined)
  });
  new Function('mock', 'runCode', 'assertApi', 'assertThat', `${setup}\n${code}`)(mock, runCode, assertApi, assertThat);
}

for (const scenario of scenarios(sections.TESTS)) test(`template test: ${scenario.name}`, () => runScenario(scenario));

test('the template has its own tests', () => {
  assert.ok(scenarios(sections.TESTS).length >= 10);
});

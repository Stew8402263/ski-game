// Runs the real service worker (sw.js) against a pretend network and cache,
// to check that updates win when online and saved copies work offline.
import { describe, it, expect, beforeEach } from 'vitest';
// @ts-ignore Node's types aren't installed; vitest runs in Node so this works.
import { readFileSync, existsSync } from 'node:fs';

const code = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const SCOPE = 'https://corey.github.io/ski-game/';

/** A pretend Cache Storage. */
function fakeCaches() {
  /** @type {Map<string, Map<string, Response>>} */
  const stores = new Map();
  const open = async (/** @type {string} */ name) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const m = /** @type {Map<string, Response>} */ (stores.get(name));
    return {
      async match(/** @type {string} */ key) { const r = m.get(key); return r ? r.clone() : undefined; },
      async put(/** @type {string} */ key, /** @type {Response} */ res) { m.set(key, res); },
    };
  };
  return { stores, open, async keys() { return [...stores.keys()]; }, async delete(/** @type {string} */ n) { return stores.delete(n); } };
}

/** Loads sw.js with a pretend `self`, network and cache. */
function loadWorker() {
  /** @type {Record<string, Function>} */
  const handlers = {};
  /** @type {{ online: boolean, files: Record<string, string>, log: string[] }} */
  const net = { online: true, files: {}, log: [] };
  const caches = fakeCaches();
  const self = {
    location: new URL(SCOPE + 'sw.js'),
    registration: { scope: SCOPE },
    clients: { claim: async () => {} },
    skipWaiting() {},
    addEventListener(/** @type {string} */ type, /** @type {Function} */ fn) { handlers[type] = fn; },
  };
  const fetch = async (/** @type {string} */ url) => {
    net.log.push(url);
    if (!net.online) throw new TypeError('offline');
    const body = net.files[url.replace(SCOPE, './')];
    return body === undefined ? new Response('nope', { status: 404 }) : new Response(body, { status: 200 });
  };
  new Function('self', 'caches', 'fetch', code)(self, caches, fetch);

  /** Sends a request through the worker; resolves to its answer's text, or null if it didn't handle it. */
  async function request(/** @type {string} */ path, opts = {}) {
    /** @type {Promise<Response> | null} */
    let answer = null;
    const event = {
      request: { method: 'GET', url: new URL(path, SCOPE).href, mode: 'cors', cache: 'default', headers: new Headers(), ...opts },
      respondWith(/** @type {Promise<Response>} */ p) { answer = p; },
    };
    handlers.fetch(event);
    if (!answer) return null;
    return (/** @type {Response} */ (await answer)).text();
  }
  /** @param {string} type @param {any} [data] */
  async function lifecycle(type, data) {
    /** @type {Promise<any>[]} */
    const waits = [];
    handlers[type]({ data, waitUntil: (/** @type {Promise<any>} */ p) => waits.push(p) });
    await Promise.all(waits);
  }
  return { net, caches, request, lifecycle };
}

describe('offline service worker', () => {
  /** @type {ReturnType<typeof loadWorker>} */
  let w;
  beforeEach(() => {
    w = loadWorker();
    w.net.files = {
      './': 'page v1', './index.html': 'page v1', './src/main.js': 'main v1',
      './data/snowbird/terrain.bin': 'heights', './vendor/three/three.module.js': 'three',
    };
  });

  it('saves the page, Three.js and the Snowbird data on install', async () => {
    await w.lifecycle('install');
    w.net.online = false;
    expect(await w.request('./', { mode: 'navigate' })).toBe('page v1');
    expect(await w.request('./data/snowbird/terrain.bin')).toBe('heights');
    expect(await w.request('./vendor/three/three.module.js')).toBe('three');
  });

  it('saves the game files the page reports after its first load', async () => {
    await w.lifecycle('message', { type: 'warm', urls: [SCOPE + 'src/main.js', 'https://elsewhere.com/x.js'], refresh: true });
    w.net.online = false;
    expect(await w.request('./src/main.js')).toBe('main v1');
    expect(w.net.log).not.toContain('https://elsewhere.com/x.js');
  });

  it('a new version wins over the saved copy when online', async () => {
    await w.lifecycle('install');
    expect(await w.request('./src/main.js')).toBe('main v1');
    w.net.files['./'] = 'page v2';
    w.net.files['./src/main.js'] = 'main v2';
    expect(await w.request('./', { mode: 'navigate' })).toBe('page v2');
    expect(await w.request('./src/main.js')).toBe('main v2');
    // ...and the newest copy is what's saved for next time offline.
    w.net.online = false;
    expect(await w.request('./src/main.js')).toBe('main v2');
  });

  it('opens from the saved copy in airplane mode, even with ?probe on the address', async () => {
    await w.lifecycle('install');
    w.net.online = false;
    expect(await w.request('./index.html?probe', { mode: 'navigate' })).toBe('page v1');
  });

  it('after an offline page load, the rest of the load uses saved files (no version mix)', async () => {
    await w.lifecycle('install');
    await w.request('./src/main.js');
    w.net.online = false;
    await w.request('./', { mode: 'navigate' });
    w.net.online = true; // signal comes back halfway through the load
    w.net.files['./src/main.js'] = 'main v2';
    expect(await w.request('./src/main.js')).toBe('main v1');
  });

  it('leaves the version check, other websites and uploads to the browser', async () => {
    expect(await w.request('./src/core/version.js?t=1', { cache: 'no-store' })).toBe(null);
    expect(await w.request('https://elsewhere.com/a.js')).toBe(null);
    expect(await w.request('./x', { method: 'POST' })).toBe(null);
  });

  it('does not save error pages', async () => {
    expect(await w.request('./missing.js')).toBe('nope');
    w.net.online = false;
    await expect(w.request('./missing.js')).rejects.toThrow('offline');
  });

  it('clears out old caches when a new worker takes over', async () => {
    await w.caches.open('old-cache');
    await w.lifecycle('activate');
    expect(await w.caches.keys()).not.toContain('old-cache');
  });

  it('every file saved on install exists in the repo', () => {
    const list = /** @type {RegExpMatchArray} */ (/const PRECACHE = \[([\s\S]*?)\];/.exec(code))[1];
    const paths = [...list.matchAll(/'([^']+)'/g)].map((m) => m[1]).filter((p) => p !== './');
    expect(paths.length).toBeGreaterThan(8);
    for (const p of paths) expect(existsSync(new URL('../' + p, import.meta.url)), p).toBe(true);
  });
});

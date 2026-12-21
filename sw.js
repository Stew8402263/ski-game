// Offline support where updates always win.
// - Every request for the game's own files goes to the network first (asking
//   the server "has this changed?"), and the fresh answer is saved in a cache.
// - Only when the network fails (airplane mode, no signal) does the saved copy
//   get used, so a newly published version always beats the cache when online.
// - If the page itself had to come from the cache, the rest of that load comes
//   from the cache too, so old and new files never get mixed.
// - The cache is filled on install (page, Three.js, lil-gui, Snowbird data) and
//   by the page after it loads (every game file it used), so the game opens in
//   airplane mode after one full load.
// Paths are relative to this file, so it works at /ski-game/ on GitHub Pages.
// Keep this a plain script (no imports): it is tested in tests/offline.test.js.

const CACHE = 'ski-game-offline-v1';
/** Seconds to wait for the network before opening the saved page (weak signal on the mountain). */
const PAGE_TIMEOUT = 4;
/** After the page came from the cache, the rest of the load does too, for this many seconds. */
const OFFLINE_LOAD_WINDOW = 30;
/** Saved on install. The game's own code files are added by the page after it loads. */
const PRECACHE = [
  './', './index.html', './manifest.webmanifest', './css/menus.css',
  './icons/icon-180.png', './icons/icon-192.png', './icons/icon-512.png',
  './vendor/three/three.module.js', './vendor/three/three.core.js', './vendor/lil-gui/lil-gui.esm.js',
  './data/snowbird/terrain.json', './data/snowbird/terrain.bin', './data/snowbird/map.json',
];

/** @type {any} */
const sw = self;
let cacheFirstUntil = 0;

/** The address without ?query or #hash, so ?probe and cache-busting don't make copies. @param {string} url */
function cacheKey(url) {
  const u = new URL(url);
  u.search = '';
  u.hash = '';
  return u.href;
}

/** @param {string} path */
const scoped = (path) => new URL(path, sw.registration ? sw.registration.scope : sw.location.href).href;

/** Fetches fresh from the server (or a 304 "unchanged" check) and saves a good answer. @param {string} url */
async function fetchAndSave(url) {
  const res = await fetch(url, { cache: 'no-cache', credentials: 'same-origin' });
  if (res.ok && res.status === 200 && (res.type === 'basic' || res.type === 'default')) {
    const cache = await caches.open(CACHE);
    await cache.put(cacheKey(url), res.clone());
  }
  return res;
}

/** @param {string} url */
async function fromCache(url) {
  const cache = await caches.open(CACHE);
  return cache.match(cacheKey(url));
}

/** The page: network first with a time limit, then the saved copy. @param {string} url */
async function page(url) {
  const net = fetchAndSave(url);
  /** @type {Promise<null>} */
  const late = new Promise((resolve) => setTimeout(() => resolve(null), PAGE_TIMEOUT * 1000));
  try {
    const res = await Promise.race([net, late]);
    if (res && res.ok) { cacheFirstUntil = 0; return res; }
  } catch { /* offline */ }
  const saved = (await fromCache(url)) || (await fromCache(scoped('./index.html'))) || (await fromCache(scoped('./')));
  if (saved) {
    cacheFirstUntil = Date.now() + OFFLINE_LOAD_WINDOW * 1000;
    net.catch(() => {}); // a late answer still refreshes the cache for next time
    return saved;
  }
  return net; // nothing saved yet: wait for the network after all
}

/** Any other file: network first, then the saved copy (or saved first during an offline load). @param {string} url */
async function file(url) {
  if (Date.now() < cacheFirstUntil) {
    const saved = await fromCache(url);
    if (saved) return saved;
  }
  try {
    return await fetchAndSave(url);
  } catch (err) {
    const saved = await fromCache(url);
    if (saved) return saved;
    throw err;
  }
}

/** Saves each file the page used. If `refresh`, re-fetches ones already saved too. @param {string[]} urls @param {boolean} refresh */
async function warm(urls, refresh) {
  const cache = await caches.open(CACHE);
  for (const url of urls) {
    try {
      if (new URL(url).origin !== sw.location.origin) continue;
      if (!refresh && (await cache.match(cacheKey(url)))) continue;
      await fetchAndSave(url);
    } catch { /* try again next load */ }
  }
}

sw.addEventListener('install', (/** @type {any} */ event) => {
  sw.skipWaiting();
  event.waitUntil(warm(PRECACHE.map(scoped), true));
});

sw.addEventListener('activate', (/** @type {any} */ event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) if (name !== CACHE) await caches.delete(name);
    await sw.clients.claim();
  })());
});

sw.addEventListener('message', (/** @type {any} */ event) => {
  const d = event.data;
  if (d && d.type === 'warm' && Array.isArray(d.urls)) event.waitUntil(warm(d.urls, !!d.refresh));
});

sw.addEventListener('fetch', (/** @type {any} */ event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  if (req.cache === 'no-store' || req.headers.has('range')) return; // the version check, media ranges
  const url = new URL(req.url);
  if (url.origin !== sw.location.origin) return;
  event.respondWith(req.mode === 'navigate' ? page(req.url) : file(req.url));
});

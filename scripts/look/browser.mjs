// Shared helpers for the look screenshots (checks only; the game never needs
// this): a tiny web server for the repo, the preinstalled Chrome (CHROME_PATH)
// drawing WebGL in software, and a fake clock so every shot is repeatable.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

/** The three iPhone Duo layouts, in points (see tests/layout.test.js). */
export const LAYOUTS = /** @type {const} */ ({
  'outer-upright': [382, 678],
  'inner-upright': [669, 869],
  'inner-sideways': [867, 669],
});

const TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webmanifest': 'application/manifest+json', '.bin': 'application/octet-stream', '.svg': 'image/svg+xml',
};

/** Serves the repo on a free local port. @returns {Promise<{ url: string, close: () => void }>} */
export function serveRepo() {
  const server = http.createServer((req, res) => {
    const clean = decodeURIComponent(new URL(req.url || '/', 'http://x').pathname);
    const file = path.join(ROOT, clean === '/' ? 'index.html' : clean);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404);
      res.end('not found');
      return;
    }
    res.writeHead(200, { 'Content-Type': TYPES[/** @type {keyof typeof TYPES} */ (path.extname(file))] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = /** @type {import('node:net').AddressInfo} */ (server.address());
      resolve({ url: `http://127.0.0.1:${addr.port}/`, close: () => server.close() });
    });
  });
}

/** Chrome with software WebGL (this computer has no graphics chip). */
export function launch() {
  return puppeteer.launch({
    executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
    headless: true,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist',
      '--no-sandbox', '--hide-scrollbars', '--force-color-profile=srgb'],
  });
}

/**
 * Runs in the page before anything else: a fake clock (the game only moves
 * when __advance is called) and a seeded Math.random, so shots repeat exactly.
 */
function fakeClock() {
  let vt = 0;
  /** @type {{ id: number, cb: FrameRequestCallback }[]} */
  let q = [];
  let id = 1;
  performance.now = () => vt;
  window.requestAnimationFrame = (cb) => { q.push({ id, cb }); return id++; };
  window.cancelAnimationFrame = (i) => { q = q.filter((e) => e.id !== i); };
  /** @type {any} */ (window).__advance = (/** @type {number} */ ms, /** @type {number} */ frameMs) => {
    const end = vt + ms;
    while (vt + frameMs <= end + 1e-9) {
      vt += frameMs;
      const run = q;
      q = [];
      for (const e of run) e.cb(vt);
    }
    vt = end;
  };
  let s = 12345;
  Math.random = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

/**
 * Opens a page at a phone layout with the fake clock.
 * @param {import('puppeteer-core').Browser} browser
 * @param {string} url
 * @param {{ width: number, height: number, dsf?: number, tuning?: Record<string, number> | null, hideVersion?: boolean, graphics?: Record<string, unknown> }} o
 */
export async function openPage(browser, url, o) {
  const page = await browser.newPage();
  /** @type {string[]} */
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(/** @type {any} */ (e)?.message || e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.setViewport({ width: o.width, height: o.height, deviceScaleFactor: o.dsf || 1 });
  await page.evaluateOnNewDocument(fakeClock);
  await page.evaluateOnNewDocument((t) => {
    try {
      if (t) localStorage.setItem('ski-game-tuning', t); else localStorage.removeItem('ski-game-tuning');
    } catch { /* ignore */ }
  }, o.tuning ? JSON.stringify(o.tuning) : '');
  if (o.graphics && Object.keys(o.graphics).length) {
    await page.evaluateOnNewDocument((g) => { try { localStorage.setItem('ski-game.graphics.v1', g); } catch { /* ignore */ } }, JSON.stringify(o.graphics));
  }
  await page.goto(url, { waitUntil: 'load' });
  if (o.hideVersion) await page.addStyleTag({ content: '#version-tag, .menu-version { visibility: hidden !important; }' });
  return { page, errors };
}

/**
 * Waits until a value in the page is truthy (real time; the fake clock doesn't move).
 * @param {import('puppeteer-core').Page} page @param {string} expr @param {number} [ms]
 */
export async function waitFor(page, expr, ms = 60000) {
  await page.waitForFunction(expr, { timeout: ms, polling: 100 });
}

/**
 * Moves the fake clock on, drawing a frame every frameMs.
 * @param {import('puppeteer-core').Page} page @param {number} ms @param {number} [frameMs]
 */
export async function advance(page, ms, frameMs = 1000 / 60) {
  await page.evaluate((a, b) => /** @type {any} */ (window).__advance(a, b), ms, frameMs);
}

/** Parses --key=value flags. @param {string[]} argv */
export function flags(argv) {
  /** @type {Record<string, string>} */
  const out = {};
  /** @type {string[]} */
  const rest = [];
  for (const a of argv) {
    const m = /^--([^=]+)(?:=(.*))?$/.exec(a);
    if (m) out[m[1]] = m[2] ?? '1';
    else rest.push(a);
  }
  return { opts: out, rest };
}

/**
 * Holds the picture still, for comparing: nothing may change but what the
 * check changes. Needs the skier waiting (the Graphics Test panel up). By
 * themselves the camera eases on by hair's breadths, the skier shifts their
 * arms and the ski tracks fade all the while.
 * @param {import('puppeteer-core').Page} page @param {{ camera?: boolean, skier?: boolean }} [o] camera: hold the game's own camera too; skier: false = leave them out of the picture
 */
export async function holdStill(page, { camera = false, skier = true } = {}) {
  if (camera) await page.evaluate(() => /** @type {any} */ (window).__probeView(null));
  await advance(page, 1000, 100);
  await page.evaluate((hold, seen) => {
    const w = /** @type {any} */ (window), c = w.__probeCam(), s = w.__probe();
    if (hold) w.__probeView({ from: c.position.toArray(), at: c.getWorldDirection(c.position.clone()).add(c.position).toArray(), fov: c.fov });
    w.__probeFeel.tracks.clear();
    for (const o of w.__probeScene.children) if (o.children.length && Math.hypot(o.position.x - s.x, o.position.y - s.y, o.position.z - s.z) < 0.5) o.traverse((/** @type {any} */ b) => { b.matrixAutoUpdate = false; if (!seen) b.layers.disableAll(); });
  }, camera, skier);
  await advance(page, 20, 20);
}

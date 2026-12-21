// Tries everything on the mountain in the preinstalled Chrome with simulated
// thumbs (checks only): every jump (rolled and popped, from slow and fast),
// the cliff, the rails and box, skiing into the edges on purpose, the
// gondola, Rewind, jump-to-spot, saving, and opening with no signal.
//   node scripts/mountain/features.mjs [--only=jumps|rails|edges|play|offline]
import { LAYOUTS, serveRepo, launch, waitFor, flags } from '../look/browser.mjs';
import { openGame } from './page.mjs';
import { createPilot } from './pilot.mjs';
import { layout as L, toWorld } from '../../src/world/mountain/layout.js';
import { pointAlong } from '../../src/world/mountain/run-path.js';
import { buildMountain } from '../../src/world/mountain/mountain-build.js';
import { tuningDefaults as t } from '../../src/config/tuning.js';

const { opts } = flags(process.argv.slice(2));
const [width, height] = LAYOUTS['outer-upright'];
const M = buildMountain(t);
const server = await serveRepo();
const browser = await launch();
/** @type {string[]} */
const problems = [];
const check = (/** @type {boolean} */ ok, /** @type {string} */ what) => { if (!ok) problems.push(what); return ok ? 'ok' : 'PROBLEM'; };

/** @param {string} name @param {number} s @param {number} off */
const onRun = (name, s, off = 0) => pointAlong(/** @type {any} */ (M.ground.paths.find((p) => p.def.name === name)), s, off);
/** A line down a run. @param {string} name @param {number} a @param {number} b @param {number} off */
const lineOn = (name, a, b, off = 0) => { const out = []; for (let s = a; s <= b; s += 3) { const p = onRun(name, s, off); out.push({ x: p.x, z: p.z }); } return out; };

/**
 * Runs in the page: jump to the start of `line` and ski it, up to `limit` seconds.
 * `popAt` = pop (both thumbs) this many metres before `mark`; -1 = don't.
 */
function skiLine(/** @type {{ src: string, line: { x: number, z: number }[], mark: { x: number, z: number } | null, popAt: number, limit: number, wild: number, face?: number }} */ o) {
  const w = /** @type {any} */ (window), dt = 1 / 30, touch = w.__touch;
  const pilot = new Function(`return ${o.src}`)()(o.line);
  w.__probePlay.goTo(o.line[0].x, o.line[0].z);
  if (o.face !== undefined) w.__probe().heading = o.face;
  let side = 0, foot = 1, pushed = -9, popped = false, air = /** @type {any} */ (null), rail = 0, time = 0, still = 0;
  const out = { flights: /** @type {any[]} */ ([]), rail: 0, name: '', crashes: 0, under: 0, still: 0, time: 0, end: { x: 0, z: 0 }, lift: false, speed: 0 };
  let was = false;
  for (; time < o.limit && !pilot.done && !w.__probePlay.riding.lift; time += dt) {
    const s = w.__probe();
    let want = pilot.steer(s);
    if (o.wild > time) want = 0; // hands off: straight at the edge
    if (s.rail >= 0) want = Math.abs(s.railBalance) > 0.08 ? Math.sign(s.railBalance) : 0;
    if (s.fallTimer > 0) want = 0;
    const toMark = o.mark ? Math.hypot(o.mark.x - s.x, o.mark.z - s.z) : 1e9;
    const pop = o.popAt >= 0 && !popped && !s.airborne && toMark < o.popAt + s.speed * dt * 0.5;
    if (pop) {
      if (side) touch('pointerup', side);
      touch('pointerdown', -1); touch('pointerdown', 1);
      popped = true; out.speed = s.speed;
    } else if (want !== side) {
      if (side) touch('pointerup', side);
      if (want) touch('pointerdown', want);
      side = want;
    }
    if (!pop && !side && s.speed < 5 && !s.airborne && s.fallTimer <= 0 && time - pushed > 0.35) {
      foot = -foot; pushed = time; touch('pointerdown', foot); touch('pointerup', foot);
    }
    w.__advance(dt * 1000, dt * 1000);
    if (pop) { touch('pointerup', -1); touch('pointerup', 1); side = 0; }
    const n = w.__probe();
    if (n.y < w.__probeGround(n.x, n.z) - 0.3) out.under++;
    if (n.fallTimer > 0 && !was) out.crashes++;
    was = n.fallTimer > 0;
    if (n.airborne && !air) air = { x: n.x, y: n.y, z: n.z, speed: n.speed };
    if (!n.airborne && air) {
      const d = Math.hypot(n.x - air.x, n.z - air.z);
      if (d > 4) out.flights.push({ far: Math.round(d), down: Math.round(air.y - n.y), speed: Math.round(air.speed), crash: was });
      air = null;
    }
    if (n.rail >= 0) { rail += dt; out.name = String(n.rail); }
    out.rail = rail;
    still = n.speed < 1 && time > 3 ? still + dt : 0;
    out.still = Math.max(out.still, still);
    out.end = { x: n.x, z: n.z };
  }
  if (side) touch('pointerup', side);
  out.time = time; out.lift = !!w.__probePlay.riding.lift;
  return out;
}

/** @param {(page: import('puppeteer-core').Page, ski: (o: any) => Promise<ReturnType<typeof skiLine>>) => Promise<void>} fn */
async function withGame(fn) {
  const { page, errors, close } = await openGame(browser, server.url, { width, height });
  await fn(page, (o) => page.evaluate(skiLine, { src: createPilot.toString(), mark: null, popAt: -1, limit: 40, wild: 0, ...o }));
  for (const e of errors) problems.push(e);
  await close();
}

const say = (/** @type {any[]} */ f) => f.map((/** @type {any} */ v) => `${v.far} m (down ${v.down})${v.crash ? ' CRASH' : ''}`).join(', ') || 'no air';

const jumps = () => withGame(async (page, ski) => {
  /** @type {[string, string, number, number][]} */
  const list = L.runs.flatMap((r) => (r.jumps || []).map((j) => /** @type {[string, string, number, number]} */ ([j.name, r.name, j.along, j.offset])));
  const cliff = /** @type {any} */ (L.runs.find((r) => r.cliffs)?.cliffs)[0];
  for (const [name, run, along, off] of [...list, ['The Cliff', 'The Plunge', cliff.along, 0]]) {
    for (const [how, back, popAt] of /** @type {[string, number, number][]} */ ([['slowly', 25, -1], ['fast', 60, -1], ['popped', 60, 1]])) {
      const m = onRun(String(run), Number(along), Number(off));
      const r = await ski({ line: lineOn(String(run), Number(along) - Math.min(back, name === 'Last Hop' ? 38 : 99), Number(along) + 60, Number(off)), mark: m, popAt });
      console.log(`${name} ${how}: ${say(r.flights)}  ${check(!r.crashes && !r.under && r.still < 2, `${name} ${how}: ${r.crashes} crashes, still ${r.still.toFixed(0)} s`)}`);
    }
  }
  const start = toWorld(L.park.start), x = start.x - L.park.jumps.across;
  for (const j of M.jumps.filter((k) => k.name.startsWith('Park '))) {
    for (const [how, back, popAt] of /** @type {[string, number, number][]} */ ([['slowly', 22, -1], ['fast', 48, -1], ['popped', 48, 1]])) {
      const line = []; for (let d = -back; d < 80; d += 3) line.push({ x, z: j.z - d });
      const r = await ski({ line, mark: { x, z: j.z }, popAt });
      console.log(`${j.name} ${how}: ${say(r.flights)}  ${check(!r.crashes && r.flights.length > 0 && !r.under, `${j.name} ${how}: ${r.crashes} crashes, ${r.flights.length} flights`)}`);
    }
  }
});

const rails = () => withGame(async (page, ski) => {
  for (let i = 0; i < M.rails.length; i++) {
    const r = M.rails[i], line = [];
    for (let s = r.s0 - 26; s < r.s1 + 40; s += 3) line.push({ x: r.x, z: -s });
    let best = 0, got = '', crashes = 0;
    for (const popAt of [2, 3, 4, 5, 6, 8]) {
      const o = await ski({ line, mark: { x: r.x, z: -r.s0 }, popAt });
      if (opts.verbose) console.log('  pop', popAt, 'm before:', o.rail.toFixed(1), 's on', o.name, 'at', o.speed.toFixed(1), 'm/s');
      if (o.name === String(i) && o.rail > best) { best = o.rail; got = o.name; crashes = o.crashes; }
    }
    console.log(`${r.name} (${(r.s1 - r.s0).toFixed(0)} m): slid ${best.toFixed(1)} s, ${check(best > 0.4 && got === String(i) && !crashes, `${r.name}: could not be slid cleanly (${best.toFixed(1)} s, ${crashes} crashes)`)}`);
  }
});

const edges = (/** @type {number} */ part) => withGame(async (page, ski) => {
  // From the middle of each run, head for the edge, hands off for 4 seconds, then find the way back and on down.
  const all = M.ground.paths.flatMap((p) => [0.2, 0.5, 0.8].flatMap((f) => [-1, 1].map((side) => ({ p, s: p.length * f, side }))));
  for (const { p, s, side } of all.filter((_, i) => i % 3 === part)) {
    const from = onRun(p.def.name, s), out = onRun(p.def.name, s + 20, side * 30);
    const line = [{ x: from.x, z: from.z }, ...lineOn(p.def.name, s + 3, p.length)];
    const r = await ski({ line, wild: 4, face: Math.atan2(out.x - from.x, from.z - out.z), limit: 90 });
    const inside = r.end.x > M.bounds.xMin + 2 && r.end.x < M.bounds.xMax - 2;
    const what = `edge of ${p.def.name} at ${Math.round(s)} m, ${side < 0 ? 'left' : 'right'}`;
    const ok = check(r.time < 89 && !r.under && inside, `${what}: ${r.time.toFixed(0)} s, still ${r.still.toFixed(0)} s, ended ${Math.round(-r.end.x)},${Math.round(-r.end.z)}`);
    console.log(`${what}: back on the run, ${r.crashes} crashes  ${ok}`);
  }
});

const play = () => withGame(async (page, ski) => {
  const base = toWorld(L.gondola.bottom), P = () => page.evaluate(() => { const s = /** @type {any} */ (window).__probe(); return { x: s.x, y: s.y, z: s.z, speed: s.speed }; });
  const go = (/** @type {number} */ ms) => page.evaluate((m) => /** @type {any} */ (window).__advance(m, 100), ms);
  const riding = () => page.evaluate(() => /** @type {any} */ (window).__probePlay.riding.progress > 0);
  await ski({ line: [{ x: 0, z: base.z + 40 }, { x: 0, z: base.z + 20 }, { x: 0, z: base.z }, { x: 0, z: base.z - 3 }, { x: 0, z: base.z - 6 }] });
  await go(1000);
  console.log('gondola boards:', check(await riding(), 'did not board the gondola'));
  for (let i = 0; i < 400 && await riding(); i++) await go(100);
  let p = await P();
  const top = toWorld(L.summit.at);
  console.log('gondola ride ends at the summit:', check(!(await riding()) && Math.hypot(p.x - top.x, p.z - top.z) < 60, `gondola ended at ${p.x},${p.z}`));
  // Rewind goes back up the hill.
  const down = await ski({ line: lineOn('Homeward', 10, 160), limit: 9 });
  const low = await P();
  await page.evaluate(() => document.getElementById('rewind-btn')?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })));
  await go(1500);
  p = await P();
  console.log('Rewind:', check(p.y > low.y + 2, `Rewind went from ${low.y.toFixed(0)} to ${p.y.toFixed(0)} (${down.time})`));
  // The piste map: tap a skied spot, then "Go here".
  await page.evaluate(() => { document.getElementById('map-btn')?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })); });
  await go(200);
  const spot = await page.evaluate((want) => {
    const w = /** @type {any} */ (window), surface = /** @type {HTMLElement} */ (document.querySelector('#map-ui .map-surface'));
    const go = /** @type {HTMLElement} */ (document.querySelector('#map-ui .map-go'));
    let tapped = 0;
    for (let y = 60; y < innerHeight - 100; y += 6) for (let x = 20; x < innerWidth - 20; x += 6) {
      for (const type of ['pointerdown', 'pointerup']) surface.dispatchEvent(new PointerEvent(type, { pointerId: 5, clientX: x, clientY: y, bubbles: true }));
      tapped++;
      if (go.style.display === 'block' && y > want) { go.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })); return { x, y, tapped, open: w.__probePlay.map.open }; }
    }
    return null;
  }, 200);
  const before = p;
  await go(300);
  p = await P();
  console.log('Go here:', check(!!spot && !spot.open && Math.hypot(p.x - before.x, p.z - before.z) > 5, `Go here did nothing ${JSON.stringify(spot)}`));
  // Find a hidden spot and see its card, then reload: it's all remembered.
  const hollow = toWorld(L.secrets[0].at);
  await ski({ line: lineOn('The Hollow', 80, 200), limit: 12 });
  const card = await page.evaluate(() => /** @type {HTMLElement} */ (document.getElementById('ride-banner')).textContent);
  console.log(`hidden spot card "${card}":`, check(!!card?.includes(L.secrets[0].name), 'no card for the hidden spot'));
  await go(9000);
  const found = await page.evaluate(() => /** @type {any} */ (window).__probePlay.explored.fraction());
  await page.reload({ waitUntil: 'load' });
  await waitFor(page, 'window.__probePlay');
  const kept = await page.evaluate(() => { const w = /** @type {any} */ (window).__probePlay; return { found: w.explored.fraction(), secrets: [...w.secrets], jump: w.records.jump }; });
  console.log(`saved after reload: found ${(kept.found * 100).toFixed(0)}% [${kept.secrets}]`, check(kept.found > 0 && kept.found >= found - 0.05 && kept.secrets.includes(L.secrets[0].id), `not saved: ${JSON.stringify(kept)} had ${found} near ${hollow.x}`));
});

/** Loads once with the server up, then again with it gone. */
async function offline() {
  const own = await browser.createBrowserContext();
  const local = await serveRepo(), url = local.url.replace('127.0.0.1', 'localhost'); // offline saving needs https or localhost
  const page = await own.newPage();
  await page.goto(url + 'index.html?probe');
  await waitFor(page, 'window.__probePlay && navigator.serviceWorker.controller');
  await page.reload();
  await waitFor(page, 'window.__probePlay');
  await new Promise((r) => setTimeout(r, 2500)); // let it finish saving its files
  await page.setOfflineMode(true);
  local.close();
  const errors = /** @type {string[]} */ ([]);
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.reload();
  let ok = true;
  try { await waitFor(page, 'window.__probePlay', 20000); } catch { ok = false; }
  console.log('opens with no signal:', check(ok && !errors.length, `offline load failed ${errors.join(' ')}`));
  await own.close();
}

try {
  const all = { jumps: [jumps], rails: [rails], edges: [() => edges(0), () => edges(1), () => edges(2)], play: [play], offline: [offline] };
  const queue = Object.entries(all).filter(([k]) => !opts.only || opts.only === k).flatMap(([, v]) => v);
  await Promise.all([1, 2, 3].map(async () => { for (let f = queue.shift(); f; f = queue.shift()) await f(); }));
} catch (err) {
  problems.push(String(/** @type {any} */ (err)?.stack || err));
} finally {
  await browser.close();
  server.close();
}
console.log(problems.length ? `\n${problems.length} problem(s):\n${problems.join('\n')}` : '\nEverything works.');
process.exit(problems.length ? 1 : 0);

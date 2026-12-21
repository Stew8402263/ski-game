// Skis every route, link and hidden spot in the preinstalled Chrome with
// simulated thumb presses (checks only), from the summit to the lodge, and
// reports time, stops, crashes, jumps and any fall through the snow.
//
//   node scripts/mountain/ski-routes.mjs [outdir] [--only="The Plunge"] [--shots]
//     --shots also saves pictures on the way down (outdir needed; slower).
import fs from 'node:fs';
import path from 'node:path';
import { LAYOUTS, serveRepo, launch, advance, flags } from '../look/browser.mjs';
import { openGame } from './page.mjs';
import { createPilot } from './pilot.mjs';
import { ROUTES, routeLine } from './lines.mjs';

const { opts, rest } = flags(process.argv.slice(2));
const outDir = rest[0] || '';
if (outDir) fs.mkdirSync(outDir, { recursive: true });
const names = Object.keys(ROUTES).filter((n) => !opts.only || n === opts.only);
const [width, height] = LAYOUTS['outer-upright'];
const FRAME = 50, LIMIT = 200;

const server = await serveRepo();
const browser = await launch();
/** @type {string[]} */
const problems = [];

/** Runs in the page: skis until the gondola, a time limit or `stopAt` seconds. */
function ski(/** @type {number} */ frame, /** @type {number} */ until) {
  const w = /** @type {any} */ (window), r = w.__run;
  const touch = w.__touch;
  while (r.time < until && !w.__probePlay.riding.lift) {
    const s = w.__probe();
    const want = s.fallTimer > 0 ? 0 : r.pilot.steer(s);
    if (want !== r.side) {
      if (r.side) touch('pointerup', r.side);
      if (want) touch('pointerdown', want);
      r.side = want;
    }
    // Slow: push with quick taps of alternate poles, like a person getting going.
    if (!r.side && s.speed < 5 && !s.airborne && s.fallTimer <= 0 && r.time - r.pushed > 0.35) {
      r.foot = -r.foot; r.pushed = r.time;
      touch('pointerdown', r.foot); touch('pointerup', r.foot);
    }
    const crashedBefore = r.crashed, wasAir = r.air;
    w.__advance(frame, frame);
    r.time += frame / 1000;
    const n = w.__probe(), ground = w.__probeGround(n.x, n.z), at = `${Math.round(-n.x)},${Math.round(-n.z)}`;
    r.top = Math.max(r.top, n.speed);
    r.crashed = n.fallTimer > 0;
    if (r.crashed && !crashedBefore) r.log.push(`crash (${n.hitTree || n.crashed ? 'landing or tree' : 'edge'}) at ${at} after ${r.time.toFixed(0)} s`);
    if (n.y < ground - 0.3) r.log.push(`UNDER THE SNOW at ${at}`);
    if (n.airborne && !wasAir) r.air = { x: n.x, y: n.y, z: n.z };
    if (!n.airborne && wasAir) {
      const d = Math.hypot(n.x - wasAir.x, n.z - wasAir.z);
      if (d > 5) r.jumps.push(`${d.toFixed(0)} m, down ${(wasAir.y - n.y).toFixed(0)} m, at ${Math.round(-wasAir.x)},${Math.round(-wasAir.z)}${r.crashed ? ' CRASH' : ''}`);
      r.air = null;
    }
    r.slow = n.speed < 1.5 && r.time > 4 ? r.slow + frame / 1000 : 0;
    r.stuck = Math.max(r.stuck, r.slow);
  }
  return { time: r.time, top: r.top, stuck: r.stuck, log: r.log, jumps: r.jumps, lift: w.__probePlay.riding.lift?.name || '', secrets: [...w.__probePlay.secrets], draws: w.__probeDraws() };
}

/** @param {string} name */
async function route(name) {
  const { page, errors, close } = await openGame(browser, server.url, { width, height });
  await page.evaluate((src, line) => {
    const w = /** @type {any} */ (window);
    w.__run = { pilot: new Function(`return ${src}`)()(line), side: 0, foot: 1, pushed: -9, time: 0, top: 0, slow: 0, stuck: 0, log: [], jumps: [], air: null, crashed: false };
  }, createPilot.toString(), routeLine(name).map(({ x, z }) => ({ x, z })));
  /** @type {Awaited<ReturnType<typeof ski>>} */
  let r;
  let shot = 0;
  for (let until = opts.shots ? 6 : LIMIT; ; until += 6) {
    r = await page.evaluate(ski, FRAME, Math.min(until, LIMIT));
    if (opts.shots && outDir) {
      await page.evaluate(() => { /** @type {any} */ (window).__draw = true; });
      await advance(page, 17, 17);
      await page.screenshot({ path: path.join(outDir, `${name.replace(/\W+/g, '-')}-${String(shot++).padStart(2, '0')}.png`) });
      await page.evaluate(() => { /** @type {any} */ (window).__draw = false; });
    }
    if (r.lift || r.time >= LIMIT) break;
  }
  const bad = [...r.log, ...errors];
  if (!r.lift) bad.push('never reached the gondola');
  if (r.stuck > 3) bad.push(`stood still for ${r.stuck.toFixed(0)} s`);
  const hidden = { 'The Hollow': 'hollow', 'The Keyhole': 'keyhole' }[name];
  if (hidden && !r.secrets.includes(hidden)) bad.push('did not find the hidden spot');
  for (const b of bad) problems.push(`${name}: ${b}`);
  console.log(`${name}: ${r.time.toFixed(0)} s to the gondola, top ${(r.top * 3.6).toFixed(0)} km/h, found [${r.secrets}]\n   jumps: ${r.jumps.join(' | ') || 'none'}${bad.length ? `\n   PROBLEMS: ${bad.join(' | ')}` : ''}`);
  await close();
}

try {
  // A few at a time, so the computer isn't overloaded.
  const queue = [...names];
  await Promise.all([1, 2, 3].map(async () => { for (let n = queue.shift(); n; n = queue.shift()) await route(n); }));
} catch (err) {
  problems.push(String(err));
} finally {
  await browser.close();
  server.close();
}
console.log(problems.length ? `\n${problems.length} problem(s):\n${problems.join('\n')}` : '\nAll routes fine.');
process.exit(problems.length ? 1 : 0);

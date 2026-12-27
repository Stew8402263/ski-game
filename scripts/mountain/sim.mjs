// Skis every route on the real physics without a browser (a second or two):
// times, top speed, stops, crashes and flights. For quick checks after
// changing layout.js:  node scripts/mountain/sim.mjs ["The Plunge"]
// With --many=20, skis each route that many times with slightly different
// starts and reaction times, and counts the crashes instead.
import { tuningDefaults as t } from '../../src/config/tuning.js';
import { buildMountain } from '../../src/world/mountain/mountain-build.js';
import { createSkierState } from '../../src/motion/state.js';
import { stepSkier } from '../../src/motion/step.js';
import { noInput } from '../../src/motion/input.js';
import { holdTurn } from '../../src/input/gestures.js';
import { createPilot } from './pilot.mjs';
import { ROUTES, routeLine } from './lines.mjs';

/**
 * Skis one route with the robot skier, on the game's real physics.
 * @param {ReturnType<typeof buildMountain>} M
 * @param {string} name a key of ROUTES @param {number} react seconds between looks at the line @param {number} aside metres to the side at the start
 */
export function skiRoute(M, name, react = 1 / 120, aside = 0) {
  const pilot = createPilot(routeLine(name));
  const s = createSkierState(M.shape, M.lift.exit.x + aside, M.lift.exit.z, t.sim.startSpeed);
  s.heading = M.lift.exitHeading;
  const input = noInput(), dt = 1 / 120;
  /** @type {string[]} */
  const log = [];
  let time = 0, held = 0, side = 0, top = 0, slow = 0, off = 0, air = null, pushT = 0, look = 0, crashes = 0;
  while (time < 200) {
    held += dt;
    if ((look -= dt) <= 0) {
      look += react;
      const want = pilot.steer(s);
      if (want !== side) { side = want; held = 0; }
    }
    input.turn = side ? holdTurn(/** @type {any} */ (side), held, t) : 0;
    input.push = 0;
    if (s.speed < 5 && !s.airborne && (pushT -= dt) <= 0) { input.push = 1; pushT = 0.4; }
    if (s.airborne && !air) air = { x: s.x, y: s.y, z: s.z, t: time, v: s.speed };
    stepSkier(s, input, M.shape, t, dt);
    time += dt;
    const where = `${(-s.x).toFixed(0)},${(-s.z).toFixed(0)}`;
    if (s.crash && s.crash.cause !== 'landing') log.push(`${s.crash.cause.toUpperCase()} at ${where} t${time.toFixed(0)}`);
    if (s.crash) crashes++;
    if (s.landed) {
      const d = air ? Math.hypot(s.x - air.x, s.z - air.z) : 0;
      if (d > 6 || s.landed.grade === 'Crash') log.push(`${s.landed.grade} ${d.toFixed(0)}m drop ${(air ? air.y - s.y : 0).toFixed(0)} v${(air?.v ?? 0).toFixed(0)} from ${(-(air?.x ?? 0)).toFixed(0)},${(-(air?.z ?? 0)).toFixed(0)}`);
    }
    if (!s.airborne) air = null;
    top = Math.max(top, s.speed);
    if (s.speed < 3 && time > 5) slow += dt;
    if (!s.airborne && !M.onRun(s.x, s.z)) off += dt;
    if (Math.hypot(s.x - M.lift.bottom.x, s.z - M.lift.bottom.z) < t.mountain.boardRadius) break;
  }
  return { time, top, slow, off, log, crashes, progress: pilot.progress };
}

const argv = /** @type {string[]} */ (/** @type {any} */ (globalThis).process?.argv || []);
if (argv[1]?.endsWith('sim.mjs')) {
  const M = buildMountain(t);
  const args = argv.slice(2);
  const many = Number(args.find((a) => a.startsWith('--many='))?.slice(7) || 0);
  const only = args.find((a) => !a.startsWith('--'));
  for (const name of Object.keys(ROUTES)) {
    if (only && name !== only) continue;
    if (many) {
      let crashes = 0, stuck = 0, lo = Infinity, hi = 0;
      /** @type {Record<string, number>} */
      const where = {};
      for (let i = 0; i < many; i++) {
        const r = skiRoute(M, name, 0.02 + 0.13 * ((i * 0.618) % 1), 6 * (((i * 0.38) % 1) - 0.5));
        crashes += r.crashes;
        if (r.time >= 200) stuck++;
        lo = Math.min(lo, r.time); hi = Math.max(hi, r.time);
        for (const l of r.log) if (/^(TREE|RAIL|IMPACT|Crash [1-9])/.test(l)) where[l.replace(/ t\d+$/, '')] = 1;
      }
      console.log(`${name}: ${many} skiers, ${crashes} crashes, ${stuck} never finished, ${lo.toFixed(0)}–${hi.toFixed(0)} s  ${Object.keys(where).join(' | ')}`);
      continue;
    }
    const r = skiRoute(M, name);
    console.log(`${name}: ${r.time.toFixed(0)} s, top ${(r.top * 3.6).toFixed(0)} km/h, slow ${r.slow.toFixed(1)} s, off-run ${r.off.toFixed(1)} s, ${(r.progress * 100).toFixed(0)}%`);
    for (const l of r.log) console.log('   ', l);
  }
}

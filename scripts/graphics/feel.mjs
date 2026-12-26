// The feel test: skis every route with fixed inputs at the game's fixed 120
// steps a second and compares where the skier goes with a saved baseline, so
// no graphics change can alter how the game skis.
//   node scripts/graphics/feel.mjs            compare with the baseline
//   node scripts/graphics/feel.mjs --record   save a new baseline (only when a change to the skiing itself is wanted)
// The inputs were recorded once from the robot skier plus scripted jumps,
// spins and brakes. Replaying them blind means even a tiny change shows up.
// @ts-ignore Node's types aren't installed
import fs from 'node:fs';
// @ts-ignore
import { fileURLToPath } from 'node:url';
import { tuningDefaults as t } from '../../src/config/tuning.js';
import { buildMountain } from '../../src/world/mountain/mountain-build.js';
import { createSkierState, stepSkier, noInput } from '../../src/skier/physics.js';
import { classifyPole, combinePoles } from '../../src/input/gestures.js';
import { createPilot } from '../mountain/pilot.mjs';
import { ROUTES, routeLine } from '../mountain/lines.mjs';

export const BASELINE = fileURLToPath(new URL('../../tests/data/feel-baseline.json', import.meta.url));
/** Save where the skier is every this many steps (a quarter of a second). */
const EVERY = 30;
const DT = 1 / 120;
/** The inputs that are recorded, in order. */
const KEYS = /** @type {const} */ (['steer', 'sharp', 'brake', 'brakeTurn', 'push', 'jump', 'lHeld', 'rHeld', 'lx', 'ly', 'rx', 'ry']);

/** @typedef {{ steps: number, inputs: number[][], track: number[][], crashes: number }} Run */

/** @param {number} v */
const round = (v) => Math.round(v * 1e5) / 1e5;

/** @param {ReturnType<typeof buildMountain>} M */
function start(M) {
  const s = createSkierState(M.shape, M.lift.exit.x, M.lift.exit.z, t.speed.restartSpeed);
  s.heading = M.lift.exitHeading;
  return s;
}

/** @param {import('../../src/skier/physics.js').SkierState} s */
const spot = (s) => [s.x, s.y, s.z, s.heading, s.speed, s.airborne ? 1 : 0].map(round);

/**
 * Skis a route with the robot, writing down every input.
 * @param {ReturnType<typeof buildMountain>} M @param {string} name @param {boolean} tricks add jumps, spins and brakes
 * @returns {Run}
 */
export function recordRun(M, name, tricks) {
  const pilot = createPilot(routeLine(name)), s = start(M), input = noInput();
  /** Each entry: the step, then pairs of input number and new value. @type {number[][]} */ const inputs = [];
  /** @type {number[][]} */ const track = [];
  let held = 0, side = 0, pushT = 0, last = KEYS.map(() => 0), steps = 0, crashes = 0, air = 0;
  for (; steps < 200 * 120; steps++) {
    if (steps % EVERY === 0) track.push(spot(s));
    const time = steps * DT;
    held += DT;
    const want = pilot.steer(s);
    if (want !== side) { side = want; held = 0; }
    const acts = side ? [classifyPole(/** @type {any} */ (side), 0, 0, held, t.controls)] : [];
    const c = combinePoles(acts, side ? [/** @type {any} */ (side)] : []);
    Object.assign(input, noInput());
    input.steer = c.steer; input.sharp = c.sharp;
    if (s.speed < 5 && !s.airborne && (pushT -= DT) <= 0) { input.push = 1; pushT = 0.4; }
    if (tricks) {
      const beat = time % 9;
      if (beat >= 4 && beat < 4 + DT) input.jump = 1;
      if (beat > 6 && beat < 6.6) input.brake = 0.6;
      // A spin on every fourth jump (which mostly ends in a crash, so crashes and getting up are covered too).
      air = s.airborne ? air + DT : 0;
      if (time % 36 < 9 && air > 0.05 && air < 0.3) { input.rHeld = 1; input.rx = 0.8; }
    }
    const now = KEYS.map((k) => round(input[k]));
    KEYS.forEach((k, i) => { input[k] = now[i]; });
    const changed = now.flatMap((v, i) => (v === last[i] ? [] : [i, v]));
    if (changed.length) inputs.push([steps, ...changed]);
    last = now;
    stepSkier(s, input, M.shape, t, DT);
    if (s.landed?.grade === 'Crash' || s.edgeCaught) crashes++;
    if (Math.hypot(s.x - M.lift.bottom.x, s.z - M.lift.bottom.z) < t.mountain.boardRadius) { steps++; break; }
  }
  track.push(spot(s));
  return { steps, inputs, track, crashes };
}

/**
 * Replays saved inputs blind.
 * @param {ReturnType<typeof buildMountain>} M @param {Run} run
 * @returns {{ worst: number, at: number, x: number, z: number }} the furthest it strayed from the baseline (m), and where
 */
export function replayRun(M, run) {
  const s = start(M), input = noInput(), out = { worst: 0, at: 0, x: 0, z: 0 };
  let next = 0, k = 0;
  const check = () => {
    const b = run.track[k++], d = Math.hypot(s.x - b[0], s.y - b[1], s.z - b[2]);
    if (d > out.worst) { out.worst = d; if (out.at === 0 && d > 0.001) { out.at = (k - 1) * EVERY * DT; out.x = b[0]; out.z = b[2]; } }
  };
  for (let i = 0; i < run.steps; i++) {
    if (i % EVERY === 0) check();
    if (run.inputs[next]?.[0] === i) {
      const c = run.inputs[next++];
      for (let n = 1; n < c.length; n += 2) input[KEYS[c[n]]] = c[n + 1];
    }
    stepSkier(s, input, M.shape, t, DT);
  }
  check();
  return out;
}

/** @returns {Record<string, Run>} */
export const loadBaseline = () => JSON.parse(fs.readFileSync(BASELINE, 'utf8')).runs;

const proc = /** @type {any} */ (globalThis).process;
if (proc?.argv[1]?.endsWith('feel.mjs')) {
  const M = buildMountain(t);
  if (proc.argv.includes('--record')) {
    /** @type {Record<string, Run>} */ const runs = {};
    for (const name of Object.keys(ROUTES)) {
      runs[name] = recordRun(M, name, false);
      runs[`${name} + tricks`] = recordRun(M, name, true);
    }
    fs.writeFileSync(BASELINE, JSON.stringify({ note: 'Made by scripts/graphics/feel.mjs --record. Do not re-record to hide a change.', runs }));
    for (const [n, r] of Object.entries(runs)) console.log(n, `${(r.steps * DT).toFixed(1)} s`, `${r.crashes} crashes`);
  } else {
    let bad = 0;
    for (const [n, r] of Object.entries(loadBaseline())) {
      const d = replayRun(M, r);
      if (d.worst > 0.001) bad++;
      console.log(`${d.worst > 0.001 ? 'DIFFERENT' : 'same'}  ${n}: up to ${(d.worst * 1000).toFixed(3)} mm${d.at ? `, first at ${d.at.toFixed(1)} s (${(-d.x).toFixed(0)} across, ${(-d.z).toFixed(0)} down)` : ''}`);
    }
    proc.exit(bad ? 1 : 0);
  }
}

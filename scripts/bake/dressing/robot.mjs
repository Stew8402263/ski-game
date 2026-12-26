// A robot skier that follows a line off the runs the way a person would: it
// looks a second or two ahead, steers round trees and boulders, and brakes when
// the gaps get tight. On the game's real physics, with the same two thumbs.
import { tuningDefaults as t } from '../../../src/config/tuning.js';
import { createSkierState, stepSkier, noInput } from '../../../src/skier/physics.js';
import { classifyPole, combinePoles } from '../../../src/input/gestures.js';

const DT = 1 / 120;
const wrap = (/** @type {number} */ a) => Math.atan2(Math.sin(a), Math.cos(a));

/** @typedef {{ shape: import('../../../src/world/slope.js').WorldShape }} World */
/** @typedef {import('../../../src/skier/physics.js').SkierState} SkierState */
/** @typedef {{ kind: 'tree' | 'edge' | 'landing', x: number, z: number }} Crash */

/**
 * Skis from a spot until `aim` says stop.
 * @param {World} M
 * @param {{ x: number, z: number, heading: number, speed: number }} from
 * @param {(s: SkierState, time: number) => number | null} aim the heading to make for, or null when done
 * @param {{ cap?: number, react?: number, limit?: number, giveUp?: number, watch?: (s: SkierState) => void }} [o] the speed it brakes at, seconds between looks, seconds and crashes allowed, called every look
 */
export function drive(M, from, aim, { cap = 15, react = 0.1, limit = 160, giveUp = 25, watch } = {}) {
  const s = createSkierState(M.shape, from.x, from.z, 0);
  s.heading = from.heading; s.vx = Math.sin(from.heading) * from.speed; s.vz = -Math.cos(from.heading) * from.speed;
  const input = noInput();
  /** @type {Crash[]} */ const crashes = [];
  let side = 0, held = 0, look = 0, push = 0, time = 0, top = 0, slow = false, flights = 0, air = 0, longest = 0, done = false, round = 0;
  for (; time < limit; time += DT) {
    held += DT;
    if ((look -= DT) <= 0) {
      look += react;
      watch?.(s);
      const to = aim(s, time);
      if (to === null) { done = true; break; }
      // Just hit something: go round it, one side and then the other.
      const go = s.fallTimer <= 0 && round > 0 ? to + (crashes.length % 2 ? 1 : -1) * 0.8 : to;
      if (s.fallTimer <= 0) round -= react;
      const facing = s.heading + (s.switch ? Math.PI : 0), pick = choose(M, s, facing, wrap(go - facing));
      slow = pick.room < 1.2;
      const now = Math.abs(pick.turn) < (side ? 0.03 : 0.07) ? 0 : Math.sign(pick.turn);
      if (now !== side) { side = now; held = 0; }
    }
    const acts = side && !s.airborne ? [classifyPole(/** @type {any} */ (side), 0, 0, held, t.controls)] : [];
    const c = combinePoles(acts, acts.length ? [/** @type {any} */ (side)] : []);
    input.steer = c.steer; input.sharp = c.sharp; input.push = 0;
    input.brake = s.speed > cap ? 0.7 : slow && s.speed > 6 ? 0.8 : 0;
    if (s.speed < 6 && !s.airborne && (push -= DT) <= 0) { input.push = 1; push = 0.4; }
    stepSkier(s, input, M.shape, t, DT);
    top = Math.max(top, s.speed);
    if (s.airborne) air += DT; else { if (air > 0.35) flights++; longest = Math.max(longest, air); air = 0; }
    if (s.hitTree || s.edgeCaught || s.landed?.grade === 'Crash') {
      crashes.push({ kind: s.hitTree ? 'tree' : s.edgeCaught ? 'edge' : 'landing', x: Math.round(s.x), z: Math.round(s.z) });
      round = 1;
      if (crashes.length >= giveUp) break;
    }
  }
  return { done, time, crashes, top, flights, longest, s };
}

/** The robots every line is tried with: metres to the side, and speed at the start. */
export const LINE_TRIES = [[-2, 10], [-1, 12], [0, 11], [1, 10], [2, 12], [0, 13]];
/** The fastest they go on a line, m/s. */
export const LINE_CAP = 13;

/**
 * Follows a line of spots.
 * @param {World} M @param {number[]} points x, z pairs down the line
 * @param {{ aside?: number, speed?: number, cap?: number, react?: number, limit?: number }} [o] metres to the side and speed at the start
 */
export function skiLine(M, points, { aside = 0, speed = 10, ...o } = {}) {
  const n = points.length / 2, px = (/** @type {number} */ i) => points[i * 2], pz = (/** @type {number} */ i) => points[i * 2 + 1];
  const first = Math.min(3, n - 1), way = Math.atan2(px(first) - px(0), -(pz(first) - pz(0)));
  let at = 0, strayed = 0;
  const r = drive(M, { x: px(0) + aside * Math.cos(way), z: pz(0) + aside * Math.sin(way), heading: way, speed }, (s) => {
    let best = Infinity, near = at;
    for (let i = at; i < Math.min(n, at + 25); i++) {
      const d = Math.hypot(px(i) - s.x, pz(i) - s.z);
      if (d < best) { best = d; near = i; }
    }
    if (!s.airborne) strayed = Math.max(strayed, best);
    at = near;
    if (at >= n - 3) return null;
    let j = at;
    while (j < n - 1 && Math.hypot(px(j) - s.x, pz(j) - s.z) < 5 + s.speed * 0.6) j++;
    return Math.atan2(px(j) - s.x, -(pz(j) - s.z));
  }, o);
  return { ...r, strayed, share: at / (n - 1) };
}

/** Which way to turn: as near as can be to where it wants to go, round anything in the way. @param {{ shape: import('../../../src/world/slope.js').WorldShape }} M @param {import('../../../src/skier/physics.js').SkierState} s @param {number} facing @param {number} want */
function choose(M, s, facing, want) {
  const speed = Math.max(4, s.speed), reach = Math.min(26, 5 + speed * 1.5);
  const things = M.shape.treesNear?.(s.x, s.z, reach + 2) ?? [];
  let turn = want, least = Infinity, room = 9;
  for (let q = -8; q <= 9; q++) {
    const to = q === 9 ? Math.max(-1.2, Math.min(1.2, want)) : q * 0.16;
    // Turn at a normal rate, then go straight.
    let x = s.x, z = s.z, a = 0, cost = Math.abs(wrap(want - to)) * 1.1 + Math.abs(to) * 0.12, tight = 9;
    for (let d = 0; d < reach; d += 1.2) {
      const step = (2 * 1.2) / speed;
      a = Math.abs(to - a) < step ? to : a + Math.sign(to - a) * step;
      x += Math.sin(facing + a) * 1.2; z -= Math.cos(facing + a) * 1.2;
      for (const o of things) {
        const gap = Math.hypot(o.x - x, o.z - z) - (o.trunk ?? o.radius);
        if (gap < 1.9) cost += ((1.9 - gap) ** 2 * 2.2) / (1 + d * 0.06);
        if (gap < tight) tight = gap;
      }
    }
    if (cost < least) { least = cost; turn = to; room = tight; }
  }
  return { turn, room };
}

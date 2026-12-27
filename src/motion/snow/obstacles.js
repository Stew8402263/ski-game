// Hitting things (tree trunks, boulders, towers, buildings). A light touch
// slows you and slides you round; a hard knock costs more; only a hard hit
// that's fairly straight on crashes. The skis get swung round the thing too,
// so nobody is ever left pinned against it. Used on the snow and in the air.
// Pure maths.
import { startCrash } from '../crash.js';
import { clamp01, wrap } from '../vec.js';
import { layOnSnow } from './contact.js';
import { facing, smooth } from './steer.js';

/** @typedef {import('../state.js').SkierState} SkierState */
/** @typedef {import('../state.js').Terrain} Terrain */
/** @typedef {import('../state.js').Tree} Tree */
/** @typedef {import('../state.js').Tuning} Tuning */

/** Metres around the skier searched for things. */
const NEAR = 4;
/** The furthest one step can carry the skier inside something, metres. */
const ONE_STEP = 0.5;
/** Slower than this (m/s) a touch is leaning on the thing, not a knock worth a sound. */
const KNOCK = 0.3;

/** @typedef {{ x: number, z: number, r: number, ox: number, oz: number }} Touch the round post touched, and the way out of it */

/**
 * Trees close to the skier, from whichever kind of list the world has.
 * @param {Terrain} terrain @param {number} x @param {number} z @param {number} r
 * @returns {Tree[]}
 */
export function treesAround(terrain, x, z, r) {
  if (terrain.treesNear) return terrain.treesNear(x, z, r);
  return terrain.trees || [];
}

/** @param {Tree} tr */
const thick = (tr) => tr.trunk ?? tr.radius;
/** High enough to clear (or tap) the top? @param {SkierState} s @param {Tree} tr */
const above = (s, tr) => s.y > tr.top - tr.height * 0.35;

/**
 * The tree the skier is running into, if any: inside its trunk and below its upper branches.
 * @param {SkierState} s @param {Tree[]} trees
 * @returns {Tree | null}
 */
export function treeHit(s, trees) {
  for (const tr of trees) {
    if (Math.hypot(s.x - tr.x, s.z - tr.z) <= thick(tr) && !above(s, tr)) return tr;
  }
  return null;
}

/**
 * What the skier is inside: one post, or two standing too close to squeeze between, which count as a wall.
 * @param {SkierState} s @param {Tree[]} trees @param {number} gap
 * @returns {Touch | null} the deepest one
 */
export function touching(s, trees, gap) {
  /** @type {Touch | null} */
  let best = null;
  let deepest = 0;
  const look = (/** @type {number} */ x, /** @type {number} */ z, /** @type {number} */ r) => {
    const dx = s.x - x, dz = s.z - z, d = Math.hypot(dx, dz);
    if (r - d <= deepest) return;
    deepest = r - d;
    best = { x, z, r, ox: d > 1e-6 ? dx / d : 1, oz: d > 1e-6 ? dz / d : 0 };
  };
  for (let i = 0; i < trees.length; i++) {
    const a = trees[i], ra = thick(a), far = Math.hypot(s.x - a.x, s.z - a.z) - ra;
    if (far > gap || above(s, a)) continue;
    look(a.x, a.z, ra);
    for (let j = 0; j < trees.length; j++) {
      const b = trees[j], rb = thick(b), lx = b.x - a.x, lz = b.z - a.z, l = Math.hypot(lx, lz);
      if (j === i || l < 1e-6 || l > ra + rb + gap || above(s, b)) continue;
      const along = clamp01(((s.x - a.x) * lx + (s.z - a.z) * lz) / (l * l));
      look(a.x + lx * along, a.z + lz * along, ra + (rb - ra) * along);
    }
  }
  return best;
}

/** Puts the skier back on the outside, where they went in. @param {SkierState} s @param {Touch} hit */
function backOut(s, hit) {
  const speed = Math.hypot(s.vx, s.vz), out = hit.r + 0.01;
  if (speed > 1) {
    const ux = s.vx / speed, uz = s.vz / speed, dx = s.x - hit.x, dz = s.z - hit.z, along = dx * ux + dz * uz;
    const back = along + Math.sqrt(Math.max(0, along * along + out * out - dx * dx - dz * dz));
    if (back > 0 && back < ONE_STEP) { hit.ox = (dx - ux * back) / out; hit.oz = (dz - uz * back) / out; }
  }
  s.x = hit.x + hit.ox * out; s.z = hit.z + hit.oz * out;
}

/**
 * Which way the skis swing to get round it: with the slide if there is one,
 * otherwise away from its middle, then as you're steering, then downhill.
 * @param {SkierState} s @param {Touch} hit @param {number} tx @param {number} tz speed past it
 * @returns {number} -1 left, 1 right
 */
function wayRound(s, hit, tx, tz) {
  const face = facing(s), fx = Math.sin(face), fz = -Math.cos(face);
  const right = (/** @type {number} */ x, /** @type {number} */ z) => fx * z - fz * x;
  if (Math.hypot(tx, tz) > 1) return right(tx, tz) >= 0 ? 1 : -1;
  if (Math.abs(s.turnIn) > 0.2) return Math.sign(s.turnIn);
  if (Math.abs(s.turnRate) > 0.5) return Math.sign(s.turnRate);
  const aside = right(hit.ox, hit.oz);
  if (Math.abs(aside) > 0.25) return Math.sign(aside);
  return wrap(Math.atan2(s.nx, -s.nz) - face) >= 0 ? 1 : -1;
}

/**
 * Checks for things in the way after a move and answers the hit. Returns true if it crashed the skier.
 * @param {SkierState} s @param {Terrain} terrain @param {Tuning} t
 */
export function hitObstacles(s, terrain, t) {
  const B = t.bump, trees = treesAround(terrain, s.x, s.z, NEAR);
  const hit = trees.length ? touching(s, trees, B.gap) : null;
  if (!hit) return false;
  backOut(s, hit);
  if (!s.airborne) s.y = terrain.heightAt(s.x, s.z);
  const flat = Math.hypot(s.vx, s.vz), into = -(s.vx * hit.ox + s.vz * hit.oz);
  if (into <= 0) return false;
  if (into > KNOCK) s.bump = into;
  if (into > B.crashSpeed && into > flat * B.crashStraight) {
    s.vx *= B.crashKeep; s.vy *= B.crashKeep; s.vz *= B.crashKeep;
    startCrash(s, 'tree', into, terrain, t);
    return true;
  }
  // Past it: slowed by rubbing, sped up a little by being turned aside.
  let tx = s.vx + hit.ox * into, tz = s.vz + hit.oz * into;
  const past = Math.hypot(tx, tz), hard = smooth(B.softSpeed, B.crashSpeed, into), side = wayRound(s, hit, tx, tz);
  if (past > 1e-3) { tx /= past; tz /= past; } else {
    // Straight into it: off to the chosen side.
    const face = facing(s), way = side * (Math.sin(face) * -hit.ox + Math.cos(face) * hit.oz) >= 0 ? 1 : -1;
    tx = hit.oz * way; tz = -hit.ox * way;
  }
  const on = Math.max(0, past - into * (B.rub + (B.hardRub - B.rub) * hard)) + B.slideRound * into * (into / flat) * (1 - 0.5 * hard);
  const back = B.bounce * into;
  const vx = tx * on + hit.ox * back, vz = tz * on + hit.oz * back;
  if (s.airborne) { s.vx = vx; s.vz = vz; return false; }
  layOnSnow(s, terrain, vx, vz, Math.hypot(vx, vz));
  // Swing the skis until they no longer point into it.
  const face = facing(s), facingIt = -(Math.sin(face) * hit.ox - Math.cos(face) * hit.oz);
  if (facingIt > -0.1) {
    const swing = side * B.swing * clamp01(0.25 + facingIt);
    if (s.turnRate * side < Math.abs(swing)) s.turnRate = swing;
  }
  return false;
}

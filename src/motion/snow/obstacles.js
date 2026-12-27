// Hitting things (tree trunks): a light touch nudges you round and slows you,
// a hard hit crashes. Used on the snow and in the air. Pure maths.
// FIRST SIMPLE VERSION (Phase 1).
import { startCrash } from '../crash.js';

/** @typedef {import('../state.js').SkierState} SkierState */
/** @typedef {import('../state.js').Terrain} Terrain */
/** @typedef {import('../state.js').Tree} Tree */
/** @typedef {import('../state.js').Tuning} Tuning */

/**
 * Trees close to the skier, from whichever kind of list the world has.
 * @param {Terrain} terrain @param {number} x @param {number} z @param {number} r
 * @returns {Tree[]}
 */
export function treesAround(terrain, x, z, r) {
  if (terrain.treesNear) return terrain.treesNear(x, z, r);
  return terrain.trees || [];
}

/**
 * The tree the skier is running into, if any: inside its trunk and below its upper branches.
 * @param {SkierState} s @param {Tree[]} trees
 * @returns {Tree | null}
 */
export function treeHit(s, trees) {
  for (const tr of trees) {
    if (Math.hypot(s.x - tr.x, s.z - tr.z) > (tr.trunk ?? tr.radius)) continue;
    if (s.y > tr.top - tr.height * 0.35) continue; // high enough to clear (or tap) the top
    return tr;
  }
  return null;
}

/**
 * Checks for trees after a move and answers the hit. Returns true if it crashed the skier.
 * @param {SkierState} s @param {Terrain} terrain @param {Tuning} t
 */
export function hitObstacles(s, terrain, t) {
  const tr = treeHit(s, treesAround(terrain, s.x, s.z, 4));
  if (!tr) return false;
  const dx = s.x - tr.x, dz = s.z - tr.z;
  const d = Math.hypot(dx, dz) || 1;
  const ox = d > 1e-6 ? dx / d : 1, oz = dz / d;
  const into = -(s.vx * ox + s.vz * oz);
  // Out of the trunk.
  const reach = (tr.trunk ?? tr.radius) + 0.01;
  s.x = tr.x + ox * reach; s.z = tr.z + oz * reach;
  if (!s.airborne) s.y = terrain.heightAt(s.x, s.z);
  if (into <= 0) return false;
  s.bump = into;
  if (into > t.bump.crashSpeed) {
    const k = t.bump.crashKeep;
    s.vx *= k; s.vy *= k; s.vz *= k;
    startCrash(s, 'tree', into, terrain, t);
    return true;
  }
  const keep = into <= t.bump.softSpeed ? t.bump.keep : t.bump.keep * 0.5;
  s.vx = (s.vx + ox * into) * keep; s.vz = (s.vz + oz * into) * keep;
  return false;
}

// Where a fallen skier ends up standing: clear of the trees, and facing a way
// they can ski off from. Pure maths.
import { treesAround } from './snow/obstacles.js';
import { DEG, wrap, clamp } from './vec.js';

/** @typedef {import('./state.js').SkierState} SkierState */
/** @typedef {import('./state.js').Terrain} Terrain */
/** @typedef {{ x: number, y: number, z: number }} Vec */

/** How far off the best way to try, one after the other, when a tree stands in it (degrees). */
const TRY = [0, 30, -30, 60, -60, 90, -90, 120, -120];

/**
 * A trunk the body is up against: the nearest clear spot, and the way out of it.
 * @param {Terrain} terrain @param {number} x @param {number} y @param {number} z @param {number} room metres to keep from the trunk
 * @returns {{ x: number, z: number, ox: number, oz: number } | null}
 */
export function trunkInWay(terrain, x, y, z, room) {
  for (const tr of treesAround(terrain, x, z, 4)) {
    const dx = x - tr.x, dz = z - tr.z, d = Math.hypot(dx, dz), reach = (tr.trunk ?? tr.radius) + room;
    if (d >= reach || y > tr.top) continue;
    const ox = d > 1e-6 ? dx / d : 1, oz = d > 1e-6 ? dz / d : 0;
    return { x: tr.x + ox * reach, z: tr.z + oz * reach, ox, oz };
  }
  return null;
}

/**
 * The way to face when getting up: on down the way you were going, never
 * uphill, turned across the hill where it's steep, and not into a tree.
 * @param {SkierState} s heading = the way they were going
 * @param {Terrain} terrain
 * @param {import('./state.js').Tuning['fall']} F
 * @param {Vec} n slope normal
 */
export function standHeading(s, terrain, F, n) {
  const slope = Math.acos(clamp(n.y, -1, 1)) / DEG;
  let best = s.heading;
  if (slope > F.flatDeg) {
    const down = Math.atan2(n.x, -n.z);
    const off = wrap(s.heading - down), side = off < 0 ? -1 : 1;
    const steep = clamp((slope - F.steepDeg) / 10, 0, 1);
    best = down + side * Math.max(Math.min(Math.abs(off), F.downhillDeg * DEG), steep * F.acrossDeg * DEG);
  }
  const trees = treesAround(terrain, s.x, s.z, F.lookAhead);
  for (const a of TRY) {
    const h = best + a * DEG, fx = Math.sin(h), fz = -Math.cos(h);
    const blocked = trees.some((tr) => {
      const dx = tr.x - s.x, dz = tr.z - s.z, ahead = dx * fx + dz * fz;
      return ahead > 0 && ahead < F.lookAhead && Math.abs(dx * fz - dz * fx) < (tr.trunk ?? tr.radius) + F.standClear;
    });
    if (!blocked) return wrap(h);
  }
  return wrap(best);
}

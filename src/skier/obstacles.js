// Hitting things: running into a tree trunk (or its lower branches) crashes
// you. Clipping just the tree top with your ski tips is a spin tap instead
// (air.js). Pure maths, unit tested.

/** @typedef {import('./physics.js').SkierState} SkierState */
/** @typedef {import('./physics.js').Terrain} Terrain */
/** @typedef {import('./air.js').Tree} Tree */
/** @typedef {typeof import('../config/tuning.js').tuning} Tuning */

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
 * The tree the skier is running into, if any: inside its trunk radius and
 * below its upper branches.
 * @param {SkierState} s @param {Tree[]} trees
 * @returns {Tree | null}
 */
export function treeHit(s, trees) {
  for (const tr of trees) {
    const trunk = tr.trunk ?? tr.radius;
    if (Math.hypot(s.x - tr.x, s.z - tr.z) > trunk) continue;
    if (s.y > tr.top - tr.height * 0.35) continue; // high enough to clear (or tap) the top
    return tr;
  }
  return null;
}

/**
 * Crashes into a tree: stop dead, tumble and lie in the snow beside it.
 * @param {SkierState} s @param {Tree} tr @param {Terrain} terrain @param {Tuning} t
 */
export function crashIntoTree(s, tr, terrain, t) {
  const dx = s.x - tr.x, dz = s.z - tr.z;
  const d = Math.hypot(dx, dz) || 1;
  const push = (tr.trunk ?? tr.radius) + 0.4;
  s.x = tr.x + (dx / d) * push;
  s.z = tr.z + (dz / d) * push;
  s.y = terrain.heightAt(s.x, s.z);
  const keep = t.trees.keepSpeed;
  s.vx *= keep; s.vy = 0; s.vz *= keep;
  s.airborne = false;
  s.rail = -1;
  s.landed = { grade: 'Crash', airTime: s.airTime };
  s.hitTree = true;
  s.fallTimer = t.landing.crashDuration;
  s.crashed = true;
  s.switch = false;
  s.wx = 0; s.wy = 0; s.wz = 0;
}

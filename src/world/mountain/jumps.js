// The mountain's jumps and buildings as pure maths, from layout.js. Natural
// jumps are the same ramps as the park's kickers (world/kickers.js), turned
// to point along their run. Unit tested.
import { kickerHeight, kickerList } from '../kickers.js';
import { pointAlong } from './run-path.js';
import { toWorld } from './layout.js';

/** @typedef {import('../kickers.js').Kicker} Kicker */
/** @typedef {import('./layout.js').Layout} Layout */
/** @typedef {typeof import('../../config/tuning.js').tuning} Tuning */

/**
 * A kicker in its own frame: `k` has its lip at 0, and (dx, dz) points down the run.
 * @typedef {{ name: string, k: Kicker, x: number, z: number, dx: number, dz: number, reach: number }} Jump
 */

/**
 * Every jump: the natural ones on the runs, the park's three, and the little ramps up to its rails.
 * @param {Layout} L
 * @param {import('./run-path.js').RunPath[]} paths
 * @param {Tuning['jumps']} sizes the park jumps' sizes
 * @returns {Jump[]}
 */
export function buildJumps(L, paths, sizes) {
  /** @type {Jump[]} */
  const out = [];
  const add = (/** @type {Kicker} */ k, /** @type {{ x: number, z: number, dx: number, dz: number }} */ at) =>
    out.push({ name: k.name, k, x: at.x, z: at.z, dx: at.dx, dz: at.dz, reach: Math.hypot(Math.max(k.length, k.back), k.halfWidth) });
  for (const p of paths) {
    for (const j of p.def.jumps || []) {
      add({ name: j.name, lip: 0, height: j.height, length: j.length, back: j.height * sizes.backScale, x: 0, halfWidth: j.width / 2 },
        pointAlong(p, j.along, j.offset));
    }
  }
  const park = L.park, start = toWorld(park.start), across = -park.jumps.across;
  const names = { small: 'Park small', medium: 'Park medium', large: 'Park large' };
  for (const k of kickerList({ ...sizes, offsetX: 0, smallAt: park.jumps.smallAt, mediumAt: park.jumps.mediumAt, largeAt: park.jumps.largeAt })) {
    add({ ...k, name: names[/** @type {keyof typeof names} */ (k.name)], lip: 0 }, { x: start.x + across, z: start.z - k.lip, dx: 0, dz: -1 });
  }
  const { ramp, across: side, boxAt, railAt, longRailAt } = park.rails;
  for (const [name, at] of /** @type {[string, number][]} */ ([['Box ramp', boxAt], ['Rail ramp', railAt], ['Long rail ramp', longRailAt]])) {
    if (at <= 0) continue;
    add({ name, lip: 0, height: ramp.height, length: ramp.length, back: ramp.height * sizes.backScale, x: 0, halfWidth: ramp.width / 2 },
      { x: start.x - side, z: start.z - (at - ramp.gap), dx: 0, dz: -1 });
  }
  return out;
}

/**
 * How high a jump raises the snow at a world point.
 * @param {Jump} j @param {number} x @param {number} z
 */
export function jumpHeight(j, x, z) {
  const a = x - j.x, b = z - j.z;
  if (a > j.reach || a < -j.reach || b > j.reach || b < -j.reach) return 0;
  return kickerHeight(j.k, -j.dz * a + j.dx * b, j.dx * a + j.dz * b);
}

/**
 * Things to crash into besides trees, as upright posts: the buildings and the gondola's towers.
 * @param {Layout} L
 * @param {import('./lift-line.js').LiftLine} lift
 * @param {(x: number, z: number) => number} heightAt
 * @returns {import('../../motion/state.js').Tree[]}
 */
export function buildObstacles(L, lift, heightAt) {
  /** @type {import('../../motion/state.js').Tree[]} */
  const out = [];
  const post = (/** @type {number} */ x, /** @type {number} */ z, /** @type {number} */ r, /** @type {number} */ tall) =>
    out.push({ x, z, top: heightAt(x, z) + tall, height: tall, radius: r, trunk: r });
  for (const b of L.buildings) {
    const { x, z, yaw } = buildingSpot(b);
    // A building is 12 m wide and 9 m deep at size 1: two round posts cover it.
    for (const side of [-3.2, 3.2]) post(x + Math.cos(yaw) * side * b.size, z - Math.sin(yaw) * side * b.size, 4.6 * b.size, 10 * b.size);
  }
  lift.towers.forEach((t, i) => post(t.x, t.z, 0.7, lift.heights[i]));
  return out;
}

/** Where a building stands and which way its door faces. @param {Layout['buildings'][number]} b */
export function buildingSpot(b) {
  const at = toWorld(b.at), to = toWorld(b.facing);
  return { ...at, yaw: Math.atan2(to.x - at.x, to.z - at.z) };
}

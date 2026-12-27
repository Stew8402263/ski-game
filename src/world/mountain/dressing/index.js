// The mountain's dressing: which trees, boulders and twigs stand where away
// from the runs, worked out ahead of time by wave function collapse
// (`node scripts/bake/dressing.mjs`) and saved. Nothing is worked out by
// chance while you play. Pure maths, no Three.js.
import { bakedTerrain } from '../baked/terrain.js';
import { treeSet } from '../masks.js';
import { placeRocks, placeScrub, spotSet } from '../props.js';
import { decodePlanting, dressingKey } from './codec.js';
import { savedDressing } from './saved.js';
import { STONES, STONE_TILT } from './shapes.js';

/** @typedef {import('../../../motion/state.js').Tree} Tree */

/**
 * What the saved dressing gives. Collisions and drawing read the same lists.
 * @typedef {object} Dressing
 * @property {import('../masks.js').TreeSet} trees every tree on the mountain, those on and beside the runs included
 * @property {import('../props.js').SpotSet} rocks
 * @property {import('../props.js').SpotSet} scrub
 * @property {Uint8Array} forestMask like the ground's: 1 = dense trees, for each point of the ground's 4 m grid
 * @property {Tree[]} obstacles boulders big enough to crash into
 * @property {(x: number, z: number, r: number, out: Tree[]) => void} bouldersNear adds the obstacles within r metres to `out` (quick, by bucket)
 */

/**
 * The saved dressing, or null if there's none or it was made for a different mountain.
 * @param {object} o
 * @param {import('../layout.js').Layout} o.layout
 * @param {import('../../../config/tuning.js').tuning['mountain']} o.T
 * @param {ReturnType<typeof import('../terrain-build.js').buildGround>} o.ground
 * @param {import('../heightfield.js').Heightfield} o.hf the final ground (sculpted only, when erosion is off)
 * @param {import('../masks.js').TreeSet} o.trees the trees as they stand without a dressing
 * @param {(x: number, z: number) => number} o.protectedAt
 * @param {import('./codec.js').SavedDressing | null} [saved]
 * @param {import('../terrain-data.js').BakedTerrain | null} [terrain] the baked ground it was made for
 * @returns {Dressing | null}
 */
export function loadDressing({ layout, T, ground, hf, trees, protectedAt }, saved = savedDressing, terrain = bakedTerrain) {
  if (!saved || saved.key !== dressingKey(layout, T, terrain)) return null;
  return dress(decodePlanting(saved, ground.grid), { T, ground, hf, trees, protectedAt });
}

/**
 * Stands a planting on the ground, beside everything that was already on protected ground.
 * @param {import('./codec.js').Planting} p
 * @param {Omit<Parameters<typeof loadDressing>[0], 'layout'>} o
 * @returns {Dressing}
 */
export function dress(p, { T, ground, hf, trees, protectedAt }) {
  // Trees on protected ground keep their places, sizes and looks.
  /** @type {number[]} */ const at = [];
  /** @type {number[]} */ const looks = [];
  for (let t = 0; t < trees.count; t++) {
    const x = trees.data[t * 4], z = trees.data[t * 4 + 1];
    if (protectedAt(x, z) <= 0) continue;
    at.push(x, z, trees.data[t * 4 + 2], trees.data[t * 4 + 3]);
    looks.push(t, 0, 0, 0, 0);
  }
  for (const o of p.trees) {
    at.push(o.x, o.z, hf.heightAt(o.x, o.z), o.size);
    looks.push(-1, o.yaw, o.lean, o.wide, o.kind);
  }

  // Stones and twigs beside the runs stay too; new ones lie with the slope.
  const oldRocks = placeRocks(hf, ground.runMask, { spacing: T.rockSpacing, rockDeg: T.rockDeg, cliffChance: T.cliffRocks, openChance: T.openRocks }, (x, z) => protectedAt(x, z) > 0);
  /** @type {number[]} */ const rocks = [];
  /** @type {number[]} */ const kinds = [];
  /** @type {number[]} */ const tilts = [];
  /** @type {Tree[]} */ const obstacles = [];
  for (let t = 0; t < oldRocks.count; t++) {
    const d = oldRocks.data.subarray(t * 5, t * 5 + 5);
    rocks.push(...d); kinds.push(0); tilts.push(0, 1, 0);
  }
  const n = { x: 0, y: 1, z: 0 };
  for (const o of p.rocks) {
    const y = hf.heightAt(o.x, o.z), S = STONES[o.kind];
    hf.normalAt(o.x, o.z, n);
    const nx = n.x * STONE_TILT, nz = n.z * STONE_TILT, ny = Math.sqrt(1 - nx * nx - nz * nz);
    rocks.push(o.x, o.z, y, o.size, o.yaw); kinds.push(o.kind); tilts.push(nx, ny, nz);
    if (!S.solid) continue;
    // A crag is longer than it's deep: a post at each end. (dx, dz) is its long side.
    const half = (S.wide - S.reach) * o.size, dx = Math.cos(o.yaw), dz = -Math.sin(o.yaw), tall = S.tall * o.size;
    for (const side of half > 0.5 ? [-half, half] : [0]) {
      const x = o.x + dx * side, z = o.z + dz * side;
      obstacles.push({ x, z, top: hf.heightAt(x, z) + tall, height: tall, radius: S.reach * o.size, trunk: S.reach * o.size });
    }
  }
  const oldScrub = placeScrub(hf, ground.runMask, ground.edge, { spacing: T.scrubSpacing, chance: T.scrubChance, rockDeg: T.rockDeg });
  /** @type {number[]} */ const scrub = [];
  for (let t = 0; t < oldScrub.count; t++) if (protectedAt(oldScrub.data[t * 5], oldScrub.data[t * 5 + 1]) > 0) scrub.push(...oldScrub.data.subarray(t * 5, t * 5 + 5));
  for (const o of p.scrub) scrub.push(o.x, o.z, hf.heightAt(o.x, o.z), o.size, o.yaw);

  // Forest floor: as before on protected ground (which starts where a run's edge is less than 33 m away), as planted elsewhere.
  const { nx, xMin, zMin, cell } = ground.grid;
  const forestMask = p.dense.map((v, k) => (v || (ground.forestMask[k] && (ground.edge[k] < 33 || protectedAt(xMin + (k % nx) * cell, zMin + Math.floor(k / nx) * cell) > 0)) ? 1 : 0));
  return {
    trees: { ...treeSet(at), looks: new Float32Array(looks) },
    rocks: { ...spotSet(rocks), kinds: Uint8Array.from(kinds), tilts: new Float32Array(tilts) },
    scrub: spotSet(scrub), forestMask, obstacles, bouldersNear: postsNear(obstacles),
  };
}

/** @param {Tree[]} posts @returns {Dressing['bouldersNear']} */
export function postsNear(posts) {
  const B = 16, key = (/** @type {number} */ i, /** @type {number} */ j) => i * 65536 + j;
  /** @type {Map<number, Tree[]>} each post is in every bucket it reaches into */
  const buckets = new Map();
  for (const o of posts) {
    for (let i = Math.floor((o.x - o.radius) / B); i <= Math.floor((o.x + o.radius) / B); i++) {
      for (let j = Math.floor((o.z - o.radius) / B); j <= Math.floor((o.z + o.radius) / B); j++) {
        const l = buckets.get(key(i, j));
        if (l) l.push(o); else buckets.set(key(i, j), [o]);
      }
    }
  }
  return (x, z, r, out) => {
    const first = out.length;
    for (let i = Math.floor((x - r) / B); i <= Math.floor((x + r) / B); i++) {
      for (let j = Math.floor((z - r) / B); j <= Math.floor((z + r) / B); j++) {
        for (const o of buckets.get(key(i, j)) ?? []) if (Math.hypot(o.x - x, o.z - z) < r + o.radius && !out.includes(o, first)) out.push(o);
      }
    }
  };
}

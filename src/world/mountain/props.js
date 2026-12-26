// Where the boulders and dead twigs go: boulders on and below the cliffs and
// scattered in the wild snow outside the runs, twigs in the snow beside the runs. Pure maths (no Three.js), worked out once at start-up.
import { hash2, maskAt } from './masks.js';

/** @typedef {import('./heightfield.js').Heightfield} Heightfield */

/** Twigs grow within this many metres of a run's edge. */
const SCRUB_REACH = 30;

/**
 * Spots in a grid of buckets for quick "near here" lookups.
 * @typedef {object} SpotSet
 * @property {Float32Array} data x, z, y, size, yaw for each spot
 * @property {number} count
 * @property {(x: number, z: number, r: number, list: number[]) => number[]} near
 * @property {Uint8Array} [kinds] only with the saved dressing: each stone's kind (dressing/shapes.js)
 * @property {Float32Array} [tilts] and which way is up for it (x, y, z)
 */

/** @param {number[]} out flat x, z, y, size, yaw @returns {SpotSet} */
export function spotSet(out) {
  const data = new Float32Array(out);
  const count = data.length / 5;
  const B = 64;
  /** @type {Map<number, number[]>} */
  const buckets = new Map();
  const key = (/** @type {number} */ bi, /** @type {number} */ bj) => bi * 65536 + bj;
  for (let t = 0; t < count; t++) {
    const k = key(Math.floor(data[t * 5] / B), Math.floor(data[t * 5 + 1] / B));
    let l = buckets.get(k);
    if (!l) { l = []; buckets.set(k, l); }
    l.push(t);
  }
  return {
    data, count,
    near(x, z, r, list) {
      list.length = 0;
      for (let bi = Math.floor((x - r) / B); bi <= Math.floor((x + r) / B); bi++) {
        for (let bj = Math.floor((z - r) / B); bj <= Math.floor((z + r) / B); bj++) {
          const l = buckets.get(key(bi, bj));
          if (l) for (const t of l) list.push(t);
        }
      }
      return list;
    },
  };
}

/**
 * Boulders: many where the ground is steep enough to show rock, a few in
 * open off-piste snow, none on groomed runs.
 * @param {Heightfield} hf
 * @param {Uint8Array} runs
 * @param {{ spacing: number, rockDeg: number, cliffChance: number, openChance: number }} o
 * @param {(x: number, z: number) => boolean} [where] only here (the dressing sees to the rest)
 */
export function placeRocks(hf, runs, o, where) {
  /** @type {number[]} */
  const out = [];
  const n = { x: 0, y: 1, z: 0 };
  const cosCliff = Math.cos(((o.rockDeg - 8) * Math.PI) / 180);
  const cosFlat = Math.cos((18 * Math.PI) / 180);
  for (let gj = Math.ceil(hf.zMin / o.spacing); gj <= Math.floor(hf.zMax / o.spacing); gj++) {
    for (let gi = Math.ceil(hf.xMin / o.spacing); gi <= Math.floor(hf.xMax / o.spacing); gi++) {
      const x = (gi + hash2(gi, gj, 21) - 0.5) * o.spacing;
      const z = (gj + hash2(gi, gj, 22) - 0.5) * o.spacing;
      if (maskAt(hf, runs, x, z)) continue;
      if (where && (hash2(gi, gj, 23) >= Math.max(o.cliffChance, o.openChance) || !where(x, z))) continue;
      hf.normalAt(x, z, n);
      const chance = n.y < cosCliff ? o.cliffChance : n.y > cosFlat ? 0 : o.openChance;
      if (hash2(gi, gj, 23) >= chance) continue;
      const size = 0.6 + 2.6 * hash2(gi, gj, 24) ** 2;
      out.push(x, z, hf.heightAt(x, z), size, hash2(gi, gj, 25) * Math.PI * 2);
    }
  }
  return spotSet(out);
}

/**
 * Clumps of dead twigs in the wild snow beside the runs: never on a run, on
 * rock or far off in the forest. Just for looks: you ski through them.
 * @param {Heightfield} hf
 * @param {Uint8Array} runs
 * @param {ArrayLike<number>} edge metres from each grid point to the nearest run's edge
 * @param {{ spacing: number, chance: number, rockDeg: number }} o
 */
export function placeScrub(hf, runs, edge, o) {
  /** @type {number[]} */
  const out = [];
  const n = { x: 0, y: 1, z: 0 };
  const cosRock = Math.cos((o.rockDeg * Math.PI) / 180);
  for (let gj = Math.ceil(hf.zMin / o.spacing); gj <= Math.floor(hf.zMax / o.spacing); gj++) {
    for (let gi = Math.ceil(hf.xMin / o.spacing); gi <= Math.floor(hf.xMax / o.spacing); gi++) {
      if (hash2(gi, gj, 33) >= o.chance) continue;
      const x = (gi + hash2(gi, gj, 31) - 0.5) * o.spacing;
      const z = (gj + hash2(gi, gj, 32) - 0.5) * o.spacing;
      const i = Math.round((x - hf.xMin) / hf.cell), j = Math.round((z - hf.zMin) / hf.cell);
      if (i < 0 || j < 0 || i >= hf.nx || j >= hf.nz) continue;
      const from = edge[j * hf.nx + i];
      if (maskAt(hf, runs, x, z) || from < 1.5 || from > SCRUB_REACH) continue;
      hf.normalAt(x, z, n);
      if (n.y < cosRock) continue;
      // Two or three clumps together.
      const count = 1 + Math.floor(hash2(gi, gj, 34) * 3);
      for (let k = 0; k < count; k++) {
        const a = hash2(gi, gj, 40 + k) * Math.PI * 2;
        const cx = x + Math.cos(a) * k * 0.8, cz = z + Math.sin(a) * k * 0.8;
        out.push(cx, cz, hf.heightAt(cx, cz), 0.7 + 0.9 * hash2(gi, gj, 50 + k), a);
      }
    }
  }
  return spotSet(out);
}

// Where Snowbird's props go: boulders on and below the cliffs and scattered
// in the off-piste snow, and snowy-roofed lodges around the base stations.
// Pure maths (no Three.js), worked out once at start-up.
import { hash2, maskAt, nearLine } from './masks.js';

/** @typedef {import('./heightfield.js').Heightfield} Heightfield */

/**
 * Spots in a grid of buckets for quick "near here" lookups.
 * @typedef {object} SpotSet
 * @property {Float32Array} data x, z, y, size, yaw for each spot
 * @property {number} count
 * @property {(x: number, z: number, r: number, list: number[]) => number[]} near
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
 */
export function placeRocks(hf, runs, o) {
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
 * Lodges around the lowest lift stations: on fairly flat ground, off the
 * runs and clear of the lift lines, facing their station.
 * @param {Heightfield} hf
 * @param {Uint8Array} runs
 * @param {{ bottom: { x: number, z: number, y: number }, top: { x: number, z: number } }[]} lifts
 * @param {{ baseRise: number, perStation: number }} o
 */
export function placeLodges(hf, runs, lifts, o) {
  /** @type {number[]} */
  const out = [];
  if (!lifts.length) return spotSet(out);
  const lowest = Math.min(...lifts.map((l) => l.bottom.y));
  const lines = lifts.map((l) => [[l.bottom.x, l.bottom.z], [l.top.x, l.top.z]]);
  const n = { x: 0, y: 1, z: 0 };
  const cosMax = Math.cos((16 * Math.PI) / 180);
  /** @type {number[][]} */
  const placed = [];
  lifts.forEach((l, li) => {
    if (l.bottom.y > lowest + o.baseRise) return;
    let made = 0;
    for (let k = 0; k < 40 && made < o.perStation; k++) {
      const a = hash2(li, k, 31) * Math.PI * 2, d = 32 + hash2(li, k, 32) * 70;
      const x = l.bottom.x + Math.cos(a) * d, z = l.bottom.z + Math.sin(a) * d;
      if (maskAt(hf, runs, x, z) || nearLine(x, z, lines, 18)) continue;
      if (placed.some(([px, pz]) => Math.hypot(px - x, pz - z) < 24)) continue;
      hf.normalAt(x, z, n);
      if (n.y < cosMax) continue;
      placed.push([x, z]);
      out.push(x, z, hf.heightAt(x, z), 0.85 + 0.4 * hash2(li, k, 33), Math.atan2(l.bottom.x - x, l.bottom.z - z));
      made++;
    }
  });
  return spotSet(out);
}

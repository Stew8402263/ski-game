// Grids that say what covers each 8 m cell of Snowbird: groomed runs and
// forest. Built once at load from data/snowbird/map.json, then used to tint
// the snow, place trees and keep trees off the runs. Pure maths, unit tested.

/** @typedef {import('./heightfield.js').Heightfield} Heightfield */

/**
 * Fills polygons into a grid with a scanline pass (fast for big outlines).
 * @param {Heightfield} hf grid size and position
 * @param {number[][][]} polys outlines, each [[x, z], ...]
 * @param {Uint8Array} out one byte per cell, row by row
 * @param {number} value written into covered cells
 */
export function fillPolygons(hf, polys, out, value) {
  const xs = [];
  for (const poly of polys) {
    let zLo = Infinity, zHi = -Infinity;
    for (const p of poly) { zLo = Math.min(zLo, p[1]); zHi = Math.max(zHi, p[1]); }
    const j0 = Math.max(0, Math.ceil((zLo - hf.zMin) / hf.cell));
    const j1 = Math.min(hf.nz - 1, Math.floor((zHi - hf.zMin) / hf.cell));
    for (let j = j0; j <= j1; j++) {
      const z = hf.zMin + j * hf.cell;
      xs.length = 0;
      for (let i = 0, k = poly.length - 1; i < poly.length; k = i++) {
        const [x1, z1] = poly[i], [x2, z2] = poly[k];
        if ((z1 > z) !== (z2 > z)) xs.push(x1 + ((z - z1) * (x2 - x1)) / (z2 - z1));
      }
      xs.sort((a, b) => a - b);
      for (let n = 0; n + 1 < xs.length; n += 2) {
        const i0 = Math.max(0, Math.ceil((xs[n] - hf.xMin) / hf.cell));
        const i1 = Math.min(hf.nx - 1, Math.floor((xs[n + 1] - hf.xMin) / hf.cell));
        for (let i = i0; i <= i1; i++) out[j * hf.nx + i] = value;
      }
    }
  }
}

/**
 * Marks a band of `halfWidth` metres either side of each line.
 * @param {Heightfield} hf @param {number[][][]} lines @param {number} halfWidth
 * @param {Uint8Array} out @param {number} value
 */
export function stampLines(hf, lines, halfWidth, out, value) {
  const r = Math.ceil(halfWidth / hf.cell);
  const r2 = (halfWidth / hf.cell) ** 2;
  for (const line of lines) {
    for (let k = 0; k + 1 < line.length; k++) {
      const [ax, az] = line[k], [bx, bz] = line[k + 1];
      const len = Math.hypot(bx - ax, bz - az);
      const steps = Math.max(1, Math.ceil(len / (hf.cell / 2)));
      for (let s = 0; s <= steps; s++) {
        const x = ax + ((bx - ax) * s) / steps, z = az + ((bz - az) * s) / steps;
        const ci = (x - hf.xMin) / hf.cell, cj = (z - hf.zMin) / hf.cell;
        for (let dj = -r; dj <= r; dj++) {
          const j = Math.round(cj) + dj;
          if (j < 0 || j >= hf.nz) continue;
          for (let di = -r; di <= r; di++) {
            const i = Math.round(ci) + di;
            if (i < 0 || i >= hf.nx) continue;
            if ((i - ci) ** 2 + (j - cj) ** 2 <= r2) out[j * hf.nx + i] = value;
          }
        }
      }
    }
  }
}

/**
 * Value of a mask at a world point (nearest cell).
 * @param {Heightfield} hf @param {Uint8Array} mask @param {number} x @param {number} z
 */
export function maskAt(hf, mask, x, z) {
  const i = Math.round((x - hf.xMin) / hf.cell), j = Math.round((z - hf.zMin) / hf.cell);
  if (i < 0 || j < 0 || i >= hf.nx || j >= hf.nz) return 0;
  return mask[j * hf.nx + i];
}

/**
 * A repeatable pseudo-random number 0..1 for integer coordinates.
 * @param {number} a @param {number} b @param {number} [seed]
 */
export function hash2(a, b, seed = 0) {
  let h = (a * 374761393 + b * 668265263 + seed * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/**
 * @typedef {object} TreeOptions
 * @property {number} spacing metres between candidate spots
 * @property {number} forestDensity chance of a tree in a forest area (0 to 1)
 * @property {number} openDensity chance below the tree line outside forests
 * @property {number} treeLine metres (world y) above which no trees grow
 * @property {number} maxSlopeDeg no trees on slopes steeper than this
 * @property {number} minSize
 * @property {number} maxSize
 */

/**
 * @typedef {object} TreeSet
 * @property {Float32Array} data x, z, ground y, size for each tree
 * @property {number} count
 * @property {(x: number, z: number, r: number, out: number[]) => number[]} near indexes of trees within r metres (by bucket)
 */

/**
 * Places trees: dense in forest areas, sparse elsewhere below the tree line,
 * never on runs, cliffs or under lifts.
 * @param {Heightfield} hf
 * @param {Uint8Array} runs run mask (non-zero = run)
 * @param {Uint8Array} forest forest mask
 * @param {number[][][]} keepClear lines (e.g. lifts) to keep 15 m clear of
 * @param {TreeOptions} o
 * @returns {TreeSet}
 */
export function placeTrees(hf, runs, forest, keepClear, o) {
  const out = [];
  const n = { x: 0, y: 1, z: 0 };
  const cosMax = Math.cos((o.maxSlopeDeg * Math.PI) / 180);
  const gi0 = Math.ceil(hf.xMin / o.spacing), gi1 = Math.floor(hf.xMax / o.spacing);
  const gj0 = Math.ceil(hf.zMin / o.spacing), gj1 = Math.floor(hf.zMax / o.spacing);
  for (let gj = gj0; gj <= gj1; gj++) {
    for (let gi = gi0; gi <= gi1; gi++) {
      const x = (gi + hash2(gi, gj, 1) - 0.5) * o.spacing;
      const z = (gj + hash2(gi, gj, 2) - 0.5) * o.spacing;
      if (maskAt(hf, runs, x, z)) continue;
      const density = maskAt(hf, forest, x, z) ? o.forestDensity : o.openDensity;
      if (hash2(gi, gj, 3) >= density) continue;
      const y = hf.heightAt(x, z);
      if (y > o.treeLine) continue;
      hf.normalAt(x, z, n);
      if (n.y < cosMax) continue;
      if (nearLine(x, z, keepClear, 15)) continue;
      out.push(x, z, y, o.minSize + (o.maxSize - o.minSize) * hash2(gi, gj, 4));
    }
  }
  const data = new Float32Array(out);
  const count = data.length / 4;
  // Buckets of 64 m for quick "trees near here" lookups.
  const B = 64;
  /** @type {Map<number, number[]>} */
  const buckets = new Map();
  const key = (/** @type {number} */ bi, /** @type {number} */ bj) => bi * 65536 + bj;
  for (let t = 0; t < count; t++) {
    const k = key(Math.floor(data[t * 4] / B), Math.floor(data[t * 4 + 1] / B));
    let list = buckets.get(k);
    if (!list) { list = []; buckets.set(k, list); }
    list.push(t);
  }
  return {
    data, count,
    near(x, z, r, list) {
      list.length = 0;
      const b0 = Math.floor((x - r) / B), b1 = Math.floor((x + r) / B);
      const c0 = Math.floor((z - r) / B), c1 = Math.floor((z + r) / B);
      for (let bi = b0; bi <= b1; bi++) {
        for (let bj = c0; bj <= c1; bj++) {
          const l = buckets.get(key(bi, bj));
          if (l) for (const t of l) list.push(t);
        }
      }
      return list;
    },
  };
}

/**
 * True if (x, z) is within `d` metres of any of the lines.
 * @param {number} x @param {number} z @param {number[][][]} lines @param {number} d
 */
export function nearLine(x, z, lines, d) {
  for (const line of lines) {
    for (let k = 0; k + 1 < line.length; k++) {
      const [ax, az] = line[k], [bx, bz] = line[k + 1];
      const dx = bx - ax, dz = bz - az;
      const L2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
      if (Math.hypot(x - ax - t * dx, z - az - t * dz) < d) return true;
    }
  }
  return false;
}

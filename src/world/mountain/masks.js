// Grids that say what covers each cell of the mountain (runs, forest; made by
// terrain-build.js), and the trees placed from them. Pure maths, unit tested.

/** @typedef {import('./heightfield.js').Heightfield} Heightfield */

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
 * A tree's height in metres from its size: small ones stay saplings and big
 * ones grow tall. Drawing, crashing and tree-top taps all use this.
 * @param {number} size
 * @param {{ treeHeight: number, treeHeightCurve: number }} T
 */
export function treeHeight(size, T) {
  return T.treeHeight * size ** T.treeHeightCurve;
}

/**
 * @typedef {object} TreeOptions
 * @property {number} spacing metres between candidate spots
 * @property {number} forestDensity chance of a tree in a forest area (0 to 1)
 * @property {number} clear metres to keep clear of the lift
 * @property {number} maxSlopeDeg no trees on slopes steeper than this
 * @property {number} minSize
 * @property {number} maxSize
 */

/**
 * @typedef {object} TreeSet
 * @property {Float32Array} data x, z, ground y, size for each tree
 * @property {number} count
 * @property {(x: number, z: number, r: number, out: number[]) => number[]} near indexes of trees within r metres (by bucket)
 * @property {Float32Array} [looks] only with the saved dressing: 5 numbers a tree. A tree that was there before: its old index, then zeros. A new one: −1, turn (radians), lean (0 to 1), width (× usual), kind (dressing/shapes.js)
 */

/**
 * Places trees in the forest areas, never on runs, cliffs or under the lift.
 * @param {Heightfield} hf
 * @param {Uint8Array} runs run mask (non-zero = run)
 * @param {Uint8Array} forest forest mask
 * @param {number[][][]} keepClear lines (the lift) to keep clear of
 * @param {TreeOptions} o
 * @param {{ x: number, z: number }[]} [planted] trees to put exactly here as well (the clumps in the runs)
 * @returns {TreeSet}
 */
export function placeTrees(hf, runs, forest, keepClear, o, planted = []) {
  const out = [];
  const size = (/** @type {number} */ a, /** @type {number} */ b) => o.minSize + (o.maxSize - o.minSize) * hash2(a, b, 4);
  planted.forEach((p, i) => out.push(p.x, p.z, hf.heightAt(p.x, p.z), size(i, 7919)));
  const n = { x: 0, y: 1, z: 0 };
  const cosMax = Math.cos((o.maxSlopeDeg * Math.PI) / 180);
  const gi0 = Math.ceil(hf.xMin / o.spacing), gi1 = Math.floor(hf.xMax / o.spacing);
  const gj0 = Math.ceil(hf.zMin / o.spacing), gj1 = Math.floor(hf.zMax / o.spacing);
  for (let gj = gj0; gj <= gj1; gj++) {
    for (let gi = gi0; gi <= gi1; gi++) {
      const x = (gi + hash2(gi, gj, 1) - 0.5) * o.spacing;
      const z = (gj + hash2(gi, gj, 2) - 0.5) * o.spacing;
      if (maskAt(hf, runs, x, z)) continue;
      if (!maskAt(hf, forest, x, z) || hash2(gi, gj, 3) >= o.forestDensity) continue;
      const y = hf.heightAt(x, z);
      hf.normalAt(x, z, n);
      if (n.y < cosMax) continue;
      if (nearLine(x, z, keepClear, o.clear)) continue;
      out.push(x, z, y, size(gi, gj));
    }
  }
  return treeSet(out);
}

/**
 * Trees in buckets of 64 m, for quick "trees near here" lookups.
 * @param {number[]} out flat x, z, ground y, size @returns {TreeSet}
 */
export function treeSet(out) {
  const data = new Float32Array(out);
  const count = data.length / 4;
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

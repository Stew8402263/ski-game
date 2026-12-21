// Sculpts the ground from the layout: each run is a smooth, banked groove
// with its own downhill profile; outside the runs the ground climbs through
// a band of forest or a rock wall to rough, high snow. So the edges are
// cliffs, ridges and trees, never invisible walls, and everything drains
// back to a run and on to the lodge. Pure maths, unit tested.
import { buildRunPath, pointAlong, smooth } from './run-path.js';
import { toWorld } from './layout.js';
import { hash2 } from './masks.js';

/** @typedef {import('./layout.js').Layout} Layout */
/** @typedef {import('./run-path.js').RunPath} RunPath */
/** @typedef {typeof import('../../config/tuning.js').tuning.mountain} MountainTuning */

/**
 * @typedef {object} Ground
 * @property {{ cell: number, nx: number, nz: number, xMin: number, zMin: number }} grid
 * @property {Float32Array} heights
 * @property {Uint8Array} runMask 1 = part of a run (kept clear of trees and boulders)
 * @property {Uint8Array} groomMask 1 = groomed
 * @property {Float32Array} runDir the nearest run's direction downhill, radians (from +x towards +z): the corduroy follows it
 * @property {Uint8Array} forestMask 1 = dense trees
 * @property {Float32Array} edge metres outside the nearest run (less than 0 = on it)
 * @property {Float32Array} openEdge the same, leaving out the hidden runs (the piste map keeps those secret)
 * @property {RunPath[]} paths
 * @property {{ x: number, z: number }[]} planted the trees in the clumps
 */

/**
 * How far the ground rises `e` metres outside a run's edge.
 * @param {import('./layout.js').EdgeKind} kind @param {number} e
 */
export function edgeRise(kind, e) {
  if (e <= 0) return 0;
  if (kind === 'rock') {
    // A short lip, a wall of about 55°, then high snow.
    return 14 * smooth((e + 2) / 15) - 14 * smooth(2 / 15) + 0.22 * e;
  }
  if (kind === 'bowl') {
    // A quarter-pipe: steeper the higher you ride.
    return e < 16 ? e * e / 26 : 256 / 26 + 0.3 * (e - 16);
  }
  // A bank that steepens through the trees to a rock band, then high snow.
  return 0.26 * Math.min(e, 34) + 0.004 * Math.min(e, 34) ** 2 + 13 * smooth((e - 32) / 14) + 0.2 * Math.max(0, e - 34);
}

/** Smooth repeating bumps from −1 to 1. @param {number} x @param {number} z @param {number} size metres per bump @param {number} seed */
function noise(x, z, size, seed) {
  const fx = x / size, fz = z / size, i = Math.floor(fx), j = Math.floor(fz);
  const tx = smooth(fx - i), tz = smooth(fz - j);
  const at = (/** @type {number} */ a, /** @type {number} */ b) => hash2(i + a, j + b, seed);
  const top = at(0, 0) + (at(1, 0) - at(0, 0)) * tx, low = at(0, 1) + (at(1, 1) - at(0, 1)) * tx;
  return (top + (low - top) * tz) * 2 - 1;
}

/**
 * Where a point is beside one run: how far from its middle, on which side,
 * and the run's height, width, banking and direction there.
 * @param {RunPath} p @param {number} x @param {number} z
 * @param {{ d: number, side: number, h: number, w: number, bank: number, s: number, dir: number }} out
 */
export function besideRun(p, x, z, out) {
  let best = Infinity, k = 0;
  for (let i = 0; i < p.count; i++) {
    const a = x - p.x[i], b = z - p.z[i], d = a * a + b * b;
    if (d < best) { best = d; k = i; }
  }
  // Slide along the line to the exact nearest point.
  const step = p.length / (p.count - 1);
  let t = ((x - p.x[k]) * p.dx[k] + (z - p.z[k]) * p.dz[k]) / step;
  t = Math.max(-0.5, Math.min(0.5, t));
  const f = Math.max(0, Math.min(p.count - 1.0001, k + t)), i = Math.floor(f), u = f - i;
  const mix = (/** @type {Float64Array} */ a) => a[i] + (a[i + 1] - a[i]) * u;
  const cx = x - mix(p.x), cz = z - mix(p.z);
  out.d = Math.hypot(cx, cz);
  out.side = -mix(p.dz) * cx + mix(p.dx) * cz;
  out.h = mix(p.h); out.w = mix(p.w); out.bank = mix(p.bank); out.s = f * step;
  out.dir = Math.atan2(p.dz[k], p.dx[k]);
  return out;
}

/**
 * Raises any dip until water would run out of it: from every grid point there
 * is a way down to the lodge dropping at least `slope` metres per metre.
 * @param {{ nx: number, nz: number, cell: number }} g @param {Float32Array} h changed in place
 * @param {number} start index of the lowest spot @param {number} slope
 * @returns {number} how many points were raised by more than 0.5 m
 */
export function drainTo(g, h, start, slope) {
  const { nx, nz, cell } = g, n = nx * nz;
  const done = new Uint8Array(n);
  /** @type {number[]} */ const heap = [];
  /** @type {Float32Array} */ const key = new Float32Array(n);
  const push = (/** @type {number} */ k) => {
    let i = heap.push(k) - 1;
    while (i > 0) {
      const q = (i - 1) >> 1;
      if (key[heap[q]] <= key[k]) break;
      heap[i] = heap[q]; i = q;
    }
    heap[i] = k;
  };
  const pop = () => {
    const top = heap[0], last = /** @type {number} */ (heap.pop());
    if (heap.length) {
      let i = 0;
      for (;;) {
        let c = i * 2 + 1;
        if (c >= heap.length) break;
        if (c + 1 < heap.length && key[heap[c + 1]] < key[heap[c]]) c++;
        if (key[heap[c]] >= key[last]) break;
        heap[i] = heap[c]; i = c;
      }
      heap[i] = last;
    }
    return top;
  };
  let raised = 0;
  done[start] = 1; key[start] = h[start]; push(start);
  while (heap.length) {
    const k = pop(), i = k % nx, j = (k - i) / nx;
    for (let b = -1; b <= 1; b++) {
      for (let a = -1; a <= 1; a++) {
        const ii = i + a, jj = j + b;
        if ((!a && !b) || ii < 0 || jj < 0 || ii >= nx || jj >= nz) continue;
        const m = jj * nx + ii;
        if (done[m]) continue;
        done[m] = 1;
        const need = h[k] + slope * cell * (a && b ? Math.SQRT2 : 1);
        if (h[m] < need) { if (need - h[m] > 0.5) raised++; h[m] = need; }
        key[m] = h[m];
        push(m);
      }
    }
  }
  return raised;
}

/**
 * Where the trees stand in every clump in the runs: a staggered line, so each clump is solid to look at.
 * @param {RunPath[]} paths @param {number} gap metres between trees along the clump
 * @returns {{ x: number, z: number }[]}
 */
export function islandTrees(paths, gap) {
  const out = [];
  for (const p of paths) {
    for (const o of p.def.islands || []) {
      const n = Math.max(2, Math.round(o.length / gap)), side = o.width / 4;
      const mid = pointAlong(p, o.along, o.offset);
      for (let i = 0; i < n; i++) {
        const jitter = hash2(i, Math.round(o.along), 31) - 0.5;
        const a = ((i + 0.5) / n - 0.5) * o.length + jitter * gap * 0.4;
        const b = (i % 2 ? side : -side) * (1 + jitter * 0.6);
        out.push({ x: mid.x + mid.dx * a - mid.dz * b, z: mid.z + mid.dz * a + mid.dx * b });
      }
    }
  }
  return out;
}

/**
 * @param {Layout} L
 * @param {MountainTuning} T
 * @returns {Ground}
 */
export function buildGround(L, T) {
  const cell = T.gridCell;
  const nx = Math.round((L.bounds.right - L.bounds.left) / cell) + 1;
  const nz = Math.round((L.bounds.bottom - L.bounds.top) / cell) + 1;
  const grid = { cell, nx, nz, xMin: -L.bounds.right, zMin: -L.bounds.bottom };
  const heights = new Float32Array(nx * nz), edge = new Float32Array(nx * nz), openEdge = new Float32Array(nx * nz);
  const runMask = new Uint8Array(nx * nz), groomMask = new Uint8Array(nx * nz), forestMask = new Uint8Array(nx * nz);
  const runDir = new Float32Array(nx * nz);
  const paths = L.runs.map((r) => buildRunPath(r, { bankPerCurve: T.bankPerCurve, bankMax: T.bankMax }));
  const peaks = L.peaks.map((p) => ({ ...toWorld(p.at), height: p.height, radius: p.radius }));
  const islands = paths.flatMap((p) => (p.def.islands || []).map((o) => ({ ...pointAlong(p, o.along, o.offset), half: o.length / 2, wide: o.width / 2 })));
  const at = paths.map(() => ({ d: 0, side: 0, h: 0, w: 1, bank: 0, s: 0, dir: 0 }));

  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const x = grid.xMin + i * cell, z = grid.zMin + j * cell, k = j * nx + i;
      let sum = 0, weights = 0, rise = Infinity, outside = Infinity, open = Infinity, forest = false, near = Infinity;
      for (let r = 0; r < paths.length; r++) {
        const b = besideRun(paths[r], x, z, at[r]);
        const e = b.d - b.w, rr = b.d / b.w;
        // Nearby runs blend smoothly; a run far away hardly counts.
        const weight = 1 / (0.2 + rr ** 8);
        const lean = Math.max(-b.w, Math.min(b.w, b.side)) * b.bank;
        sum += weight * (b.h + lean); weights += weight;
        const up = edgeRise(paths[r].def.edge, e);
        rise = Math.min(rise, up);
        outside = Math.min(outside, e);
        if (paths[r].def.kind !== 'hidden') open = Math.min(open, e);
        if (rr < near) { near = rr; runDir[k] = b.dir; }
        if (e <= 0) { runMask[k] = 1; if (paths[r].def.groomed) groomMask[k] = 1; }
        if (e > T.treeGap && e < T.treeBand && paths[r].def.edge !== 'rock') forest = true;
        if (e > T.treeGap + 14 && e < T.treeBand + 24 && paths[r].def.edge === 'rock') forest = true;
      }
      let h = sum / weights + rise;
      // Rough ground and peaks, only outside the runs.
      const wild = smooth((outside - 4) / 30);
      if (wild > 0) {
        h += wild * (T.roughness * (0.7 * noise(x, z, 46, 5) + 0.3 * noise(x, z, 17, 6)));
        // Ridges and gullies, growing with distance from the runs.
        h += smooth((outside - 30) / 70) * T.ridgeHeight * (1 - 2 * Math.abs(noise(x, z, T.ridgeSize, 9)));
        for (const p of peaks) h += wild * p.height * Math.exp(-(((x - p.x) ** 2 + (z - p.z) ** 2) / p.radius ** 2));
      }
      heights[k] = h;
      edge[k] = outside;
      openEdge[k] = open;
      if (forest && !runMask[k] && outside > T.treeGap * 0.5) forestMask[k] = 1;
      // Tree islands stand in the run (islandTrees plants them), on snow that isn't part of it.
      for (const o of islands) {
        const along = (x - o.x) * o.dx + (z - o.z) * o.dz, across = -o.dz * (x - o.x) + o.dx * (z - o.z);
        if ((along / o.half) ** 2 + (across / o.wide) ** 2 < 1) runMask[k] = 0;
      }
    }
  }
  // Whatever the grid's rounding, the snow under a clump's trees isn't run.
  const planted = islandTrees(paths, T.islandTreeGap);
  for (const p of planted) runMask[Math.round((p.z - grid.zMin) / cell) * nx + Math.round((p.x - grid.xMin) / cell)] = 0;
  const base = toWorld(L.gondola.bottom);
  const start = Math.round((base.z - grid.zMin) / cell) * nx + Math.round((base.x - grid.xMin) / cell);
  drainTo(grid, heights, start, T.drainSlope);
  return { grid, heights, runMask, groomMask, runDir, forestMask, edge, openEdge, paths, planted };
}

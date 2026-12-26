// Looks over the finished mountain before anything is placed: how steep, snowy
// and high every spot is, where a skier can get to off the runs, and how far
// the nearest tree is. Everything is on the ground's own 4 m grid.
import { blur, sampleGrid } from '../grid.mjs';

/** @typedef {ReturnType<typeof import('../../../src/world/mountain/mountain-build.js').buildMountain>} Mountain */
/** @typedef {import('../grid.mjs').Grid} Grid */

/**
 * @typedef {object} Survey
 * @property {Grid} grid
 * @property {Float32Array} high metres above the lodge
 * @property {Float32Array} steep slope, degrees
 * @property {Float32Array} snow snow depth, metres
 * @property {Float32Array} hollow above 0 in a dip or gully, below 0 on a ridge (metres)
 * @property {Float32Array} fixed the protected mask
 * @property {Uint8Array} run 1 = on a run
 * @property {Float32Array} edge metres outside the nearest run
 * @property {number[]} standing x, z, size of every tree that has to stay (the ones in protected ground)
 * @property {(x: number, z: number) => number} slopeAt exact slope at a spot, degrees
 * @property {(x: number, z: number) => number} at index of the nearest grid point
 */

/** @param {Mountain} M built without a dressing @returns {Survey} */
export function surveyMountain(M) {
  const { hf } = M, grid = { cell: hf.cell, nx: hf.nx, nz: hf.nz, xMin: hf.xMin, zMin: hf.zMin };
  const n = { x: 0, y: 1, z: 0 };
  const high = sampleGrid(grid, hf.heightAt), soft = blur(grid, high, 14);
  const slopeAt = (/** @type {number} */ x, /** @type {number} */ z) => (Math.acos(hf.normalAt(x, z, n).y) * 180) / Math.PI;
  const steep = blur(grid, sampleGrid(grid, slopeAt), 3);
  const D = M.terrainData;
  const snow = D ? sampleGrid(grid, (x, z) => D.snow[Math.round((z - grid.zMin) / D.grid.cell) * D.grid.nx + Math.round((x - grid.xMin) / D.grid.cell)]) : new Float32Array(high.length).fill(1);
  const fixed = sampleGrid(grid, M.protectedAt);
  /** @type {number[]} */ const standing = [];
  for (let t = 0; t < M.trees.count; t++) {
    const x = M.trees.data[t * 4], z = M.trees.data[t * 4 + 1];
    if (M.protectedAt(x, z) > 0) standing.push(x, z, M.trees.data[t * 4 + 3]);
  }
  return {
    grid, high, steep, snow: blur(grid, snow, 5), hollow: high.map((h, k) => soft[k] - h), fixed,
    run: M.ground.runMask, edge: M.ground.edge, standing, slopeAt,
    at: (x, z) => Math.max(0, Math.min(grid.nz - 1, Math.round((z - grid.zMin) / grid.cell))) * grid.nx + Math.max(0, Math.min(grid.nx - 1, Math.round((x - grid.xMin) / grid.cell))),
  };
}

/**
 * How far any spot is from the nearest thing, up to `most` metres (on a 1 m grid).
 * @param {Grid} g @param {number[][]} things [x, z, radius] each @param {number} most
 * @returns {(x: number, z: number) => number}
 */
export function roomAround(g, things, most) {
  const nx = Math.round((g.nx - 1) * g.cell) + 1, nz = Math.round((g.nz - 1) * g.cell) + 1, out = new Float32Array(nx * nz).fill(most);
  for (const [x, z, radius] of things) {
    const r = Math.ceil(most + radius), ci = Math.round(x - g.xMin), cj = Math.round(z - g.zMin);
    for (let j = Math.max(0, cj - r); j <= Math.min(nz - 1, cj + r); j++) {
      for (let i = Math.max(0, ci - r); i <= Math.min(nx - 1, ci + r); i++) {
        const d = Math.hypot(g.xMin + i - x, g.zMin + j - z) - radius, k = j * nx + i;
        if (d < out[k]) out[k] = d;
      }
    }
  }
  return (x, z) => out[Math.max(0, Math.min(nz - 1, Math.round(z - g.zMin))) * nx + Math.max(0, Math.min(nx - 1, Math.round(x - g.xMin)))];
}

/**
 * True if a straight step between two grid points stays `gap` metres clear.
 * @param {Grid} g @param {(x: number, z: number) => number} room @param {number} k @param {number} m @param {number} gap
 */
export function clearStep(g, room, k, m, gap) {
  const x0 = g.xMin + (k % g.nx) * g.cell, z0 = g.zMin + Math.floor(k / g.nx) * g.cell, x1 = g.xMin + (m % g.nx) * g.cell, z1 = g.zMin + Math.floor(m / g.nx) * g.cell;
  const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 1.5));
  for (let i = 0; i <= n; i++) if (room(x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n) < gap) return false;
  return true;
}

/** Steps to neighbours up to a knight's move away: across, down, metres. */
const STEPS = /** @type {number[][]} */ ([]);
for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) if ((a || b) && !(a % 2 === 0 && b % 2 === 0)) STEPS.push([a, b, Math.hypot(a, b)]);
export { STEPS };

/**
 * Where a skier leaving the runs at a normal speed can get to, by the energy
 * they have left: gravity gives and takes, snow and air slow them.
 * @param {Survey} S
 * @param {{ speed: number, topSpeed: number, least: number, friction: number, drag: number, gravity: number }} o speeds in m/s; `least` = the slowest that still gets over a rise
 * @param {(from: number, to: number) => boolean} [open] false if something is in the way of a step
 * @returns {{ energy: Float32Array, from: Int32Array }} energy per kilo (−1 = can't get there) and the point each was reached from
 */
export function reachFromRuns(S, o, open = () => true) {
  const { nx, nz, cell } = S.grid, n = nx * nz;
  const energy = new Float32Array(n).fill(-1), from = new Int32Array(n).fill(-1);
  /** @type {number[]} */ let wave = [];
  for (let k = 0; k < n; k++) if (S.run[k]) { energy[k] = o.speed ** 2 / 2; wave.push(k); }
  while (wave.length) {
    /** @type {Set<number>} */ const next = new Set();
    for (const k of wave) {
      const i = k % nx, j = (k - i) / nx;
      for (const [a, b, far] of STEPS) {
        const ii = i + a, jj = j + b, m = jj * nx + ii;
        if (ii < 3 || jj < 3 || ii >= nx - 3 || jj >= nz - 3 || S.run[m] ) continue;
        const d = far * cell, rise = S.high[m] - S.high[k];
        if (Math.abs(rise / d) > 1.5) continue;
        const e = Math.min(o.topSpeed ** 2 / 2, energy[k] - o.gravity * rise - o.friction * o.gravity * d - 2 * o.drag * energy[k] * Math.hypot(d, rise));
        if (e < o.least ** 2 / 2 || e <= energy[m] + 0.5 || !open(k, m)) continue;
        energy[m] = e; from[m] = k; next.add(m);
      }
    }
    wave = [...next];
  }
  return { energy, from };
}

// Small tools for grids of heights: random numbers from a seed, smooth bumpy
// noise, blurring, and moving a grid between spacings. Pure maths.
import { createHeightfield } from '../../src/world/mountain/heightfield.js';
import { hash2 } from '../../src/world/mountain/masks.js';

/** @typedef {import('../../src/world/mountain/heightfield.js').Grid} Grid */

/** A repeatable stream of random numbers from 0 to 1. @param {number} seed */
export function randomFrom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 0 below 0, 1 above 1, a smooth S between. @param {number} t */
export const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/**
 * Smooth bumps from about −1 to 1, with slopes (not heights) picked at random
 * at each corner, so no blocky look. @param {number} x @param {number} z in bumps, not metres @param {number} seed
 */
export function bumps(x, z, seed) {
  const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j;
  const corner = (/** @type {number} */ a, /** @type {number} */ b) => {
    const turn = hash2(i + a, j + b, seed) * Math.PI * 2;
    return Math.cos(turn) * (u - a) + Math.sin(turn) * (v - b);
  };
  const s = u * u * u * (u * (u * 6 - 15) + 10), t = v * v * v * (v * (v * 6 - 15) + 10);
  const top = corner(0, 0) + (corner(1, 0) - corner(0, 0)) * s, low = corner(0, 1) + (corner(1, 1) - corner(0, 1)) * s;
  return (top + (low - top) * t) * 1.5;
}

/** Bumps on bumps: each layer half the size and height. @param {number} x @param {number} z @param {number} seed @param {number} layers */
export function roughBumps(x, z, seed, layers) {
  let sum = 0, size = 1, high = 0.5;
  // Each layer is also turned, so the layers' grids never line up.
  for (let n = 0; n < layers; n++, size *= 2.03, high *= 0.5) {
    const c = Math.cos(n * 1.1), s = Math.sin(n * 1.1);
    sum += high * bumps((c * x - s * z) * size, (s * x + c * z) * size, seed + n * 17);
  }
  return sum;
}

/**
 * The same corner and size with points `cell` apart.
 * @param {Grid} g @param {number} cell @returns {Grid}
 */
export function regrid(g, cell) {
  return { cell, nx: Math.round(((g.nx - 1) * g.cell) / cell) + 1, nz: Math.round(((g.nz - 1) * g.cell) / cell) + 1, xMin: g.xMin, zMin: g.zMin };
}

/** Fills a grid from a function of the world position. @param {Grid} g @param {(x: number, z: number) => number} f */
export function sampleGrid(g, f) {
  const out = new Float32Array(g.nx * g.nz);
  for (let j = 0; j < g.nz; j++) for (let i = 0; i < g.nx; i++) out[j * g.nx + i] = f(g.xMin + i * g.cell, g.zMin + j * g.cell);
  return out;
}

/** A finer grid through the same points, along smooth curves. @param {Grid} from @param {Float32Array} a @param {Grid} to */
export function refine(from, a, to) {
  return sampleGrid(to, createHeightfield(from, a).heightAt);
}

/**
 * A coarser grid, each point an average of its surroundings, so fine detail
 * is smoothed away rather than turned into random spikes.
 * @param {Grid} from @param {Float32Array} a @param {Grid} to @param {number} soft metres of blur
 */
export function coarsen(from, a, to, soft) {
  const smooth = blur(from, a, soft), skip = Math.round(to.cell / from.cell), out = new Float32Array(to.nx * to.nz);
  for (let j = 0; j < to.nz; j++) for (let i = 0; i < to.nx; i++) out[j * to.nx + i] = smooth[j * skip * from.nx + i * skip];
  return out;
}

/** Soft blur (Gaussian). @param {Grid} g @param {Float32Array} a @param {number} soft metres @returns {Float32Array} a new grid */
export function blur(g, a, soft) {
  const { nx, nz } = g, s = soft / g.cell, r = Math.max(1, Math.ceil(s * 2.6));
  const w = new Float64Array(r + 1);
  let total = 0;
  for (let k = 0; k <= r; k++) { w[k] = Math.exp(-0.5 * (k / s) ** 2); total += k ? 2 * w[k] : w[k]; }
  for (let k = 0; k <= r; k++) w[k] /= total;
  const mid = new Float32Array(a.length), out = new Float32Array(a.length);
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      let v = a[j * nx + i] * w[0];
      for (let k = 1; k <= r; k++) v += w[k] * (a[j * nx + Math.max(0, i - k)] + a[j * nx + Math.min(nx - 1, i + k)]);
      mid[j * nx + i] = v;
    }
  }
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      let v = mid[j * nx + i] * w[0];
      for (let k = 1; k <= r; k++) v += w[k] * (mid[Math.max(0, j - k) * nx + i] + mid[Math.min(nz - 1, j + k) * nx + i]);
      out[j * nx + i] = v;
    }
  }
  return out;
}

/** How steep each point is, rise per metre. @param {Grid} g @param {Float32Array} h */
export function steepness(g, h) {
  const { nx, nz, cell } = g, out = new Float32Array(h.length);
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const a = Math.max(0, i - 1), b = Math.min(nx - 1, i + 1), c = Math.max(0, j - 1), d = Math.min(nz - 1, j + 1);
      out[j * nx + i] = Math.hypot((h[j * nx + b] - h[j * nx + a]) / ((b - a) * cell), (h[d * nx + i] - h[c * nx + i]) / ((d - c) * cell));
    }
  }
  return out;
}

/** The value a share `q` of a grid's points are below. @param {Float32Array} a @param {number} q 0 to 1 */
export function quantile(a, q) {
  const s = Float32Array.from(a).sort();
  return s[Math.min(s.length - 1, Math.floor(q * s.length))];
}

/**
 * Metres from each point to the nearest protected one (close enough: it
 * counts along the grid and its diagonals).
 * @param {Grid} g @param {Float32Array} fixed 1 or more = protected
 */
export function distanceTo(g, fixed) {
  const { nx, nz, cell } = g, d = Float32Array.from(fixed, (v) => (v >= 1 ? 0 : 1e6)), slant = cell * Math.SQRT2;
  const at = (/** @type {number} */ i, /** @type {number} */ j) => (i < 0 || j < 0 || i >= nx || j >= nz ? 1e6 : d[j * nx + i]);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) d[j * nx + i] = Math.min(d[j * nx + i], at(i - 1, j) + cell, at(i, j - 1) + cell, at(i - 1, j - 1) + slant, at(i + 1, j - 1) + slant);
  for (let j = nz - 1; j >= 0; j--) for (let i = nx - 1; i >= 0; i--) d[j * nx + i] = Math.min(d[j * nx + i], at(i + 1, j) + cell, at(i, j + 1) + cell, at(i + 1, j + 1) + slant, at(i - 1, j + 1) + slant);
  return d;
}

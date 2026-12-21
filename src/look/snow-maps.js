// Snow relief for the matched look, drawn in code (no image files): the
// slopes of wind ripples and fine wind streaks over one repeating tile, and the
// cross-section of a ski groove. Pure functions, so they're tested.

/**
 * Repeating smooth noise, 0..1, on a lattice of `cells` × `cellsY` over the
 * unit square (so it tiles when x and y wrap at 1). Fewer cells across
 * than down stretches it into streaks.
 * @param {number} cells @param {number} seed @param {number} [cellsY]
 * @returns {(x: number, y: number) => number}
 */
export function tileNoise(cells, seed, cellsY = cells) {
  const lat = new Float32Array(cells * cellsY);
  let s = Math.max(1, Math.floor(seed)) % 2147483647;
  for (let i = 0; i < lat.length; i++) {
    s = (s * 16807) % 2147483647;
    lat[i] = s / 2147483647;
  }
  return (x, y) => {
    const fx = x * cells, fy = y * cellsY;
    const x0 = Math.floor(fx), y0 = Math.floor(fy);
    const tx = fx - x0, ty = fy - y0;
    const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
    const i0 = ((x0 % cells) + cells) % cells, i1 = (i0 + 1) % cells;
    const j0 = ((y0 % cellsY) + cellsY) % cellsY, j1 = (j0 + 1) % cellsY;
    const a = lat[j0 * cells + i0] + (lat[j0 * cells + i1] - lat[j0 * cells + i0]) * sx;
    const b = lat[j1 * cells + i0] + (lat[j1 * cells + i1] - lat[j1 * cells + i0]) * sx;
    return a + (b - a) * sy;
  };
}

/** @param {number} a @param {number} b @param {number} x */
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** A wind ripple's cross-section: a gentle rise and a steeper drop. @param {number} p phase */
const crest = (p) => Math.sin(p) + 0.15 * Math.sin(2 * p);

/**
 * Heights over one tile on a `size` × `size` grid, wrapping at the edges.
 * Ripples: two sets of wavy crests whose wave counts fit the tile, broken
 * into short worm-like pieces, stronger in patches. Streaks: fine, long
 * wind marks running across the tile. Both are about ±1 high; the sliders
 * set the real depth.
 * @param {number} size
 * @returns {{ ripple: Float32Array, streak: Float32Array }}
 */
export function reliefHeights(size) {
  const warpA = tileNoise(5, 11), warpB = tileNoise(11, 23), pieces = tileNoise(19, 37), patch = tileNoise(4, 41);
  const longA = tileNoise(8, 53, 40), longB = tileNoise(16, 67, 80);
  const ripple = new Float32Array(size * size), streak = new Float32Array(size * size);
  const TAU = Math.PI * 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size, i = y * size + x;
      const warp = 14 * (warpA(u, v) - 0.5) + 5 * (warpB(u, v) - 0.5);
      const broken = smooth(0.3, 0.7, pieces(u, v));
      const main = crest(TAU * (9 * u - 9 * v) + warp);
      const cross = crest(TAU * (4 * u + 11 * v) + 0.7 * warp);
      ripple[i] = (main * (0.35 + 0.65 * broken) + 0.45 * cross * (1 - broken)) * (0.6 + 0.4 * patch(u, v));
      streak[i] = 1.3 * (longA(u, v) - 0.5) + 0.7 * (longB(u, v) - 0.5);
    }
  }
  return { ripple, streak };
}

/**
 * Slopes of two height grids packed in one RGBA texture: ripples in red and
 * green (across and down), streaks in blue and alpha. Each pair is scaled so
 * its steepest slope fills the byte; `rippleMax` and `streakMax` give the
 * real slope at full scale, per unit of height and per tile.
 * @param {{ ripple: Float32Array, streak: Float32Array }} h
 * @param {number} size
 */
export function packSlopes(h, size) {
  const n = size * size;
  const sl = new Float32Array(n * 4);
  /** @param {Float32Array} g @param {number} c channel */
  const slopes = (g, c) => {
    let max = 1e-9;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = y * size + x;
        // Central differences, in height per tile (the shader divides by the tile size).
        const dx = (g[y * size + ((x + 1) % size)] - g[y * size + ((x + size - 1) % size)]) * size / 2;
        const dy = (g[((y + 1) % size) * size + x] - g[((y + size - 1) % size) * size + x]) * size / 2;
        sl[i * 4 + c] = dx;
        sl[i * 4 + c + 1] = dy;
        max = Math.max(max, Math.abs(dx), Math.abs(dy));
      }
    }
    return max;
  };
  const rippleMax = slopes(h.ripple, 0), streakMax = slopes(h.streak, 2);
  const data = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < 4; c++) {
      const v = sl[i * 4 + c] / (c < 2 ? rippleMax : streakMax);
      data[i * 4 + c] = Math.round(127.5 + 127.5 * v);
    }
  }
  return { data, rippleMax, streakMax };
}

/**
 * One ski groove's cross-section as a row of normal-map texels, left edge
 * to right edge: a V-shaped trough with a rounded bottom whose walls flatten
 * out at both edges, so the track melts into the snow. Stored as the
 * normal's direction for walls of slope 1 (per half-width); the material's
 * normal scale sets the real steepness. The sun lights one wall and leaves
 * the other dark, as in GMA's old track.
 * @param {number} n texels across
 * @returns {Uint8Array} RGBA
 */
export function grooveNormals(n) {
  const out = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    const s = ((i + 0.5) / n) * 2 - 1;
    // Height falls towards the middle: slope −1 on the left wall, +1 on the right.
    const d = Math.sign(s) * smooth(0, 0.2, Math.abs(s)) * (1 - smooth(0.8, 1, Math.abs(s)));
    const len = Math.hypot(d, 1);
    out.set([Math.round(127.5 - 127.5 * (d / len)), 128, Math.round(127.5 + 127.5 / len), 255], i * 4);
  }
  return out;
}

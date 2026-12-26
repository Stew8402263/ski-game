// The patterns inside the snow and rock types, drawn in code once at start-up:
// chiselled rock, and soft powder pillows with cloudy patches and fallen
// needles. Both tiles repeat without a seam. Pure functions, so they're tested.
import { tileNoise } from '../snow-maps.js';

/** Texels across each tile. */
export const LAYER_SIZE = 256;

const smooth = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** A repeatable random number source, 0..1. @param {number} seed */
function random(seed) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** Spreads values evenly over 0..1, keeping their order, so "above 0.7" always covers 30%. @param {Float32Array} v */
export function evenOut(v) {
  const BINS = 2048, count = new Uint32Array(BINS + 1);
  let lo = Infinity, hi = -Infinity;
  for (const x of v) { if (x < lo) lo = x; if (x > hi) hi = x; }
  const k = (BINS - 1) / (hi - lo || 1);
  for (const x of v) count[Math.floor((x - lo) * k) + 1]++;
  for (let i = 1; i <= BINS; i++) count[i] += count[i - 1];
  for (let i = 0; i < v.length; i++) {
    const f = (v[i] - lo) * k, b = Math.floor(f), t = f - b;
    v[i] = (count[b] * (1 - t) + count[b + 1] * t) / v.length;
  }
  return v;
}

/** Central differences across a repeating tile, per tile. @param {Float32Array} h @param {number} n */
function slopes(h, n) {
  const x = new Float32Array(n * n), y = new Float32Array(n * n), m = n - 1;
  let max = 1e-9;
  for (let j = 0, k = 0; j < n; j++) {
    for (let i = 0; i < n; i++, k++) {
      x[k] = (h[j * n + ((i + 1) & m)] - h[j * n + ((i - 1) & m)]) * n / 2;
      y[k] = (h[((j + 1) & m) * n + i] - h[((j - 1) & m) * n + i]) * n / 2;
      max = Math.max(max, Math.abs(x[k]), Math.abs(y[k]));
    }
  }
  return { x, y, max };
}

/** Averages each texel with its neighbours, so edges between slabs aren't in steps. @param {Float32Array} v @param {number} n */
function soften(v, n) {
  const out = new Float32Array(v.length), m = n - 1;
  for (let j = 0, k = 0; j < n; j++) {
    const a = ((j - 1) & m) * n, b = j * n, c = ((j + 1) & m) * n;
    for (let i = 0; i < n; i++, k++) {
      const l = (i - 1) & m, r = (i + 1) & m;
      out[k] = (v[a + l] + v[a + r] + v[c + l] + v[c + r] + 2 * (v[a + i] + v[c + i] + v[b + l] + v[b + r]) + 4 * v[b + i]) / 16;
    }
  }
  return out;
}

const byte = (/** @type {number} */ v) => Math.max(0, Math.min(255, Math.round(v * 255)));

/**
 * Flat, tilted slabs with straight edges that butt against each other, wider
 * than they're tall. Each leans back at its top, which makes a ledge.
 * @param {number} n texels @param {number} across @param {number} down slabs across and down @param {number} seed
 * @returns {Record<'h' | 'ledge' | 'tone' | 'sx' | 'sy', Float32Array>} how far each spot sticks out, how much it is a ledge 0..1, its slab's own shade 0..1, and its slab's slope along x and y
 */
function slabs(n, across, down, seed) {
  const r = random(seed), cells = Array.from({ length: across * down }, () => ({
    x: 0.15 + 0.7 * r(), y: 0.15 + 0.7 * r(), out: r() * 0.55, lx: (r() - 0.5) * 1.7, ly: (r() - 0.4) * 1.3, tone: r(), skew: (r() - 0.5) * 1.1, top: 0.05 + 0.3 * r(),
  }));
  const warpX = tileNoise(across * 2, seed + 5), warpY = tileNoise(down * 2, seed + 9);
  const [h, ledge, tone, sx, sy] = Array.from({ length: 5 }, () => new Float32Array(n * n));
  for (let j = 0, k = 0; j < n; j++) {
    for (let i = 0; i < n; i++, k++) {
      const u = i / n, v = j / n;
      const x = u * across + (warpX(u, v) - 0.5) * 0.16, y = v * down + (warpY(u, v) - 0.5) * 0.16;
      const cx = Math.floor(x), cy = Math.floor(y);
      let best = -9, on = cells[0], bx = 0, by = 0, plane = 0;
      for (let b = -1; b <= 1; b++) {
        for (let a = -1; a <= 1; a++) {
          const c = cells[((cy + b + down) % down) * across + ((cx + a + across) % across)];
          const dx = x - cx - a - c.x, dy = y - cy - b - c.y;
          const flat = c.out + c.lx * dx + c.ly * dy, out = flat - 1.1 * (dx * dx + dy * dy);
          if (out <= best) continue;
          best = out; on = c; bx = dx; by = dy; plane = flat;
        }
      }
      tone[k] = on.tone;
      ledge[k] = smooth(on.top, on.top + 0.3, by + on.skew * bx);
      sx[k] = on.lx * across; sy[k] = on.ly * down - 5 * ledge[k];
      h[k] = 0.7 * plane + 0.3 * best - 0.3 * ledge[k];
    }
  }
  return { h, ledge, tone, sx, sy };
}

/**
 * Rock seen from the side (x along the wall, y up): big slabs with smaller
 * ones on them. Red: how early the rock breaks through the snow, spread
 * evenly over 0..1 (ledges facing up keep their snow longest). Green and
 * blue: its slopes along x and y. Alpha: its shade.
 * @param {number} [n]
 */
export function rockLayer(n = LAYER_SIZE) {
  const big = slabs(n, 3, 6, 7), small = slabs(n, 7, 14, 19), grain = tileNoise(40, 3);
  const [h, out, x, y, shade] = Array.from({ length: 5 }, () => new Float32Array(n * n)), data = new Uint8Array(n * n * 4);
  for (let k = 0; k < h.length; k++) h[k] = big.h[k] + 0.24 * small.h[k];
  const s = slopes(h, n), top = 9;
  const within = (/** @type {number} */ v, /** @type {number} */ most) => Math.max(-most, Math.min(most, v));
  for (let k = 0; k < h.length; k++) {
    out[k] = h[k] - 0.5 * big.ledge[k] - 0.15 * small.ledge[k] + 0.15 * within(s.y[k] / 8, 1);
    // Flat facets, each catching the light its own way, with only a little of the steps between them.
    const sx = big.sx[k] + 0.3 * small.sx[k], sy = big.sy[k] + 0.3 * small.sy[k];
    x[k] = sx + within(s.x[k] - sx, 2.5); y[k] = sy + within(s.y[k] - sy, 2.5);
    shade[k] = 0.5 * big.tone[k] + 0.3 * small.tone[k] + 0.2 * grain((k % n) / n, Math.floor(k / n) / n);
  }
  evenOut(out);
  const soft = [out, x, y, shade].map((v) => soften(v, n));
  for (let k = 0; k < h.length; k++) {
    data.set([byte(soft[0][k]), byte(0.5 + 0.5 * soft[1][k] / top), byte(0.5 + 0.5 * soft[2][k] / top), byte(soft[3][k])], k * 4);
  }
  return { data, slopeMax: top };
}

/**
 * Snow seen from above. Red and green: slopes of soft, round pillows. Blue:
 * cloudy patches, spread evenly over 0..1. Alpha: fallen needles and bits of bark.
 * @param {number} [n]
 */
export function snowLayer(n = LAYER_SIZE) {
  const p1 = tileNoise(6, 101), p2 = tileNoise(11, 103), c1 = tileNoise(4, 107), c2 = tileNoise(9, 109), c3 = tileNoise(21, 113), c4 = tileNoise(47, 127);
  const h = new Float32Array(n * n), cloud = new Float32Array(n * n), needles = new Float32Array(n * n);
  for (let j = 0, k = 0; j < n; j++) {
    for (let i = 0; i < n; i++, k++) {
      const u = i / n, v = j / n, a = p1(u, v), b = p2(v, u);
      // Rounded on top, tighter in the dips between.
      h[k] = (1 - (1 - a) ** 2) * 0.72 + (1 - (1 - b) ** 2) * 0.28;
      cloud[k] = c1(u, v) + 0.55 * c2(u, v) + 0.3 * c3(u, v) + 0.16 * c4(u, v);
    }
  }
  evenOut(cloud);
  const r = random(131);
  for (let q = 0; q < 420; q++) {
    const x0 = r() * n, y0 = r() * n;
    // Most lie in the cloudy patches.
    if (r() > 0.15 + 0.85 * cloud[Math.floor(y0) * n + Math.floor(x0)] ** 2) continue;
    const turn = r() * Math.PI, long = 3 + r() * 8, dark = 0.55 + 0.45 * r();
    for (let t = -long / 2; t <= long / 2; t += 0.5) {
      const x = x0 + Math.cos(turn) * t, y = y0 + Math.sin(turn) * t, i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
      for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) {
        const k = ((j + b) & (n - 1)) * n + ((i + a) & (n - 1));
        needles[k] = Math.max(needles[k], dark * (a ? fx : 1 - fx) * (b ? fy : 1 - fy) * 1.5);
      }
    }
  }
  const s = slopes(h, n), data = new Uint8Array(n * n * 4);
  for (let k = 0; k < h.length; k++) data.set([byte(0.5 + 0.5 * s.x[k] / s.max), byte(0.5 + 0.5 * s.y[k] / s.max), byte(cloud[k]), byte(needles[k])], k * 4);
  return { data, slopeMax: s.max };
}

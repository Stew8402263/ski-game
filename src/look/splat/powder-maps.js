// The patterns of soft powder ("Powder snow"), drawn in code: broken wind
// ripples with a fine crust, broad soft mounds, and clumps of fallen needles.
// Ripples made from one wavy line always look drawn. These are many plain
// waves added up, of nearly the same length and direction but out of step, so
// they swell, fade, split and join by themselves, as wind ripples do. Every
// wave fits the tile a whole number of times, so the tiles join up without a
// seam. They take the place of the plain look's textures, at the same sizes
// and with the same channels, so nothing more is read. Pure functions, so they're tested.
import { tileNoise } from '../snow-maps.js';
import { evenOut, snowLayer } from './layers.js';

/** A repeatable random number source, 0..1. @param {number} seed */
function random(seed) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/**
 * Many waves added up over a repeating n × n tile; about ±1 (one standard deviation = 0.4).
 * @param {number} n texels across, a power of two
 * @param {{ from: number, to: number, turn: number, spread: number, falloff: number, count: number, seed: number }} o
 *   waves across the tile (fewest and most), their direction and how far they stray from it (radians),
 *   how much weaker shorter waves are (0 = alike), and how many
 */
export function waves(n, o) {
  const r = random(o.seed), out = new Float32Array(n * n), table = new Float32Array(n), mask = n - 1;
  for (let i = 0; i < n; i++) table[i] = Math.cos((i / n) * Math.PI * 2);
  let power = 0;
  for (let w = 0; w < o.count; w++) {
    const size = o.from + (o.to - o.from) * ((w + r()) / o.count);
    // Two random numbers added: most waves lie close to the main direction.
    const turn = o.turn + (r() + r() - 1) * o.spread;
    const kx = Math.round(Math.cos(turn) * size), ky = Math.round(Math.sin(turn) * size), start = Math.floor(r() * n);
    if (!kx && !ky) continue;
    const high = (0.6 + 0.8 * r()) * Math.pow(o.from / size, o.falloff);
    power += (high * high) / 2;
    for (let j = 0, k = 0; j < n; j++) {
      let at = (start + ky * j) & mask;
      for (let i = 0; i < n; i++, k++) { out[k] += high * table[at]; at = (at + kx) & mask; }
    }
  }
  const scale = 0.4 / Math.sqrt(power || 1);
  for (let k = 0; k < out.length; k++) out[k] *= scale;
  return out;
}

/**
 * The relief of soft powder, for `packSlopes` (snow-maps.js): `ripple` holds
 * wind ripples, about 15 across the tile, `streak` a fine, lumpy crust.
 * @param {number} n
 */
export function softHeights(n) {
  const ripple = waves(n, { from: 10, to: 22, turn: -0.62, spread: 0.8, falloff: 0.9, count: 80, seed: 311 });
  const crust = waves(n, { from: 11, to: 44, turn: -0.55, spread: 1.25, falloff: 1.1, count: 130, seed: 733 });
  const patch = tileNoise(5, 43), rough = tileNoise(6, 47);
  for (let j = 0, k = 0; j < n; j++) {
    for (let i = 0; i < n; i++, k++) {
      const u = i / n, v = j / n, h = ripple[k];
      // Crests a little narrower than the hollows between, never much taller than the rest, and stronger in some places than others.
      const c = h / Math.sqrt(1 + h * h);
      ripple[k] = (c + 0.3 * c * c) * 1.15 * (0.45 + 0.75 * patch(u, v));
      crust[k] *= 0.4 + 0.9 * rough(u, v);
    }
  }
  return { ripple, streak: crust };
}

/**
 * Powder seen from above, in the same channels as the plain look's `snowLayer`:
 * red and green slopes of broad, smooth mounds; blue the same cloudy patches;
 * alpha soft, scattered specks in place of its sharp needles.
 * @param {number} n
 */
export function softLayer(n) {
  const { data } = snowLayer(n), h = waves(n, { from: 2, to: 6.4, turn: 0.4, spread: Math.PI, falloff: 1.1, count: 34, seed: 97 });
  const x = new Float32Array(n * n), y = new Float32Array(n * n), m = n - 1;
  let max = 1e-9;
  for (let j = 0, k = 0; j < n; j++) {
    for (let i = 0; i < n; i++, k++) {
      x[k] = ((h[j * n + ((i + 1) & m)] - h[j * n + ((i - 1) & m)]) * n) / 2;
      y[k] = ((h[((j + 1) & m) * n + i] - h[((j - 1) & m) * n + i]) * n) / 2;
      max = Math.max(max, Math.abs(x[k]), Math.abs(y[k]));
    }
  }
  // Short, blurred specks, gathered where a cloudy pattern is thick.
  const thick = new Float32Array(n * n), c1 = tileNoise(7, 211), c2 = tileNoise(17, 223), bits = new Float32Array(n * n), r = random(227);
  for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k++) thick[k] = c1(i / n, j / n) + 0.6 * c2(i / n, j / n);
  evenOut(thick);
  for (let q = 0; q < 900; q++) {
    const cx = r() * n, cy = r() * n, dark = 0.35 + 0.65 * r(), turn = r() * Math.PI, long = 0.7 + 1.3 * r(), keep = thick[Math.floor(cy) * n + Math.floor(cx)];
    if (r() > keep * keep * keep) continue;
    const ca = Math.cos(turn), sa = Math.sin(turn);
    for (let j = -4; j <= 4; j++) {
      for (let i = -4; i <= 4; i++) {
        const px = Math.floor(cx) + i, py = Math.floor(cy) + j, dx = px + 0.5 - cx, dy = py + 0.5 - cy;
        const along = (dx * ca + dy * sa) / long, across = (dy * ca - dx * sa) / 0.75;
        const k = (py & m) * n + (px & m);
        bits[k] = Math.max(bits[k], dark * Math.exp(-(along * along + across * across)));
      }
    }
  }
  for (let k = 0; k < h.length; k++) {
    data[k * 4] = Math.round(127.5 + (127.5 * x[k]) / max);
    data[k * 4 + 1] = Math.round(127.5 + (127.5 * y[k]) / max);
    data[k * 4 + 3] = Math.round(255 * Math.min(1, bits[k]));
  }
  return { data, slopeMax: max };
}

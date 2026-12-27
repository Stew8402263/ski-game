// The puffs' shape: four lumpy balls, like cauliflowers, made in code. A
// small picture holds which way each point of a ball faces (red, green), how
// deep in a crease it is (blue) and how solid it is (alpha), so the shader
// can light a flat square as if it were round.
import * as THREE from 'three';
import { dice } from './math.js';

/** Points along a side of one ball; the picture is two by two of them. */
const SIZE = 128;
/** Lumps on each ball. */
const LUMPS = 12;

/** One ball's lumps: x, y, z and radius, in a square from -1 to 1. @param {number} seed */
function lumps(seed) {
  const rand = dice(seed), out = [[0, 0, 0.1, 0.6]];
  for (let i = 0; i < LUMPS; i++) {
    // Spread evenly round, from the rim to the middle, over a dome.
    const a = i * 2.39996 + rand() * 1.3, r = 0.2 + 0.42 * Math.sqrt((i + 0.5) / LUMPS) + 0.16 * (rand() - 0.5);
    const size = 0.2 + 0.2 * rand();
    out.push([Math.cos(a) * r, Math.sin(a) * r, Math.sqrt(Math.max(0, 0.42 - r * r)) * 0.9, size]);
  }
  return out;
}

/** Smooth random bumps, about `n` across the picture, -1 to 1. @param {number} seed @param {number} n @returns {(x: number, y: number) => number} x and y from -1 to 1 */
function bumps(seed, n) {
  const rand = dice(seed), W = n + 3, grid = Float32Array.from({ length: W * W }, () => rand() * 2 - 1);
  const ease = (/** @type {number} */ t) => t * t * (3 - 2 * t);
  return (x, y) => {
    const fx = (x * 0.5 + 0.5) * n + 0.5, fy = (y * 0.5 + 0.5) * n + 0.5, i = Math.floor(fx), j = Math.floor(fy), u = ease(fx - i), v = ease(fy - j), k = j * W + i;
    return (grid[k] * (1 - u) + grid[k + 1] * u) * (1 - v) + (grid[k + W] * (1 - u) + grid[k + W + 1] * u) * v;
  };
}

/** The picture's numbers. */
export function puffPixels() {
  const N = SIZE * 2, data = new Uint8Array(N * N * 4);
  for (let v = 0; v < 4; v++) {
    const balls = lumps(11 + v * 7), left = (v & 1) * SIZE, top = (v >> 1) * SIZE;
    // Fluff: bends the edges of the lumps, and roughens them.
    const bendX = bumps(v * 4 + 1, 7), bendY = bumps(v * 4 + 2, 7), rough = bumps(v * 4 + 3, 15), fine = bumps(v * 4 + 4, 31);
    for (let j = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++) {
      const px = ((i + 0.5) / SIZE) * 2 - 1, py = ((j + 0.5) / SIZE) * 2 - 1;
      const grain = rough(px, py) * 0.6 + fine(px, py) * 0.4, x = px + bendX(px, py) * 0.07 + grain * 0.035, y = py + bendY(px, py) * 0.07 - grain * 0.035;
      let clear = 1, high = 0, sum = 1e-6, nx = 0, ny = 0;
      for (const [bx, by, bz, r] of balls) {
        const dx = (x - bx) / r, dy = (y - by) / r, d2 = dx * dx + dy * dy;
        if (d2 >= 1) continue;
        const z = Math.sqrt(1 - d2), h = bz + z * r, w = Math.exp(h * 6);
        // The nearest lump counts most; where two meet they blend, so there's no hard line.
        nx += dx * w; ny += dy * w; sum += w; high += h * w;
        const e = Math.min(1, (1 - Math.sqrt(d2)) / 0.6);
        clear *= 1 - e * e * (3 - 2 * e);
      }
      nx /= sum; ny /= sum; high /= sum;
      const far = Math.min(1, x * x + y * y), dome = Math.sqrt(Math.max(0, 0.92 - far)), deep = Math.min(1, Math.max(0, dome - high) * 2.2 + grain * 0.12);
      // Mostly each lump's own roundness, and some of the whole ball's.
      const fx = nx * 0.42 + x * 0.68 + grain * 0.12, fy = ny * 0.42 + y * 0.68 - grain * 0.12, k = 1 / Math.max(1, Math.hypot(fx, fy) * 1.02);
      const p = ((top + j) * N + left + i) * 4;
      data[p] = Math.round((fx * k * 0.5 + 0.5) * 255);
      data[p + 1] = Math.round((fy * k * 0.5 + 0.5) * 255);
      data[p + 2] = Math.round(deep * 255);
      data[p + 3] = Math.round((1 - clear) * (1 - clear * 0.5) * 255);
    }
  }
  return data;
}

/** The same as a texture, about 350 KB with its smaller copies. */
export function puffAtlas() {
  const t = new THREE.DataTexture(puffPixels(), SIZE * 2, SIZE * 2);
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

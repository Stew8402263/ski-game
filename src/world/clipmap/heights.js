// The numbers the clipmap's textures hold, worked out from the one height
// everything uses (`hf.heightAt`, the same as the physics). No Three.js.
//
// - The whole map every metre, for ring 2 and out, whose points all land on
//   whole metres.
// - Rings 0 and 1 have points in between, so each has a small window of its
//   own exact heights that wraps round: when the ring steps along, only the
//   new rows and columns are worked out.
// - The ground's slope every metre, for the light, with smaller and smaller copies for far away.
// - The lowest and highest ground in ever bigger squares, to tell which blocks are on screen.
import { CELL0, N, cellOf } from './rings.js';

/** Metres between points of the whole-map grid. */
export const TEXEL = 1;
/** Rings finer than that, with their own windows. */
export const NEAR_LEVELS = Math.log2(TEXEL / CELL0);
/** Points across a window: a power of two that holds a ring. */
export const NEAR_SIZE = 128;
/** The ground sinks this far (m) under a jump, or by the jump's height where that's less, so it never pokes through the jump's own mesh. */
const SINK = 0.3;
/** The light's slopes look this far either side, metres. */
const LIGHT_SPAN = 2;
/** Metres along the smallest squares of the lowest/highest grid. */
const TILE = 16;

/** @typedef {(x: number, z: number) => number} HeightAt */
/** Past the map's edge, the snow keeps the slope it had there for about this far, metres. */
export const BEND = 60;
/**
 * Past the map's edge the snow is the mountain again, mirrored, so its ridges
 * carry on instead of being drawn out into straight stripes. On its own that
 * would fold the snow along the edge, so close to it the snow carries on
 * smoothly first (`carryOn`).
 * @param {number} v @param {number} size the map's length, in the same units
 */
export const mirror = (v, size) => Math.min(size, Math.max(0, size - Math.abs(size - Math.abs(v))));

/** @typedef {{ x: number, z: number, reach: number }} Spot a jump: nothing further than `reach` along x or z is raised */

/**
 * @param {import('../mountain/heightfield.js').Heightfield} hf
 */
export function createHeights(hf) {
  const nx = Math.ceil((hf.xMax - hf.xMin) / TEXEL) + 1, nz = Math.ceil((hf.zMax - hf.zMin) / TEXEL) + 1;
  const width = hf.xMax - hf.xMin, depth = hf.zMax - hf.zMin;
  // Asked for up front: if there isn't room, it's found out before the old ground is hidden.
  const map = new Float32Array(nx * nz);
  /** Slopes along x and z as 16-bit floats, full size first, each next one half as big. */
  const slopes = mipSizes(nx, nz).map(([width, height]) => ({ width, height, data: new Uint16Array(width * height * 2) }));
  const near = Array.from({ length: NEAR_LEVELS }, () => ({ data: new Float32Array(NEAR_SIZE * NEAR_SIZE), lx: NaN, lz: NaN }));
  /** @type {{ nx: number, nz: number, size: number, low: Float32Array, high: Float32Array }[]} */
  const range = [];
  /** @type {Spot[]} */ let jumps = [];
  /** @type {HeightAt} */ let jumpRise = () => 0;

  /** The ground the rings draw, `x` and `z` in metres from the map's corner: the physics ground, dented under the jumps. @param {number} x @param {number} z */
  function groundAt(x, z) {
    const wx = Math.min(hf.xMax, Math.max(hf.xMin, x + hf.xMin)), wz = Math.min(hf.zMax, Math.max(hf.zMin, z + hf.zMin));
    return hf.heightAt(wx, wz) - dentAt(wx, wz);
  }
  /**
   * The snow at a spot that may be past the map's edge. The shader does the same.
   * @param {HeightAt} at the snow on the map @param {number} x @param {number} z @param {number} w the map's size @param {number} d @param {number} bend all in the same units
   */
  function carryOn(at, x, z, w, d, bend) {
    const twin = at(mirror(x, w), mirror(z, d)), px = Math.max(0, -x, x - w), pz = Math.max(0, -z, z - d);
    if (px === 0 && pz === 0) return twin;
    const edge = at(Math.min(w, Math.max(0, x)), Math.min(d, Math.max(0, z)));
    return twin + 2 * Math.exp(-(px * px + pz * pz) / (bend * bend)) * (edge - twin);
  }
  /** @param {number} x @param {number} z */
  function dentAt(x, z) {
    for (const j of jumps) if (Math.abs(x - j.x) < j.reach && Math.abs(z - j.z) < j.reach) return Math.min(SINK, jumpRise(x, z));
    return 0;
  }

  /**
   * Fills in the whole map (once; about 0.1 s).
   * @param {Spot[]} at @param {HeightAt} rise how high the jumps raise the snow
   */
  function fill(at, rise) {
    for (let j = 0, k = 0; j < nz; j++) {
      const z = Math.min(hf.zMax, hf.zMin + j * TEXEL);
      for (let i = 0; i < nx; i++) map[k++] = hf.heightAt(Math.min(hf.xMax, hf.xMin + i * TEXEL), z);
    }
    fillSlopes();
    jumps = at; jumpRise = rise;
    for (const s of at) {
      const i0 = Math.max(0, Math.floor((s.x - s.reach - hf.xMin) / TEXEL)), i1 = Math.min(nx - 1, Math.ceil((s.x + s.reach - hf.xMin) / TEXEL));
      const j0 = Math.max(0, Math.floor((s.z - s.reach - hf.zMin) / TEXEL)), j1 = Math.min(nz - 1, Math.ceil((s.z + s.reach - hf.zMin) / TEXEL));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) map[j * nx + i] = groundAt(i * TEXEL, j * TEXEL);
    }
    fillRange();
  }

  /**
   * Slopes for the light, then the smaller copies by averaging. Each is taken
   * over the 4 m around it: exact slopes would show every step of the 4 m
   * grid the mountain is sculpted on, as scallops along the runs' edges.
   */
  function fillSlopes() {
    let dx = new Float32Array(nx * nz), dz = new Float32Array(nx * nz);
    const R = Math.round(LIGHT_SPAN / TEXEL);
    for (let j = 0, k = 0; j < nz; j++) {
      const j0 = Math.max(0, j - R), j1 = Math.min(nz - 1, j + R), up = j0 * nx, mid = j * nx, down = j1 * nx, perZ = 1 / (4 * TEXEL * (j1 - j0));
      for (let i = 0; i < nx; i++, k++) {
        const l = Math.max(0, i - R), e = Math.min(nx - 1, i + R);
        dx[k] = (map[up + e] - map[up + l] + 2 * (map[mid + e] - map[mid + l]) + map[down + e] - map[down + l]) / (4 * TEXEL * (e - l));
        dz[k] = (map[down + l] - map[up + l] + 2 * (map[down + i] - map[up + i]) + map[down + e] - map[up + e]) * perZ;
      }
    }
    slopes.forEach((mip, n) => {
      if (n > 0) {
        const big = slopes[n - 1];
        dx = halve(dx, big.width, big.height, mip.width, mip.height);
        dz = halve(dz, big.width, big.height, mip.width, mip.height);
      }
      toHalf(dx, mip.data, 2, 0);
      toHalf(dz, mip.data, 2, 1);
    });
  }

  function fillRange() {
    let w = Math.ceil((nx - 1) / (TILE / TEXEL)), h = Math.ceil((nz - 1) / (TILE / TEXEL)), size = TILE;
    let low = new Float32Array(w * h).fill(Infinity), high = new Float32Array(w * h).fill(-Infinity);
    const per = TILE / TEXEL;
    for (let j = 0; j < nz; j++) {
      // A point on the line between two squares counts for both.
      const b1 = Math.min(h - 1, Math.floor(j / per)), b0 = j % per === 0 && b1 > 0 ? Math.min(b1, j / per - 1) : b1;
      for (let i = 0; i < nx; i++) {
        const y = map[j * nx + i], a1 = Math.min(w - 1, Math.floor(i / per)), a0 = i % per === 0 && a1 > 0 ? Math.min(a1, i / per - 1) : a1;
        for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) {
          const k = b * w + a;
          if (y < low[k]) low[k] = y;
          if (y > high[k]) high[k] = y;
        }
      }
    }
    range.length = 0;
    range.push({ nx: w, nz: h, size, low, high });
    while (w > 1 || h > 1) {
      const pw = w, ph = h, pl = low, ph2 = high;
      w = Math.ceil(w / 2); h = Math.ceil(h / 2); size *= 2;
      low = new Float32Array(w * h).fill(Infinity); high = new Float32Array(w * h).fill(-Infinity);
      for (let j = 0; j < ph; j++) for (let i = 0; i < pw; i++) {
        const k = (j >> 1) * w + (i >> 1);
        low[k] = Math.min(low[k], pl[j * pw + i]);
        high[k] = Math.max(high[k], ph2[j * pw + i]);
      }
      range.push({ nx: w, nz: h, size, low, high });
    }
  }

  /**
   * The lowest and highest ground in a rectangle (never too tight), metres from the map's corner.
   * @param {number} x0 @param {number} z0 @param {number} x1 @param {number} z1 @param {{ low: number, high: number }} out
   */
  function rangeIn(x0, z0, x1, z1, out) {
    const want = Math.max(x1 - x0, z1 - z0) / 2;
    let r = range[0];
    for (let i = 1; i < range.length && r.size < want; i++) r = range[i];
    const clamp = (/** @type {number} */ v, /** @type {number} */ n) => Math.min(n - 1, Math.max(0, Math.floor(v / r.size)));
    const a0 = clamp(Math.min(x0, 2 * width - x1), r.nx), a1 = clamp(Math.max(x1, -x0), r.nx);
    const b0 = clamp(Math.min(z0, 2 * depth - z1), r.nz), b1 = clamp(Math.max(z1, -z0), r.nz);
    out.low = Infinity; out.high = -Infinity;
    for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) {
      const k = b * r.nx + a;
      if (r.low[k] < out.low) out.low = r.low[k];
      if (r.high[k] > out.high) out.high = r.high[k];
    }
    // Past the edge, carrying on can take it above or below its mirrored twin.
    const px = Math.max(0, -x1, x0 - width), pz = Math.max(0, -z1, z0 - depth);
    if (x0 < 0 || z0 < 0 || x1 > width || z1 > depth) {
      const more = 2 * Math.exp(-(px * px + pz * pz) / (BEND * BEND)) * (out.high - out.low);
      out.low -= more; out.high += more;
    }
    // Up to half a metre extra: rings 0 and 1 have points between the map's.
    out.low -= 0.5; out.high += 0.5;
    return out;
  }

  /**
   * Moves a fine ring's window; only the points it didn't have yet are worked out.
   * @param {number} level @param {import('./rings.js').Ring} ring @returns {boolean} true if anything changed
   */
  function moveWindow(level, ring) {
    const w = near[level], s = cellOf(level), mask = NEAR_SIZE - 1, { lx, lz } = ring;
    if (w.lx === lx && w.lz === lz) return false;
    const ox = w.lx, oz = w.lz;
    for (let gz = lz; gz <= lz + N; gz++) {
      const row = (gz & mask) * NEAR_SIZE, had = gz >= oz && gz <= oz + N;
      for (let gx = lx; gx <= lx + N; gx++) {
        if (had && gx >= ox && gx <= ox + N) { gx = ox + N; continue; }
        w.data[row + (gx & mask)] = carryOn(groundAt, gx * s, gz * s, width, depth, BEND);
      }
    }
    w.lx = lx; w.lz = lz;
    return true;
  }

  /**
   * What the textures hold for a ring's grid point (past the edge, the mirrored mountain's).
   * @type {import('./rings.js').HeightOf}
   */
  function read(level, gx, gz) {
    if (level < NEAR_LEVELS) return near[level].data[(gz & (NEAR_SIZE - 1)) * NEAR_SIZE + (gx & (NEAR_SIZE - 1))];
    const k = 2 ** (level - NEAR_LEVELS);
    return carryOn((x, z) => map[z * nx + x], gx * k, gz * k, nx - 1, nz - 1, BEND / TEXEL);
  }

  return { nx, nz, map, slopes, near, fill, groundAt, rangeIn, moveWindow, read };
}

/** @param {number} w @param {number} h @returns {[number, number][]} */
function mipSizes(w, h) {
  /** @type {[number, number][]} */ const out = [[w, h]];
  while (w > 1 || h > 1) { w = Math.max(1, w >> 1); h = Math.max(1, h >> 1); out.push([w, h]); }
  return out;
}

/** Averages each four points into one. @param {Float32Array} a @param {number} w @param {number} h @param {number} w2 @param {number} h2 */
function halve(a, w, h, w2, h2) {
  const out = new Float32Array(w2 * h2);
  for (let j = 0, k = 0; j < h2; j++) {
    const p = 2 * j * w, q = Math.min(h - 1, 2 * j + 1) * w;
    for (let i = 0; i < w2; i++, k++) {
      const l = 2 * i, r = Math.min(w - 1, l + 1);
      out[k] = 0.25 * (a[p + l] + a[p + r] + a[q + l] + a[q + r]);
    }
  }
  return out;
}

const word = new Float32Array(1), bits = new Uint32Array(word.buffer);
/**
 * 32-bit to 16-bit floats, rounded, for numbers under 65,000 (tiny ones become 0).
 * @param {ArrayLike<number>} from @param {Uint16Array} to @param {number} stride @param {number} offset
 */
export function toHalf(from, to, stride = 1, offset = 0) {
  for (let i = 0, k = offset; i < from.length; i++, k += stride) {
    word[0] = from[i];
    const b = bits[0] + 0x1000, sign = (b >>> 16) & 0x8000, e = b & 0x7fffffff;
    to[k] = e < 0x38800000 ? sign : sign | ((e - 0x38000000) >>> 13);
  }
}

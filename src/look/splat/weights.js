// Which kind of ground lies where, worked out from the mountain's own maps:
// how steep it is, ridges and hollows, snow depth, where water runs and soil
// settles, the runs, and the trees. No Three.js, so it's tested.
//
// Every number is a level, not a share: the shader cuts it at a half, along a
// ragged line, so types meet at crisp edges instead of fading into each other.
import { tileNoise } from '../snow-maps.js';

/** Metres between points. */
export const SPLAT_CELL = 2;
/** The snow's depth, flow and soil, and what's a ridge, can't be trusted this many points from the map's border. */
const RIM = 10;

/**
 * @typedef {object} Weights
 * @property {number} nx
 * @property {number} nz
 * @property {Uint8Array} snow groomed, powder depth, icy, forest floor for each point
 * @property {Uint8Array} ground rock, then the run's direction x and z (128 = 0), then ridge (over 128) or hollow
 */

const clamp01 = (/** @type {number} */ v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const step = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };

/** Averages over a square, twice, so the square doesn't show. @param {Float32Array} v @param {number} nx @param {number} nz @param {number} r points each way */
export function blur(v, nx, nz, r) {
  /** @type {Float32Array} */ let from = v;
  /** @type {Float32Array} */ let to = new Float32Array(v.length);
  const w = 1 / (2 * r + 1);
  for (let pass = 0; pass < 2; pass++) {
    for (const [n, m, along, next] of [[nx, nz, 1, nx], [nz, nx, nx, 1]]) {
      const last = (n - 1) * along;
      for (let b = 0; b < m; b++) {
        const s = b * next;
        let sum = from[s] * (r + 1);
        for (let a = 1; a <= r; a++) sum += from[s + Math.min(last, a * along)];
        for (let a = 0; a < n; a++) {
          to[s + a * along] = sum * w;
          sum += from[a + r + 1 < n ? s + (a + r + 1) * along : s + last] - from[a > r ? s + (a - r) * along : s];
        }
      }
      const t = from === v ? new Float32Array(v.length) : from;
      from = to; to = t;
    }
  }
  return from;
}

/**
 * The ground's heights every 2 m, the same as `hf.heightAt` but much quicker:
 * halfway between the sculpted ground's points its curves have fixed weights.
 * @param {import('../../world/mountain/heightfield.js').Heightfield} base @param {Float32Array} delta what erosion changed, every 2 m
 */
export function heights(base, delta) {
  const nx = base.nx * 2 - 1, nz = base.nz * 2 - 1, h = new Float32Array(nx * nz);
  const row = (/** @type {number} */ j) => Math.max(0, Math.min(base.nz - 1, j)) * 2 * nx;
  for (let j = 0; j < base.nz; j++) {
    for (let i = 0, k = j * 2 * nx; i < base.nx; i++, k += 2) {
      h[k] = base.sample(i, j);
      if (i + 1 < base.nx) h[k + 1] = (9 * (base.sample(i, j) + base.sample(i + 1, j)) - base.sample(i - 1, j) - base.sample(i + 2, j)) / 16;
    }
  }
  for (let j = 0; j + 1 < base.nz; j++) {
    const a = row(j - 1), b = row(j), c = row(j + 1), d = row(j + 2), k = b + nx;
    for (let i = 0; i < nx; i++) h[k + i] = (9 * (h[b + i] + h[c + i]) - h[a + i] - h[d + i]) / 16;
  }
  for (let k = 0; k < h.length; k++) h[k] += delta[k];
  return h;
}

/** Works a smooth function of 0..1 out at every second point, and fills in between. @param {number} nx @param {number} nz @param {(x: number, z: number) => number} at */
function coarse(nx, nz, at) {
  const out = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j += 2) {
    const r = j * nx;
    for (let i = 0; i < nx; i += 2) out[r + i] = at(i / nx, j / nz);
    for (let i = 1; i < nx; i += 2) out[r + i] = (out[r + i - 1] + out[r + i + 1]) / 2;
    if (j) for (let i = 0, k = r - nx; i < nx; i++, k++) out[k] = (out[k - nx] + out[k + nx]) / 2;
  }
  return out;
}

/**
 * @param {ReturnType<typeof import('../../world/mountain/mountain-build.js').buildMountain>} M
 * @param {typeof import('../../config/tuning-splat.js').splatTuning.splat} S
 * @returns {Weights}
 */
export function bakeWeights(M, S) {
  const { hf, ground: G, terrainData: D, trees } = M, cell = SPLAT_CELL, per = G.grid.cell / cell;
  const nx = (hf.nx - 1) * per + 1, nz = (hf.nz - 1) * per + 1, n = nx * nz;
  const fits = D && D.grid.nx === nx && D.grid.nz === nz ? D : null;
  const h = fits && per === 2 ? heights(M.sculpted, fits.delta) : Float32Array.from({ length: n }, (_, k) => hf.heightAt(hf.xMin + (k % nx) * cell, hf.zMin + Math.floor(k / nx) * cell));
  /** A map from the ground's coarser grid. @param {Float32Array} v */
  const finer = (v) => {
    const out = new Float32Array(n), gx = hf.nx;
    for (let j = 0, k = 0; j < nz; j++) {
      const b = Math.min(hf.nz - 2, Math.floor(j / per)), t = j / per - b;
      let p = b * gx, left = v[p] * (1 - t) + v[p + gx] * t;
      out[k++] = left;
      for (let i = 1; i < gx; i++) {
        p++;
        const right = v[p] * (1 - t) + v[p + gx] * t;
        for (let a = 1; a <= per; a++) out[k++] = left + ((right - left) * a) / per;
        left = right;
      }
    }
    return out;
  };
  const edge = finer(G.edge);
  const onGrid = (/** @type {(k: number) => number} */ at) => { const v = new Float32Array(hf.nx * hf.nz); for (let k = 0; k < v.length; k++) v[k] = at(k); return v; };
  // Groomed or not, for the nearest run: looked up where there is a run, and spread out past its edge.
  const spread = (/** @type {(k: number) => number} */ at) => finer(blur(onGrid(at), hf.nx, hf.nz, 1));
  const share = spread((k) => (G.edge[k] <= 0 ? G.groomMask[k] : 0)), run = spread((k) => (G.edge[k] <= 0 ? 1 : 0));
  const dirX = finer(onGrid((k) => Math.cos(G.runDir[k]))), dirZ = finer(onGrid((k) => Math.sin(G.runDir[k])));
  const wide = blur(h, nx, nz, 4);
  const depth = fits ? blur(fits.snow, nx, nz, 1) : null;
  // The soil map has beads along the runs' edges, so it's blurred well.
  const soil = fits ? blur(fits.sediment, nx, nz, 4) : null, flow = fits ? blur(fits.flow, nx, nz, 1) : null;

  // Forest floor: a soft patch round every tree, joining up where they stand close.
  const floor = new Float32Array(n);
  for (let t = 0; t < trees.count; t++) {
    const x = (trees.data[t * 4] - hf.xMin) / cell, z = (trees.data[t * 4 + 1] - hf.zMin) / cell;
    const r = Math.max(1, S.treeReach * trees.data[t * 4 + 3] / cell) * 1.6;
    for (let j = Math.max(0, Math.ceil(z - r)); j <= Math.min(nz - 1, z + r); j++) {
      for (let i = Math.max(0, Math.ceil(x - r)); i <= Math.min(nx - 1, x + r); i++) {
        const d = ((i - x) ** 2 + (j - z) ** 2) / (r * r);
        if (d < 1) floor[j * nx + i] += (1 - d) ** 2 * 1.1;
      }
    }
  }

  const patches = coarse(nx, nz, (() => {
    const a = tileNoise(29, 211, 43), b = tileNoise(83, 223, 121);
    return (x, z) => (a(x, z) - 0.5) * 1.1 + (b(x, z) - 0.5) * 0.7;
  })());
  const snow = new Uint8Array(n * 4), rest = new Uint8Array(n * 4);
  const from = S.rockFromDeg, full = Math.max(from + 1, S.rockFullDeg), deg = 180 / Math.PI;
  for (let j = 0, k = 0; j < nz; j++) {
    const up = Math.max(0, j - 1) * nx, down = Math.min(nz - 1, j + 1) * nx, perZ = 1 / ((down - up) / nx * cell);
    for (let i = 0; i < nx; i++, k++) {
      const l = Math.max(0, i - 1), r = Math.min(nx - 1, i + 1);
      const sx = (h[j * nx + r] - h[j * nx + l]) / ((r - l) * cell), sz = (h[down + i] - h[up + i]) * perZ;
      const steep = Math.atan(Math.sqrt(sx * sx + sz * sz)) * deg;
      // By the border the maps and averages are off: look a little further in.
      const m = Math.max(RIM, Math.min(nz - 1 - RIM, j)) * nx + Math.max(RIM, Math.min(nx - 1 - RIM, i));
      const ridge = h[m] - wide[m]; // metres above (or below) the ground round it
      const e = edge[k];
      const deep = depth ? depth[m] : 0.9;
      const soils = soil ? soil[m] : 0.1, wet = flow ? flow[m] : 0;

      const thin = step(0.75, 0.25, deep) * 0.6 + step(0.3, 1.6, ridge) * 0.6;
      const rock = clamp01((steep + S.rockThinDeg * Math.min(1, thin) - from) / (full - from));

      const noise = patches[k];
      const groom = share[k] > 0.02 ? share[k] / Math.max(run[k], 0.02) : 0;
      const groomed = clamp01(0.5 - e / 8) * step(0.3, 0.7, groom);
      const packed = clamp01(0.5 - e / 8) * (1 - step(0.3, 0.7, groom)); // an ungroomed run
      // Wild ridges are blown bare; gullies, deep snow and soft soil stay soft. Steep runs are scraped by skis.
      const wild = S.iceWild - 0.42 + step(0, 1.5, ridge) * 0.55 + step(26, 42, steep) * 0.2 - step(0.9, 1.7, deep) * 0.3 - wet * 0.35 - soils * 0.3;
      const scraped = S.iceRuns - 0.42 + step(11, 24, steep) * 0.45;
      const onRun = step(0.35, 0.65, packed);
      const ice = clamp01(wild + (scraped - wild) * onRun + noise * (0.75 + 0.25 * onRun)) * (1 - groomed);
      const powder = clamp01(0.25 + 0.4 * step(0.5, 1.6, deep) + 0.25 * soils + 0.25 * wet - 0.2 * onRun - step(34, 46, steep) * 0.2);
      // Trees in a clump on a run stand on groomed or skied snow, with only a little litter.
      const forest = clamp01(floor[k]) * (e < 0 ? 0.8 : 1);
      const q = k * 4;
      snow[q] = groomed * 255; snow[q + 1] = powder * 255; snow[q + 2] = ice * 255; snow[q + 3] = forest * 255;
      rest[q] = rock * 255; rest[q + 1] = 127.5 + 127 * dirX[k]; rest[q + 2] = 127.5 + 127 * dirZ[k]; rest[q + 3] = 127.5 + 127 * Math.max(-1, Math.min(1, ridge / 4));
    }
  }
  return { nx, nz, snow, ground: rest };
}

// The sky's colour in every direction, for one sun height, in a small table
// that the graphics chip reads as a texture. It has two halves: light from
// air molecules (blue, and changes slowly across the sky) and light from
// dust (kept apart, so the glow around the sun is worked out exactly for each
// pixel and stays smooth). Rows are packed towards the horizon, where the
// sky changes fastest; columns go round from the sun to the opposite side.
import * as THREE from 'three';
import {
  EARTH, RAYLEIGH, MIE, heightAlong, lossAt, mieAt, rayleighAt, rayleighPhase, toTop,
} from './air.js';

/** @typedef {import('./air.js').RGB} RGB */

/** Columns, and rows in each half. */
export const COLS = 32;
export const ROWS = 48;
const STEPS = 20;

/** Where a direction sits in the table, 0..1 each way (the shader does the same sums). */
/** @param {number} cosAround cosine of the turn away from the sun, on the level @param {number} up */
export const tableSpot = (cosAround, up) => ({
  x: Math.sqrt(Math.max(0, 0.5 - 0.5 * cosAround)), y: Math.sqrt(Math.min(1, Math.max(0, up))),
});

/** The table and its texture. */
export function createSkyTable() {
  const data = new Float32Array(COLS * ROWS * 2 * 4);
  const half = new Uint16Array(data.length);
  // Half floats, made here: every iPhone can blend them smoothly.
  const texture = new THREE.DataTexture(half, COLS, ROWS * 2, THREE.RGBAFormat, THREE.HalfFloatType);
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.NoColorSpace;

  /**
   * Fills the table in for a sun height.
   * @param {import('./air.js').Air} air @param {number} sunUp the sun direction's upward part @param {number} height how high we stand, metres
   */
  function compute(air, sunUp, height) {
    const { mix, sunAt, bounceAt } = air, r0 = EARTH + height, sunSide = Math.sqrt(1 - sunUp * sunUp);
    const loss = /** @type {RGB} */ ([0, 0, 0]), sun = /** @type {RGB} */ ([0, 0, 0]), soft = /** @type {RGB} */ ([0, 0, 0]);
    // Along a line of sight only the sun's part changes from column to column: the rest is worked out once a row.
    const dts = new Float64Array(STEPS), ts = new Float64Array(STEPS), hs = new Float64Array(STEPS), keep = new Float64Array(STEPS * 3);
    for (let j = 0; j < ROWS; j++) {
      const up = (j / (ROWS - 1)) ** 2, far = toTop(height, up), side = Math.sqrt(1 - up * up);
      const left = [1, 1, 1];
      for (let i = 0; i < STEPS; i++) {
        const t0 = (i / STEPS) ** 2 * far, t1 = ((i + 1) / STEPS) ** 2 * far;
        ts[i] = (t0 + t1) / 2; dts[i] = t1 - t0;
        hs[i] = Math.max(0, heightAlong(height, up, ts[i]));
        lossAt(hs[i], mix, loss);
        for (let c = 0; c < 3; c++) {
          const pass = Math.exp(-loss[c] * dts[i]);
          keep[i * 3 + c] = (left[c] * (1 - pass)) / loss[c];
          left[c] *= pass;
        }
      }
      for (let i = 0; i < COLS; i++) {
        const x = i / (COLS - 1), cosAround = 1 - 2 * x * x;
        const toSun = up * sunUp + side * sunSide * cosAround, ph = rayleighPhase(toSun);
        const k = (j * COLS + i) * 4, k2 = k + ROWS * COLS * 4;
        for (let c = 0; c < 4; c++) data[k + c] = data[k2 + c] = c === 3 ? 1 : 0;
        for (let s = 0; s < STEPS; s++) {
          const h = hs[s], sunThere = (r0 * sunUp + ts[s] * toSun) / (EARTH + h);
          sunAt(h, sunThere, sun);
          bounceAt(h, sunThere, soft);
          const air1 = rayleighAt(h), dust = MIE * mix.mie * mieAt(h);
          for (let c = 0; c < 3; c++) {
            const w = keep[s * 3 + c], clear = RAYLEIGH[c] * air1;
            data[k + c] += w * (clear * ph * sun[c] + (clear + dust) * soft[c]);
            data[k2 + c] += w * dust * sun[c];
          }
        }
      }
    }
    for (let i = 0; i < data.length; i++) half[i] = THREE.DataUtils.toHalfFloat(data[i]);
    texture.needsUpdate = true;
  }

  /**
   * The sky's two parts in a direction, for a sun of brightness 1.
   * @param {number} cosAround @param {number} up
   * @param {RGB} clear light from air molecules @param {RGB} dust light from dust, before its glow's shape (miePhase)
   */
  function sample(cosAround, up, clear, dust) {
    const p = tableSpot(cosAround, up), x = p.x * (COLS - 1), y = p.y * (ROWS - 1);
    const i = Math.min(COLS - 2, Math.floor(x)), j = Math.min(ROWS - 2, Math.floor(y)), fx = x - i, fy = y - j;
    const read = (/** @type {number} */ k) => {
      const k2 = k + COLS * 4;
      return (data[k] * (1 - fx) + data[k + 4] * fx) * (1 - fy) + (data[k2] * (1 - fx) + data[k2 + 4] * fx) * fy;
    };
    for (let c = 0; c < 3; c++) {
      const k = (j * COLS + i) * 4 + c;
      clear[c] = read(k);
      dust[c] = read(k + ROWS * COLS * 4);
    }
  }
  return { texture, compute, sample };
}

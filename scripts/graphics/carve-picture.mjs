// Draws the snow-depth map as snow lit from one side, for looking at (checks
// only): the same sum as the snow's shader, at the middle of the map.
import fs from 'node:fs';
import { PRESS_SIZE, PRESS_TEXEL, pressHeight } from '../../src/fx/carve/press.js';
import { powderTuning } from '../../src/config/tuning-powder.js';

/**
 * @param {import('puppeteer-core').Page} page any page: its canvas makes the PNG
 * @param {{ x: number, z: number, w: number, tex: Float32Array, s: { x: number, z: number } }} m
 * @param {string} file @param {number} metres across the picture @param {number} [size] pixels
 */
export async function carvePicture(page, m, file, metres, size = 900) {
  const { carveDepth, bermHeight } = powderTuning.powder;
  const high = (/** @type {number} */ u, /** @type {number} */ v) => {
    const i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j;
    if (!m.w || i < 0 || j < 0 || i > PRESS_SIZE - 2 || j > PRESS_SIZE - 2) return 0;
    const t = (/** @type {number} */ c) => {
      const q = (/** @type {number} */ a, /** @type {number} */ b) => m.tex[((j + b) * PRESS_SIZE + i + a) * 2 + c];
      return (q(0, 0) * (1 - fu) + q(1, 0) * fu) * (1 - fv) + (q(0, 1) * (1 - fu) + q(1, 1) * fu) * fv;
    };
    return pressHeight(t(0), t(1), carveDepth / 100, bermHeight / 100);
  };
  const sun = [-0.62, 0.55, -0.56], px = new Uint8Array(size * size * 3), k = metres / size / PRESS_TEXEL;
  const u0 = (m.s.x - m.x) / PRESS_TEXEL - 0.5 - (size / 2) * k, v0 = (m.s.z - m.z) / PRESS_TEXEL - 0.5 - (size / 2) * k;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = u0 + x * k, v = v0 + y * k;
    const sx = (high(u + 0.6, v) - high(u - 0.6, v)) / (1.2 * PRESS_TEXEL), sz = (high(u, v + 0.6) - high(u, v - 0.6)) / (1.2 * PRESS_TEXEL);
    const l = Math.max(0, (-sx * sun[0] + sun[1] - sz * sun[2]) / Math.hypot(1, sx, sz)), o = (y * size + x) * 3;
    // GMA's lavender in the sun, its blue in the shade.
    const lit = Math.min(1.25, l / sun[1]);
    for (let c = 0; c < 3; c++) px[o + c] = Math.min(255, [58, 98, 148][c] + ([158, 152, 190][c] - [58, 98, 148][c]) * lit);
  }
  const png = await page.evaluate(async (b64, n) => {
    const raw = atob(b64), g = /** @type {OffscreenCanvasRenderingContext2D} */ (new OffscreenCanvas(n, n).getContext('2d')), im = g.createImageData(n, n);
    for (let i = 0; i < n * n; i++) { for (let c = 0; c < 3; c++) im.data[i * 4 + c] = raw.charCodeAt(i * 3 + c); im.data[i * 4 + 3] = 255; }
    g.putImageData(im, 0, 0);
    const bytes = new Uint8Array(await (await /** @type {any} */ (g.canvas).convertToBlob()).arrayBuffer());
    let s = '';
    for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
    return btoa(s);
  }, /** @type {any} */ (globalThis).Buffer.from(px).toString('base64'), size);
  fs.writeFileSync(file, /** @type {any} */ (globalThis).Buffer.from(png, 'base64'));
}

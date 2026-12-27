// Deep snow lying on the rock: hollows fill up into broad bowls, ridges and
// spurs round off, and slopes run out gently at the foot. A few faces keep
// their crags, so the mountain still has bones. Pure maths.
import { blur, ease, roughBumps } from './grid.mjs';

/**
 * Where the rock stays bare and steep, 0 (deep snow) to 1 (crags): a few
 * patches well away from the runs.
 * @param {import('./grid.mjs').Grid} g @param {Float32Array} away metres from anything protected @param {number} seed
 * @param {import('./settings.mjs').BakeSettings['crags']} s
 * @returns {Float32Array}
 */
export function cragPatches(g, away, seed, s) {
  const out = new Float32Array(away.length);
  for (let j = 0, k = 0; j < g.nz; j++) {
    for (let i = 0; i < g.nx; i++, k++) {
      const n = roughBumps((i * g.cell) / s.size, (j * g.cell) / s.size, seed, 2);
      out[k] = ease((n - s.from) / s.edge) * ease((away[k] - s.clear) / s.clear);
    }
  }
  return out;
}

/**
 * Lays the snow. Each layer rounds the ground off over `round` metres, then
 * fills whatever still lies below its surroundings (looked at over `wide`
 * metres) by a share `fill`: hollows gain much more than ridges lose, which
 * is what makes snow look deep.
 * @param {import('./grid.mjs').Grid} g @param {Float32Array} h changed in place
 * @param {Float32Array} much how much of the change each point gets, 0 to 1
 * @param {import('./settings.mjs').BakeSettings['pillow']} s
 */
export function layPillows(g, h, much, s) {
  for (const { round, wide, fill } of s.layers) {
    const soft = blur(g, h, round), broad = blur(g, soft, wide), full = new Float32Array(h.length);
    for (let k = 0; k < h.length; k++) full[k] = soft[k] + fill * Math.max(0, broad[k] - soft[k]);
    // The filling has an edge where it starts: one more light blur hides it.
    const smooth = blur(g, full, round * 0.5);
    for (let k = 0; k < h.length; k++) h[k] += (smooth[k] - h[k]) * much[k];
  }
}

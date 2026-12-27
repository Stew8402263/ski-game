// Wind drifts: long, low ridges of blown snow, all lined up with one wind.
// Each rises gently on the side the wind comes over and drops off quicker on
// the other, and they come in groups with smooth snow in between. Tens of
// centimetres high, so they catch the light without jolting a skier. Pure maths.
import { blur, ease, roughBumps, steepness } from './grid.mjs';

/**
 * Metres of drift at every point (above 0 = built up, below = scoured out).
 * @param {import('./grid.mjs').Grid} g @param {Float32Array} h the snow's surface
 * @param {Float32Array} much how much of the drifts each point gets, 0 to 1
 * @param {number} seed @param {import('./settings.mjs').BakeSettings['drifts']} s
 * @returns {Float32Array}
 */
export function windDrifts(g, h, much, seed, s) {
  const out = new Float32Array(h.length), slope = steepness(g, blur(g, h, 6));
  // `along` runs with the wind, `side` to its right. Wind angles are as in snow.mjs.
  const turn = (s.windFromDeg * Math.PI) / 180, wx = Math.sin(turn), wz = -Math.cos(turn);
  for (let j = 0, k = 0; j < g.nz; j++) {
    for (let i = 0; i < g.nx; i++, k++) {
      if (much[k] <= 0) continue;
      const x = i * g.cell, z = j * g.cell, along = x * wx + z * wz, side = z * wx - x * wz;
      let sum = 0;
      for (const [n, L] of s.layers.entries()) {
        // The crests wander a little, or they'd look combed.
        const bend = L.wide * 1.1 * roughBumps(along / (L.long * 1.6), side / (L.long * 1.6), seed + 31 * n, 2);
        const at = (/** @type {number} */ q) => crest(roughBumps(along / L.long, (q + bend) / L.wide, seed + 7 + 31 * n, 1));
        // Reading a crest from further back the higher it is leans it over: a long rise, then a quick drop.
        const first = at(side), high = at(side - L.lean * L.wide * first);
        const group = ease(0.5 + 1.5 * roughBumps(x / L.patch, z / L.patch, seed + 13 + 31 * n, 2));
        sum += L.high * high * group;
      }
      const steep = (Math.atan(slope[k]) * 180) / Math.PI;
      out[k] = sum * much[k] * (1 - ease((steep - s.fadeFrom) / (s.fadeTo - s.fadeFrom)));
    }
  }
  return blur(g, out, s.smooth);
}

/** Bumps from −1 to 1 to a drift's shape: flat floor, rounded top, 0 to 1. @param {number} n */
const crest = (n) => ease((n - 0.02) / 0.3);

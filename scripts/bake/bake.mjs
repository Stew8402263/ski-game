// The whole bake, step by step: heave up rock beside the runs, let streams cut
// valleys into it, let raindrops wear it, slump what's too steep, bury it all
// under deep, rounded snow, and let the wind shape drifts on top. The runs,
// stations, towers and buildings never change (protect.js). Pure maths: the
// same input always gives the same mountain.
import { layerHeightfield } from '../../src/world/mountain/heightfield.js';
import { DELTA_STEP } from '../../src/world/mountain/terrain-data.js';
import { blur, coarsen, ease, distanceTo, quantile, randomFrom, refine, regrid, roughBumps, sampleGrid } from './grid.mjs';
import { cutValleys } from './valleys.mjs';
import { rainDroplets } from './droplets.mjs';
import { slump } from './thermal.mjs';
import { settleSnow } from './snow.mjs';
import { cragPatches, layPillows } from './pillow.mjs';
import { windDrifts } from './drifts.mjs';
import { drainage, fillDips, flood, openDips, pointAt } from './water.mjs';

/** @typedef {ReturnType<typeof import('../../src/world/mountain/mountain-build.js').buildMountain>} Mountain */
/** @typedef {import('./grid.mjs').Grid} Grid */

/**
 * The highest the ground may be, so the gondola's cable and cabins stay clear.
 * @param {Mountain} M @param {import('./settings.mjs').BakeSettings['cable']} s
 * @returns {(x: number, z: number) => number}
 */
export function cableCeiling(M, s) {
  const c = M.lift.cable;
  return (x, z) => {
    const side = Math.max(0, Math.abs(x - c[0].x) - s.halfWidth) * s.sideSlope;
    for (let i = 1; i < c.length; i++) {
      const p = c[i - 1], q = c[i], t = (z - p.z) / (q.z - p.z);
      if (t >= 0 && t <= 1) return Math.max(M.sculpted.heightAt(x, z), p.y + (q.y - p.y) * t - s.clearance + side);
    }
    return Infinity;
  };
}

/**
 * Bakes the maps for a mountain built without them.
 * @param {Mountain} M from buildMountain(..., { erosion: false })
 * @param {import('./settings.mjs').BakeSettings} s
 * @param {(what: string) => void} [say]
 * @returns {import('../../src/world/mountain/terrain-data.js').TerrainData}
 */
export function bakeTerrain(M, s, say = () => {}) {
  const coarse = regrid(M.sculpted, s.valleyCell), fine = regrid(M.sculpted, s.dropletCell);
  const chance = randomFrom(s.seed), ceiling = cableCeiling(M, s.cable);
  const base = sampleGrid(coarse, M.sculpted.heightAt), fixed = sampleGrid(coarse, M.protectedAt), top = sampleGrid(coarse, ceiling);
  const start = pointAt(coarse, M.lift.bottom), low = new Float32Array(base.length);
  // How far the ground may move: hardly at all beside anything protected, more and more further out.
  const away = distanceTo(coarse, fixed), broad = blur(coarse, base, 30), shape = blur(coarse, base, 4);
  for (let k = 0; k < low.length; k++) {
    shape[k] = base[k] + (shape[k] - base[k]) * ease((away[k] - 12) / 24);
    const up = away[k] * (s.valleys.leash + s.valleys.leashGrows * away[k]), down = s.valleys.sinkGrows * Math.max(0, away[k] - s.valleys.sinkFrom) ** 2;
    low[k] = Math.max(shape[k] - down, Math.min(shape[k], broad[k] - s.valleys.deepest));
    top[k] = Math.min(top[k], shape[k] + up);
  }

  const crags = cragPatches(coarse, away, s.seed + 21, s.crags);

  // 1. Rougher rock, growing with distance from anything protected.
  const E = s.relief, rise = blur(coarse, fixed, 14);
  for (let k = 0; k < rise.length; k++) rise[k] = ease(1.15 * (1 - rise[k]) - 0.1) * (1 - fixed[k]);
  const rock = Float32Array.from(base), softened = blur(coarse, base, E.smooth);
  for (let j = 0, k = 0; j < coarse.nz; j++) {
    for (let i = 0; i < coarse.nx; i++, k++) {
      const x = i * coarse.cell, z = j * coarse.cell;
      const big = 1 - 3 * (Math.hypot(roughBumps(x / E.size, z / E.size, s.seed, E.layers), E.rounded) - E.rounded);
      rock[k] = Math.min(top[k], rock[k] + rise[k] * (softened[k] - rock[k] + E.height * big + E.detail * roughBumps(x / E.detailSize, z / E.detailSize, s.seed + 5, 2)));
    }
  }

  // 2. Branching valleys.
  cutValleys(coarse, rock, { fixed, rise, top, low, crags, start, chance, seed: s.seed + 9 }, s.valleys);
  tidy(coarse, rock, fixed, s.tidy.size, s.tidy.keep);
  const lakes = fillDips(coarse, rock, start, s.finish.drainSlope * 1.3, fixed);
  say(`valleys cut (${lakes.raised} points of dips filled, the most by ${lakes.most.toFixed(1)} m)`);

  // 3. Raindrops on the fine grid, then slumping.
  const fineFixed = sampleGrid(fine, M.protectedAt), fineRock = refine(coarse, rock, fine);
  const { settled } = rainDroplets(fine, fineRock, fineFixed, chance, s.droplets);
  say(`${s.droplets.count} raindrops`);
  const landed = slump(fine, fineRock, fineFixed, s.thermal);
  for (let k = 0; k < settled.length; k++) settled[k] += landed[k];
  say('steep faces slumped');

  // 4. Back to the saved grid, with snow on top.
  const worn = coarsen(fine, fineRock, coarse, s.finish.smooth);
  tidy(coarse, worn, fixed, s.tidy.size, s.tidy.keepAfter);
  // Deep snow on everything but a few crags. It starts beyond the ground that holds you in beside a run.
  const much = new Float32Array(worn.length);
  for (let k = 0; k < much.length; k++) much[k] = (1 - fixed[k]) * ease((away[k] - s.pillow.from) / s.pillow.over);
  layPillows(coarse, worn, much.map((v, k) => v * (1 - s.crags.keep * crags[k])), s.pillow);
  // Slumping and snow may not flatten the banks beside the runs, either.
  for (let k = 0; k < worn.length; k++) {
    const high = softMax(worn[k], low[k] - 1, 1.5);
    worn[k] = base[k] + (high - base[k]) * (1 - fixed[k] ** 4);
  }
  const snow = settleSnow(coarse, worn, fixed, s.snow), drifts = windDrifts(coarse, worn, much, s.seed + 40, s.drifts);
  // The curves between saved points reach two points out: keep every point that anything protected is read from.
  const still = readBy(coarse, M.protectedAt), kept = fixed.map((v, k) => (still[k] ? 1 : v));
  // Changes grow slowly from there, so there's no lip where they begin.
  const beyond = distanceTo(coarse, kept);
  const ground = new Float32Array(base.length);
  for (let k = 0; k < ground.length; k++) ground[k] = kept[k] >= 1 ? base[k] : base[k] + (Math.min(top[k], worn[k] + (snow[k] - s.snow.average) * (1 - fixed[k]) + drifts[k]) - base[k]) * ease(beyond[k] / s.finish.fadeIn);
  // 5. Fill any dips, so there is always a way down to the lodge.
  // A few rounds, because filling one can block the way out of another.
  let cut = 0, raised = 0, most = 0;
  for (let round = 0; round < 6; round++) {
    const deep = openDips(coarse, ground, start, s.finish.drainSlope, kept);
    if (round && deep < 0.01) break;
    const dips = fillDips(coarse, ground, start, s.finish.drainSlope, kept);
    cut = Math.max(cut, deep); raised += dips.raised; most = Math.max(most, dips.most);
  }
  say(`dips filled: ${raised} points, the most by ${most.toFixed(2)} m; ways out cut for dips that must stay, the deepest ${cut.toFixed(2)} m`);
  const delta = new Float32Array(base.length);
  for (let k = 0; k < delta.length; k++) delta[k] = kept[k] >= 1 ? 0 : Math.round((ground[k] - base[k]) / DELTA_STEP) * DELTA_STEP;

  // 6. Where water runs on the finished ground, and where soil settled.
  const final = sampleGrid(fine, layerHeightfield(M.sculpted, { grid: coarse, delta }).heightAt);
  const area = drainage(fine, flood(fine, final, pointAt(fine, M.lift.bottom), 0.001), 1.6);
  const flow = coarsen(fine, Float32Array.from(area, logShare(20, 12000)), coarse, 0.9);
  const soil = coarsen(fine, settled, coarse, 3), lots = quantile(soil, 0.985);
  const sediment = soil.map((v) => Math.min(1, v / lots) ** 0.7);
  return { grid: coarse, delta, snow, flow, sediment };
}

/** The higher of two, rounded off over about `r` metres where they cross. @param {number} a @param {number} b @param {number} r */
const softMax = (a, b, r) => (a + b + Math.sqrt((a - b) ** 2 + r * r) - r) / 2;

/**
 * The grid points that heights and slopes anywhere on protected ground are worked out from.
 * @param {Grid} g @param {(x: number, z: number) => number} protectedAt @returns {Uint8Array} 1 = one of them
 */
export function readBy(g, protectedAt) {
  const out = new Uint8Array(g.nx * g.nz), STEPS = 4;
  for (let q = 0; q <= (g.nz - 1) * STEPS; q++) {
    for (let p = 0; p <= (g.nx - 1) * STEPS; p++) {
      if (protectedAt(g.xMin + (p * g.cell) / STEPS, g.zMin + (q * g.cell) / STEPS) < 1) continue;
      // A slope is read 1 m to each side of its spot; a height from the points up to two cells round it.
      const i = p / STEPS, j = q / STEPS, r = 1 / g.cell;
      for (let b = Math.max(0, Math.floor(j - r) - 1); b <= Math.min(g.nz - 1, Math.floor(j + r) + 2); b++) {
        for (let a = Math.max(0, Math.floor(i - r) - 1); a <= Math.min(g.nx - 1, Math.floor(i + r) + 2); a++) out[b * g.nx + a] = 1;
      }
    }
  }
  return out;
}

/**
 * Smooths away shallow bumps and scratches but keeps the deep ones as they are.
 * @param {Grid} g @param {Float32Array} h changed in place @param {Float32Array} fixed @param {number} size metres across @param {number} keep metres high
 */
export function tidy(g, h, fixed, size, keep) {
  const soft = blur(g, h, size);
  for (let k = 0; k < h.length; k++) {
    const bump = h[k] - soft[k], kept = bump * (bump * bump) / (bump * bump + keep * keep);
    h[k] += (kept - bump) * (1 - fixed[k]);
  }
}

/** Square metres of water to 0..1: 0 at `least`, 1 at `most`, equal steps for each doubling. @param {number} least @param {number} most */
function logShare(least, most) {
  const span = Math.log(most / least);
  return (/** @type {number} */ a) => Math.max(0, Math.min(1, Math.log(a / least) / span));
}

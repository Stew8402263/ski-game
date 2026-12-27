// The baked mountain: eroded rock and snow on top of the sculpted ground.
// Checks the saved maps are skiable and make sense, and that the bake itself
// (scripts/bake/) always gives the same answer.
import { describe, it, expect } from 'vitest';
import { tuningDefaults as t } from '../src/config/tuning.js';
import { layout } from '../src/world/mountain/layout.js';
import { buildMountain } from '../src/world/mountain/mountain-build.js';
import { groundKey } from '../src/world/mountain/terrain-data.js';
import { bakedTerrain } from '../src/world/mountain/baked/terrain.js';
import { pointAlong } from '../src/world/mountain/run-path.js';
import { bakeSettings } from '../scripts/bake/settings.mjs';
import { blur, randomFrom, sampleGrid, steepness } from '../scripts/bake/grid.mjs';
import { layPillows } from '../scripts/bake/pillow.mjs';
import { windDrifts } from '../scripts/bake/drifts.mjs';
import { drainage, fillDips, flood, pointAt } from '../scripts/bake/water.mjs';
import { rainDroplets } from '../scripts/bake/droplets.mjs';
import { slump } from '../scripts/bake/thermal.mjs';
import { settleSnow } from '../scripts/bake/snow.mjs';

const plain = buildMountain(t, layout, { erosion: false }), M = buildMountain(t);
const D = /** @type {import('../src/world/mountain/terrain-data.js').TerrainData} */ (M.terrainData);
if (!D) throw new Error('The baked terrain does not fit this layout. Run: node scripts/bake/terrain.mjs');
const g = D.grid, { nx, nz, cell } = g;
/** The finished ground at every saved point, and the protected mask there. */
const ground = sampleGrid(g, M.hf.heightAt), fixed = sampleGrid(g, M.protectedAt);
const start = pointAt(g, M.lift.bottom);

/** The average of `a` where `where` is true. @param {ArrayLike<number>} a @param {(k: number) => boolean} where */
function mean(a, where) {
  let sum = 0, n = 0;
  for (let k = 0; k < a.length; k++) if (where(k)) { sum += a[k]; n++; }
  return sum / n;
}

/** Points with nothing lower among their eight neighbours. @param {Float32Array} h @param {number} w @param {number} d */
function pits(h, w, d) {
  const out = [];
  for (let j = 0; j < d; j++) {
    for (let i = 0; i < w; i++) {
      let low = Infinity;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if ((a || b) && i + a >= 0 && j + b >= 0 && i + a < w && j + b < d) low = Math.min(low, h[(j + b) * w + i + a]);
      if (low >= h[j * w + i]) out.push([i, j]);
    }
  }
  return out;
}

describe('the baked mountain', () => {
  it('was made from this layout, with these settings', () => {
    expect(bakedTerrain?.key).toBe(groundKey(layout, t.mountain));
    expect(bakedTerrain?.seed).toBe(bakeSettings.seed);
    expect([nx, nz, cell]).toEqual([381, 561, 2]);
  });
  it('changes nothing that is protected, and a lot of the rest', () => {
    let changed = 0, free = 0;
    for (let k = 0; k < D.delta.length; k++) {
      if (fixed[k] >= 1) expect(D.delta[k]).toBe(0);
      else if (fixed[k] === 0) { free++; if (Math.abs(D.delta[k]) > 1) changed++; }
    }
    expect(changed / free).toBeGreaterThan(0.75);
  });
  it('leaves protected ground exactly as it was between the saved points too', () => {
    const before = buildMountain(t, layout, { erosion: false }), a = { x: 0, y: 0, z: 0 }, b = { x: 0, y: 0, z: 0 };
    let s = 7, seen = 0;
    const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let n = 0; n < 60000; n++) {
      const x = g.xMin + r() * (nx - 1) * cell, z = g.zMin + r() * (nz - 1) * cell;
      if (M.protectedAt(x, z) < 1) continue;
      seen++;
      if (M.hf.heightAt(x, z) !== before.hf.heightAt(x, z)) throw new Error(`the height changed at ${(-x).toFixed(1)} across, ${(-z).toFixed(1)} down`);
      M.hf.normalAt(x, z, a); before.hf.normalAt(x, z, b);
      if (Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) > 1e-6) throw new Error(`the slope changed at ${(-x).toFixed(1)} across, ${(-z).toFixed(1)} down`);
    }
    expect(seen).toBeGreaterThan(8000);
  });
  it('fades in smoothly beside the protected ground', () => {
    // Changes start gently: small right beside the protected ground, whatever happens farther out.
    for (let k = 0; k < D.delta.length; k++) if (fixed[k] > 0.9 && fixed[k] < 1) expect(Math.abs(D.delta[k])).toBeLessThan(2);
  });
  it('has sensible maps everywhere', () => {
    for (const [a, most] of /** @type {[Float32Array, number][]} */ ([[D.snow, 2.55], [D.flow, 1], [D.sediment, 1]])) {
      for (const v of a) if (!(v >= 0 && v <= most)) throw new Error(`${v} is out of range`);
    }
    expect(D.flow.reduce((a, b) => Math.max(a, b), 0)).toBeGreaterThan(0.99);
    expect(mean(D.snow, (k) => fixed[k] >= 1)).toBeGreaterThan(0.8);
  });
});

describe('skiing the baked mountain', () => {
  it('has no pits: only the gondola station has nowhere lower beside it', () => {
    // Looked at every 2 m and every 4 m, on the smooth surface you ski.
    for (const step of [2, 4]) {
      const f = { cell: step, nx: 760 / step + 1, nz: 1120 / step + 1, xMin: g.xMin, zMin: g.zMin };
      const found = pits(sampleGrid(f, M.hf.heightAt), f.nx, f.nz).map(([i, j]) => [f.xMin + i * step, f.zMin + j * step]);
      const far = found.filter(([x, z]) => M.protectedAt(x, z) < 1);
      expect(far, `${step} m apart`).toEqual([]);
      expect(found.some(([x, z]) => Math.hypot(x - M.lift.bottom.x, z - M.lift.bottom.z) < 8)).toBe(true);
    }
  });
  it('slides down to the lodge from everywhere', () => {
    const { level } = flood(g, ground, start, 0.09);
    let worst = 0;
    for (let k = 0; k < ground.length; k++) if (fixed[k] < 1) worst = Math.max(worst, level[k] - ground[k]);
    expect(worst).toBeLessThan(0.05);
  });
  it('is never steeper or lumpier than the cliffs and walls that were already there', () => {
    const lump = (/** @type {typeof M} */ m, /** @type {number} */ x, /** @type {number} */ z) => {
      const h = m.hf.heightAt, c = 2 * h(x, z);
      return Math.max(Math.abs(h(x + 2, z) + h(x - 2, z) - c), Math.abs(h(x, z + 2) + h(x, z - 2) - c));
    };
    const n = { x: 0, y: 1, z: 0 };
    let bumpy = 0, count = 0, steepest = 0, worst = 0, steepBefore = 0, worstBefore = 0;
    for (let z = g.zMin + 8; z < g.zMin + 1112; z += 3) {
      for (let x = g.xMin + 8; x < g.xMin + 752; x += 3) {
        if (M.protectedAt(x, z) > 0) continue;
        M.hf.normalAt(x, z, n);
        steepest = Math.max(steepest, (Math.acos(n.y) * 180) / Math.PI);
        plain.hf.normalAt(x, z, n);
        steepBefore = Math.max(steepBefore, (Math.acos(n.y) * 180) / Math.PI);
        worstBefore = Math.max(worstBefore, lump(plain, x, z));
        const b = lump(M, x, z);
        worst = Math.max(worst, b); count++;
        if (b > 1.6) bumpy++;
      }
    }
    expect(steepest).toBeLessThan(steepBefore);
    expect(worst).toBeLessThan(worstBefore);
    expect(bumpy / count).toBeLessThan(0.02);
  });
  it('still rises beside every run, to hold you in', () => {
    let count = 0, total = 0;
    for (const p of M.ground.paths) {
      for (let s = 10; s < p.length - 10; s += 5) {
        const half = p.w[Math.round((s / p.length) * (p.count - 1))];
        for (const side of [-1, 1]) {
          const edge = pointAlong(p, s, side * half), out = pointAlong(p, s, side * (half + 36));
          if (M.protectedAt(out.x, out.z) > 0.02) continue; // another run or a tower is there
          count++;
          const up = M.hf.heightAt(out.x, out.z) - M.hf.heightAt(edge.x, edge.z), was = plain.hf.heightAt(out.x, out.z) - plain.hf.heightAt(edge.x, edge.z);
          total += up - was;
          // Where the sculpted ground hardly rose (a run just below), it may not get much worse.
          expect(up, `${p.def.name}, ${s} m along, ${side < 0 ? 'left' : 'right'}: was ${was.toFixed(1)}`).toBeGreaterThan(Math.min(4, was - 6));
        }
      }
    }
    expect(count).toBeGreaterThan(300);
    expect(total / count).toBeGreaterThan(0); // on the whole the banks are higher than before
  });
  it('is soft: gentler than the craggy mountain, with few very steep slopes', () => {
    const slope = steepness(g, ground), deg = [];
    for (let k = 0; k < slope.length; k++) if (fixed[k] === 0) deg.push((Math.atan(slope[k]) * 180) / Math.PI);
    deg.sort((a, b) => a - b);
    const middle = deg[deg.length >> 1];
    expect(middle).toBeGreaterThan(22);
    expect(middle).toBeLessThan(30); // the craggy mountain: 36
    expect(deg.filter((d) => d > 40).length / deg.length).toBeLessThan(0.12); // the craggy mountain: 0.33
  });
  it('stays clear of the gondola cable', () => {
    const c = M.lift.cable;
    for (let i = 1; i < c.length; i++) {
      for (let s = 0.02; s < 1; s += 0.02) {
        const z = c[i - 1].z + (c[i].z - c[i - 1].z) * s, y = c[i - 1].y + (c[i].y - c[i - 1].y) * s;
        if (M.protectedAt(c[0].x, z) < 1) expect(y - M.hf.heightAt(c[0].x, z), `${Math.round(-z)} m down`).toBeGreaterThan(7);
      }
    }
  });
});

describe('what the maps show', () => {
  const near = blur(g, ground, 8), hollow = (/** @type {number} */ k) => near[k] - ground[k];
  const free = (/** @type {number} */ k) => fixed[k] === 0;
  it('water gathers in gullies, not on ridges', () => {
    const wet = mean(D.flow, (k) => free(k) && hollow(k) > 1), dry = mean(D.flow, (k) => free(k) && hollow(k) < -1);
    expect(wet).toBeGreaterThan(0.2);
    expect(wet).toBeGreaterThan(dry * 8);
    // And the other way round: the streams are in hollows.
    expect(mean(Float32Array.from(ground, (_, k) => hollow(k)), (k) => free(k) && D.flow[k] > 0.4)).toBeGreaterThan(0.5);
  });
  it('snow is deep everywhere but on steep faces, and deepest in hollows', () => {
    const slope = steepness(g, blur(g, ground, 1.5)), steep = (/** @type {number} */ k) => slope[k] > Math.tan((50 * Math.PI) / 180);
    const gentle = (/** @type {number} */ k) => slope[k] < Math.tan((34 * Math.PI) / 180);
    const hollows = mean(D.snow, (k) => free(k) && hollow(k) > 1), ridges = mean(D.snow, (k) => free(k) && hollow(k) < -1);
    expect(hollows).toBeGreaterThan(ridges * 1.15);
    const open = mean(D.snow, (k) => free(k) && gentle(k));
    expect(open).toBeGreaterThan(1.8);
    expect(mean(D.snow, (k) => free(k) && steep(k))).toBeLessThan(open / 2);
  });
  it('washed-down soil settles low down', () => {
    expect(mean(D.sediment, (k) => free(k) && hollow(k) > 1)).toBeGreaterThan(3 * mean(D.sediment, (k) => free(k) && hollow(k) < -1));
  });
});

describe('the bake', () => {
  const small = { cell: 1, nx: 80, nz: 80, xMin: 0, zMin: 0 };
  /** A lumpy slope with a protected strip across the bottom. */
  const hill = () => sampleGrid(small, (x, z) => z * 0.5 + 2 * Math.sin(x * 0.4) * Math.cos(z * 0.3));
  const strip = sampleGrid(small, (_, z) => Math.max(0, Math.min(1, (20 - z) / 8)));
  const run = (/** @type {number} */ seed) => {
    const h = hill(), { settled } = rainDroplets(small, h, strip, randomFrom(seed), { ...bakeSettings.droplets, count: 4000 });
    slump(small, h, strip, bakeSettings.thermal);
    return { h, settled };
  };
  it('gives exactly the same result every time, and another one for another seed', () => {
    const a = run(7), b = run(7), c = run(8);
    expect(a.h).toEqual(b.h);
    expect(a.settled).toEqual(b.settled);
    expect(a.h).not.toEqual(c.h);
  });
  it('digs without spikes and never touches protected ground', () => {
    const before = hill(), { h } = run(7);
    let most = 0;
    for (let k = 0; k < h.length; k++) { if (strip[k] >= 1) expect(h[k]).toBe(before[k]); most = Math.max(most, Math.abs(h[k] - before[k])); }
    expect(most).toBeGreaterThan(0.3);
    expect(most).toBeLessThan(6);
  });
  it('slumps a wall that is too steep', () => {
    const free = new Float32Array(6400), h = sampleGrid(small, (x) => (x < 40 ? 0 : 20));
    slump(small, h, free, { passes: 400, talus: 1, rate: 0.35 });
    let steepest = 0, total = 0;
    for (let i = 0; i + 1 < 80; i++) steepest = Math.max(steepest, h[40 * 80 + i + 1] - h[40 * 80 + i]);
    for (const v of h) total += v;
    expect(steepest).toBeLessThan(4);
    expect(total / 6400).toBeCloseTo(10, 1); // rock moves, it doesn't vanish
  });
  it('lays snow that fills hollows more than it wears ridges down', () => {
    // A valley and a ridge of the same size, side by side.
    const h = sampleGrid(small, (x) => 8 * Math.exp(-(((x - 20) / 6) ** 2)) - 8 * Math.exp(-(((x - 60) / 6) ** 2))), all = new Float32Array(6400).fill(1);
    const before = Float32Array.from(h), row = 40 * 80;
    layPillows(small, h, all, bakeSettings.pillow);
    const filled = h[row + 60] - before[row + 60], worn = before[row + 20] - h[row + 20];
    expect(filled).toBeGreaterThan(0.5);
    expect(worn).toBeGreaterThan(0);
    expect(filled).toBeGreaterThan(worn * 1.15);
    const keep = Float32Array.from(before);
    layPillows(small, keep, new Float32Array(6400), bakeSettings.pillow);
    expect(keep).toEqual(before);
  });
  it('blows drifts that are low, line up with the wind and stay off steep faces and protected ground', () => {
    const S = bakeSettings.drifts, wide = { cell: 2, nx: 200, nz: 200, xMin: 0, zMin: 0 }, n = 40000, all = new Float32Array(n).fill(1);
    const d = windDrifts(wide, sampleGrid(wide, (_, z) => z * 0.4), all, 5, S), turn = (S.windFromDeg * Math.PI) / 180;
    let most = 0, along = 0, across = 0;
    for (const v of d) most = Math.max(most, v);
    expect(most).toBeGreaterThan(0.3);
    expect(most).toBeLessThan(1.4);
    const at = (/** @type {number} */ i, /** @type {number} */ j) => d[Math.round(j) * 200 + Math.round(i)], wx = Math.sin(turn), wz = -Math.cos(turn);
    for (let j = 10; j < 190; j++) for (let i = 10; i < 190; i++) { along += Math.abs(at(i + 4 * wx, j + 4 * wz) - at(i, j)); across += Math.abs(at(i + 4 * wz, j - 4 * wx) - at(i, j)); }
    expect(across).toBeGreaterThan(along * 1.6);
    // (Away from the border, where the slope can't be told.)
    const cliff = windDrifts(wide, sampleGrid(wide, (_, z) => z * 1.2), all, 5, S);
    for (let j = 15; j < 185; j++) for (let i = 15; i < 185; i++) expect(Math.abs(cliff[j * 200 + i])).toBeLessThan(0.02);
    expect(windDrifts(wide, new Float32Array(n), new Float32Array(n), 5, S).every((v) => v === 0)).toBe(true);
  });
  it('fills dips but leaves protected ones alone', () => {
    const h = sampleGrid(small, (_, z) => z), keep = new Float32Array(6400), a = 40 * 80 + 40, b = 60 * 80 + 40;
    h[a] = 5; h[b] = 5; keep[b] = 1;
    fillDips(small, h, 40, 0.1, keep);
    expect(h[a]).toBeGreaterThan(38);
    expect(h[b]).toBe(5);
  });
  it('sends all the water to the bottom', () => {
    const h = hill(), f = flood(small, h, 0, 0.001), area = drainage(small, f, 1.6);
    expect(area[0]).toBeCloseTo(6400, 0);
  });
  it('puts packed snow of an even depth on protected ground', () => {
    const flat = new Float32Array(6400).fill(3), snow = settleSnow(small, flat, new Float32Array(6400).fill(1), bakeSettings.snow);
    for (const v of snow) expect(v).toBeCloseTo(bakeSettings.snow.average, 4);
  });
});

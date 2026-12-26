// The baked terrain maps' format, the protected areas and the layered ground.
import { describe, it, expect } from 'vitest';
import { tuningDefaults as t } from '../src/config/tuning.js';
import { layout, toWorld } from '../src/world/mountain/layout.js';
import { buildMountain } from '../src/world/mountain/mountain-build.js';
import { createHeightfield, layerHeightfield } from '../src/world/mountain/heightfield.js';
import { encodeTerrain, decodeTerrain, groundKey } from '../src/world/mountain/terrain-data.js';
import { bakedTerrain } from '../src/world/mountain/baked/terrain.js';
import { pointAlong } from '../src/world/mountain/run-path.js';

const plain = buildMountain(t, layout, { erosion: false }), M = buildMountain(t);

describe('baked maps', () => {
  const grid = { cell: 2, nx: 9, nz: 7, xMin: -8, zMin: -6 };
  const ramp = (/** @type {number} */ s) => Float32Array.from({ length: 63 }, (_, k) => k * s);
  const data = { grid, delta: ramp(-0.35), snow: ramp(0.02), flow: ramp(1 / 63), sediment: ramp(1 / 70) };
  it('come back as they were saved', () => {
    const back = decodeTerrain(encodeTerrain(data, 'k', 1), 'k', grid);
    if (!back) throw new Error('nothing decoded');
    expect(back.grid).toEqual(grid);
    for (let k = 0; k < 63; k++) {
      expect(Math.abs(back.delta[k] - data.delta[k])).toBeLessThan(0.003);
      expect(Math.abs(back.snow[k] - data.snow[k])).toBeLessThan(0.006);
      expect(Math.abs(back.flow[k] - data.flow[k])).toBeLessThan(0.003);
    }
  });
  it('are left out when the layout has changed since', () => {
    expect(decodeTerrain(encodeTerrain(data, 'old', 1), 'new', grid)).toBe(null);
    const moved = structuredClone(layout);
    moved.runs[0].points[1][0] += 1;
    expect(groundKey(moved, t.mountain)).not.toBe(groundKey(layout, t.mountain));
  });
  it('match the layout in this version (if not: node scripts/bake/terrain.mjs)', () => {
    if (bakedTerrain) expect(/** @type {any} */ (bakedTerrain).key).toBe(groundKey(layout, t.mountain));
  });
});

describe('the ground', () => {
  it('is base plus change, and exactly the base where nothing changed', () => {
    const base = createHeightfield({ cell: 4, nx: 6, nz: 6, xMin: 0, zMin: 0 }, Float32Array.from({ length: 36 }, (_, k) => Math.sin(k)));
    const delta = new Float32Array(121);
    delta[8 * 11 + 8] = 2;
    const both = layerHeightfield(base, { grid: { cell: 2, nx: 11, nz: 11, xMin: 0, zMin: 0 }, delta });
    expect(both.heightAt(3.3, 4.1)).toBe(base.heightAt(3.3, 4.1));
    expect(both.heightAt(16, 16)).toBeCloseTo(base.heightAt(16, 16) + 2, 5);
    expect(both.sample(4, 4)).toBeCloseTo(both.heightAt(16, 16), 5);
  });
  it('has identical heights to the sculpted ground on every run, jump and station', () => {
    for (const p of M.ground.paths) {
      for (let s = 0; s <= p.length; s += 3) {
        const w = pointAlong(p, s).x, half = p.w[Math.round((s / p.length) * (p.count - 1))];
        expect(Number.isFinite(w)).toBe(true);
        for (let o = -half - 2; o <= half + 2; o += 2.7) {
          const q = pointAlong(p, s, o);
          expect(M.protectedAt(q.x, q.z), `${p.def.name} ${s} m`).toBe(1);
          expect(M.shape.heightAt(q.x, q.z), `${p.def.name} ${s} m along, ${o} across`).toBe(plain.shape.heightAt(q.x, q.z));
        }
      }
    }
    for (const at of [layout.summit.at, layout.gondola.bottom, layout.gondola.top, ...layout.buildings.map((b) => b.at), ...layout.gondola.towers.map((d) => [0, d])]) {
      const q = toWorld(at);
      expect(M.hf.heightAt(q.x, q.z)).toBe(plain.hf.heightAt(q.x, q.z));
    }
  });
});

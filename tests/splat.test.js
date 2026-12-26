// Where each kind of snow and rock lies (look/splat/weights.js) and the
// patterns inside them (layers.js).
import { describe, it, expect } from 'vitest';
import { buildMountain } from '../src/world/mountain/mountain-build.js';
import { pointAlong } from '../src/world/mountain/run-path.js';
import { bakeWeights, blur, heights, SPLAT_CELL } from '../src/look/splat/weights.js';
import { evenOut, LAYER_SIZE, rockLayer, snowLayer } from '../src/look/splat/layers.js';
import { tuning } from '../src/config/tuning.js';

/** @param {ReturnType<typeof buildMountain>} M */
function reader(M) {
  const w = bakeWeights(M, tuning.splat);
  /** The nearest point's levels, 0 to 1. @param {number} x @param {number} z */
  const at = (x, z) => {
    const i = Math.max(0, Math.min(w.nx - 1, Math.round((x - M.hf.xMin) / SPLAT_CELL))), j = Math.max(0, Math.min(w.nz - 1, Math.round((z - M.hf.zMin) / SPLAT_CELL))), k = (j * w.nx + i) * 4;
    return { groomed: w.snow[k] / 255, powder: w.snow[k + 1] / 255, ice: w.snow[k + 2] / 255, forest: w.snow[k + 3] / 255, rock: w.ground[k] / 255, dx: (w.ground[k + 1] - 127.5) / 127, dz: (w.ground[k + 2] - 127.5) / 127 };
  };
  return { w, at };
}
const M = buildMountain(tuning), { w, at } = reader(M);
/** Average level over the whole map. @param {Uint8Array} a @param {number} c */
const share = (a, c) => { let n = 0; for (let k = c; k < a.length; k += 4) if (a[k] > 127) n++; return n / (a.length / 4); };

describe('where each type lies', () => {
  it('covers the whole map, 2 m apart', () => {
    expect((w.nx - 1) * SPLAT_CELL).toBe(M.hf.xMax - M.hf.xMin);
    expect((w.nz - 1) * SPLAT_CELL).toBe(M.hf.zMax - M.hf.zMin);
  });
  it('uses the very heights the skis ride on', () => {
    const h = heights(M.sculpted, /** @type {NonNullable<typeof M.terrainData>} */ (M.terrainData).delta);
    for (let k = 0; k < h.length; k += 1237) expect(h[k]).toBeCloseTo(M.hf.heightAt(M.hf.xMin + (k % w.nx) * SPLAT_CELL, M.hf.zMin + Math.floor(k / w.nx) * SPLAT_CELL), 3);
  });
  it('the middle of every groomed run is groomed, with lines down the run, and the others are not', () => {
    for (const p of M.ground.paths) {
      let groomed = 0, n = 0;
      for (let s = 20; s < p.length - 20; s += 10) {
        const q = pointAlong(p, s, 0), g = at(q.x, q.z);
        // Where runs meet, the nearest one counts.
        const other = M.ground.paths.some((o) => o !== p && o.def.groomed !== p.def.groomed && Array.from({ length: o.count }, (_, i) => Math.hypot(o.x[i] - q.x, o.z[i] - q.z) - o.w[i]).some((d) => d < 4));
        if (other) continue;
        n++;
        if (g.groomed > 0.5) groomed++;
        if (p.def.groomed) expect(g.dx * q.dx + g.dz * q.dz).toBeGreaterThan(0.95);
      }
      expect(n).toBeGreaterThan(5);
      expect(groomed / n, p.def.name).toBe(p.def.groomed ? 1 : 0);
    }
  });
  it('every type shows somewhere, and snow covers most of the mountain', () => {
    expect(share(w.snow, 0)).toBeGreaterThan(0.03);
    expect(share(w.snow, 2)).toBeGreaterThan(0.05);
    expect(share(w.snow, 2)).toBeLessThan(0.4);
    expect(share(w.snow, 3)).toBeGreaterThan(0.03);
    expect(share(w.ground, 0)).toBeGreaterThan(0.02);
    expect(share(w.ground, 0)).toBeLessThan(0.2);
  });
  it('rock is on the steep walls, never on gentle snow', () => {
    const n = { x: 0, y: 1, z: 0 };
    let steep = 0, rocky = 0;
    for (let z = M.hf.zMin + 20; z < M.hf.zMax - 20; z += 14) {
      for (let x = M.hf.xMin + 20; x < M.hf.xMax - 20; x += 14) {
        const d = (Math.acos(M.hf.normalAt(x, z, n).y) * 180) / Math.PI, r = at(x, z).rock;
        if (d < 25) expect(r).toBeLessThan(0.35);
        if (d > 58) { steep++; if (r > 0.5) rocky++; }
      }
    }
    expect(steep).toBeGreaterThan(3);
    expect(rocky / steep).toBeGreaterThan(0.7);
  });
  it('forest floor lies round the trees', () => {
    for (let t = 0; t < M.trees.count; t += 97) expect(at(M.trees.data[t * 4], M.trees.data[t * 4 + 1]).forest).toBeGreaterThan(0.4);
  });
  it('works without the erosion maps', () => {
    const plain = reader(buildMountain(tuning, undefined, { erosion: false }));
    for (const [a, c] of /** @type {[Uint8Array, number][]} */ ([[plain.w.snow, 0], [plain.w.snow, 2], [plain.w.snow, 3], [plain.w.ground, 0]])) {
      expect(share(a, c)).toBeGreaterThan(0.01);
      expect(share(a, c)).toBeLessThan(0.5);
    }
  });
});

describe('the patterns', () => {
  const n = LAYER_SIZE;
  it('repeat without a seam', () => {
    for (const { data } of [rockLayer(), snowLayer()]) {
      for (let c = 0; c < 3; c++) {
        let seam = 0, inside = 0;
        for (let j = 0; j < n; j++) {
          seam += Math.abs(data[j * n * 4 + c] - data[(j * n + n - 1) * 4 + c]) + Math.abs(data[j * 4 + c] - data[((n - 1) * n + j) * 4 + c]);
          for (const m of [31, 97, 160, 201]) inside += (Math.abs(data[(j * n + m) * 4 + c] - data[(j * n + m + 1) * 4 + c]) + Math.abs(data[(m * n + j) * 4 + c] - data[((m + 1) * n + j) * 4 + c])) / 4;
        }
        expect(seam).toBeLessThan(inside * 2.5 + n);
      }
    }
  });
  it('evenOut spreads values evenly and keeps their order', () => {
    const v = Float32Array.from({ length: 5000 }, (_, i) => (i / 5000) ** 3);
    evenOut(v);
    expect(v[2500]).toBeCloseTo(0.5, 1);
    for (let i = 1; i < v.length; i++) expect(v[i]).toBeGreaterThanOrEqual(v[i - 1]);
  });
  it('blur keeps a flat map flat and the total the same', () => {
    expect(Math.max(...blur(new Float32Array(400).fill(3), 20, 20, 2))).toBeCloseTo(3, 4);
    const one = new Float32Array(400); one[210] = 1;
    expect(blur(one, 20, 20, 2).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 4);
  });
});

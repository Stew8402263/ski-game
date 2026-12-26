// Checks the real mountain, built from layout.js: if a change to the layout
// makes somewhere unskiable, one of these fails and says where.
import { describe, it, expect } from 'vitest';
// @ts-ignore Node's types aren't installed; vitest runs in Node so this works.
import { readFileSync } from 'node:fs';
import { tuningDefaults as t } from '../src/config/tuning.js';
import { layout, toWorld } from '../src/world/mountain/layout.js';
import { buildMountain } from '../src/world/mountain/mountain-build.js';
import { pointAlong, monotoneCurve } from '../src/world/mountain/run-path.js';
import { edgeRise, drainTo } from '../src/world/mountain/terrain-build.js';
import { jumpHeight, buildingSpot } from '../src/world/mountain/jumps.js';
import { hash2 } from '../src/world/mountain/masks.js';
import { skiRoute } from '../scripts/mountain/sim.mjs';
import { dropSkier } from '../scripts/mountain/drops.mjs';
import { ROUTES } from '../scripts/mountain/lines.mjs';

const M = buildMountain(t);
const { paths, grid, heights, runMask } = M.ground;
/** @param {string} name */
const path = (name) => /** @type {(typeof paths)[number]} */ (paths.find((p) => p.def.name === name));

describe('layout', () => {
  it('gives everything its own name', () => {
    const names = [...layout.runs, ...layout.peaks, ...layout.buildings, ...layout.junctions, ...layout.runs.flatMap((r) => [...(r.jumps || []), ...(r.islands || []), ...(r.cliffs || [])])].map((o) => o.name);
    expect(new Set(names).size).toBe(names.length);
  });
  it('has three main routes from the summit to the gondola', () => {
    const main = layout.runs.filter((r) => ['easy', 'trees', 'steep'].includes(r.kind));
    expect(main.length).toBe(3);
    for (const r of main) {
      expect(r.points[0].slice(0, 3)).toEqual(main[0].points[0].slice(0, 3));
      expect(r.points[r.points.length - 1].slice(0, 3)).toEqual(main[0].points[main[0].points.length - 1].slice(0, 3));
    }
  });
  it('starts and ends every link and hidden run on another run', () => {
    for (const r of layout.runs) {
      if (r.kind !== 'link' && r.kind !== 'hidden') continue;
      for (const end of [r.points[0], r.points[r.points.length - 1]]) {
        const joins = layout.runs.some((o) => o !== r && o.points.some((p) => p[0] === end[0] && p[1] === end[1] && p[2] === end[2]));
        expect(joins, `${r.name} at ${end}`).toBe(true);
      }
    }
  });
  it('uses the same height wherever two runs share a point', () => {
    /** @type {Map<string, number>} */
    const at = new Map();
    for (const r of layout.runs) {
      for (const [a, d, h] of r.points) {
        const k = `${a},${d}`;
        expect(at.get(k) ?? h, `${r.name} at ${k}`).toBe(h);
        at.set(k, h);
      }
    }
  });
  it('is called the same thing on the page', () => {
    const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    expect(html).toContain(layout.name);
    expect(html).not.toContain('Snowbird');
  });
});

describe('ground', () => {
  it('goes down all the way along every run', () => {
    for (const p of paths) {
      for (let s = 12; s < p.length; s += 12) {
        const a = pointAlong(p, s - 12), b = pointAlong(p, s);
        const drop = M.hf.heightAt(a.x, a.z) - M.hf.heightAt(b.x, b.z);
        // The skier coasts to a stop on anything flatter than about 3°. Rollers may level it briefly.
        expect(drop, `${p.def.name}, ${s} m along`).toBeGreaterThan(-0.6);
      }
      for (let s = 60; s < p.length; s += 20) {
        const a = pointAlong(p, s - 60), b = pointAlong(p, s);
        expect((M.hf.heightAt(a.x, a.z) - M.hf.heightAt(b.x, b.z)) / 60, `${p.def.name}, ${s} m along`).toBeGreaterThan(0.055);
      }
    }
  });
  it('has no dips: only the gondola station has nowhere lower beside it', () => {
    const { nx, nz, xMin, zMin, cell } = grid, pits = [];
    for (let j = 0; j < nz; j++) {
      for (let i = 0; i < nx; i++) {
        let lowest = Infinity;
        for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if ((a || b) && i + a >= 0 && j + b >= 0 && i + a < nx && j + b < nz) lowest = Math.min(lowest, heights[(j + b) * nx + i + a]);
        if (lowest >= heights[j * nx + i]) pits.push([xMin + i * cell, zMin + j * cell]);
      }
    }
    expect(pits.length).toBe(1);
    expect(Math.hypot(pits[0][0] - M.lift.bottom.x, pits[0][1] - M.lift.bottom.z)).toBeLessThan(8);
  });
  it('raises the outside of bends', () => {
    // Homeward's first long bend turns right on the map, so left when skiing down… its outside is the map's left (+x).
    const p = path('Homeward'), s = p.knots[3], a = pointAlong(p, s, -10), b = pointAlong(p, s, 10);
    const [left, right] = [M.hf.heightAt(a.x, a.z), M.hf.heightAt(b.x, b.z)];
    expect(Math.abs(left - right)).toBeGreaterThan(1.5);
    const mid = pointAlong(p, s), before = pointAlong(p, s - 60), after = pointAlong(p, s + 60);
    // The inside of the bend is towards the middle of the two ends.
    const inside = { x: (before.x + after.x) / 2 - mid.x, z: (before.z + after.z) / 2 - mid.z };
    const towardsA = inside.x * (a.x - mid.x) + inside.z * (a.z - mid.z);
    expect(towardsA > 0 ? right > left : left > right).toBe(true);
  });
  it('drops off the cliff onto a steep landing', () => {
    const p = path('The Plunge'), cliff = layout.runs[2].cliffs?.[0];
    if (!cliff) throw new Error('no cliff');
    const h = (/** @type {number} */ s) => { const q = pointAlong(p, s); return M.hf.heightAt(q.x, q.z); };
    expect(h(cliff.along - 2) - h(cliff.along + cliff.run + 4)).toBeGreaterThan(cliff.drop * 0.8);
    const landing = (h(cliff.along + 14) - h(cliff.along + 34)) / 20;
    expect(Math.atan(landing) * 180 / Math.PI).toBeGreaterThan(18);
  });
  it('rises outside the runs instead of falling away', () => {
    for (const kind of /** @type {const} */ (['forest', 'rock', 'bowl'])) {
      expect(edgeRise(kind, 0)).toBeCloseTo(0);
      for (let e = 1; e < 120; e++) expect(edgeRise(kind, e)).toBeGreaterThan(edgeRise(kind, e - 1));
      expect(edgeRise(kind, 45)).toBeGreaterThan(12);
    }
  });
  it('fills a pit so it drains', () => {
    const h = new Float32Array(25).fill(10);
    h[0] = 0; h[12] = 2;
    drainTo({ nx: 5, nz: 5, cell: 4 }, h, 0, 0.1);
    expect(h[12]).toBeGreaterThan(0.8);
    expect(h[24]).toBeGreaterThanOrEqual(10);
    h[12] = -5;
    drainTo({ nx: 5, nz: 5, cell: 4 }, h, 0, 0.1);
    expect(h[12]).toBeGreaterThan(10);
  });
  it('never overshoots between run points', () => {
    const f = monotoneCurve([0, 10, 12, 40], [100, 60, 59, 10]);
    for (let x = 1; x <= 40; x++) expect(f(x)).toBeLessThanOrEqual(f(x - 1) + 1e-9);
  });
});

describe('what stands on the mountain', () => {
  it('has no trees on the runs', () => {
    expect(M.trees.count).toBeGreaterThan(500);
    let on = 0;
    for (let k = 0; k < M.trees.count; k++) if (M.onRun(M.trees.data[k * 4], M.trees.data[k * 4 + 1])) on++;
    expect(on).toBe(0);
  });
  it('keeps the towers and buildings off the runs', () => {
    M.lift.towers.forEach((o, i) => expect(M.onRun(o.x, o.z), `tower ${i}`).toBe(false));
    for (const b of layout.buildings) { const at = buildingSpot(b); expect(M.onRun(at.x, at.z), b.name).toBe(false); }
  });
  it('puts trees in every island', () => {
    for (const p of paths) {
      for (const o of p.def.islands || []) {
        const at = pointAlong(p, o.along, o.offset);
        const near = M.trees.near(at.x, at.z, 30, []).filter((k) => Math.hypot(M.trees.data[k * 4] - at.x, M.trees.data[k * 4 + 1] - at.z) < o.length / 2);
        expect(near.length, o.name).toBeGreaterThan(3);
      }
    }
  });
  it('has a park with three jumps, two rails and a box', () => {
    expect(M.jumps.filter((j) => /^Park /.test(j.name)).length).toBe(3);
    expect(M.rails.filter((r) => /rail/i.test(r.name)).length).toBe(2);
    expect(M.rails.filter((r) => /box/i.test(r.name)).length).toBe(1);
    for (const r of M.rails) for (const s of [r.s0, r.s1]) expect(M.onRun(r.x, -s), r.name).toBe(true);
  });
  it('points each jump down its run', () => {
    for (const j of M.jumps) {
      expect(jumpHeight(j, j.x - j.dx * 0.3, j.z - j.dz * 0.3), j.name).toBeGreaterThan(j.k.height * 0.7);
      expect(jumpHeight(j, j.x + j.dx * (j.k.back + 0.5), j.z + j.dz * (j.k.back + 0.5)), j.name).toBe(0);
      expect(M.onRun(j.x, j.z), j.name).toBe(true);
      expect(M.hf.heightAt(j.x, j.z) - M.hf.heightAt(j.x + j.dx * 20, j.z + j.dz * 20), `landing of ${j.name}`).toBeGreaterThan(1.5);
    }
  });
  it('hides its secrets on the hidden runs', () => {
    expect(layout.secrets.length).toBe(2);
    for (const s of layout.secrets) {
      const at = toWorld(s.at), run = path(s.name);
      let d = Infinity;
      for (let i = 0; i < run.count; i++) d = Math.min(d, Math.hypot(run.x[i] - at.x, run.z[i] - at.z));
      expect(d, s.name).toBeLessThan(s.radius);
      for (const p of paths) if (p !== run) for (let i = 0; i < p.count; i++) expect(Math.hypot(p.x[i] - at.x, p.z[i] - at.z), `${s.name} from ${p.def.name}`).toBeGreaterThan(s.radius);
    }
  });
  it('marks runs in the mask', () => {
    for (const p of paths) { const a = pointAlong(p, 40); expect(M.onRun(a.x, a.z), p.def.name).toBe(true); }
    expect(runMask.some((v) => v === 0)).toBe(true);
  });
});

describe('skiing it', () => {
  it.each(Object.keys(ROUTES))('%s: top to bottom without a crash, in 50 to 90 seconds', (name) => {
    const r = skiRoute(M, name);
    expect(r.log.filter((l) => /TREE|EDGE|Crash/.test(l))).toEqual([]);
    expect(r.slow).toBe(0);
    expect(r.time).toBeGreaterThan(50);
    expect(r.time).toBeLessThan(90);
  });
  it('gets everyone to the gondola, wherever they start', () => {
    for (let k = 0; k < 60; k++) {
      const x = M.bounds.xMin + 10 + hash2(k, 1, 77) * (M.bounds.xMax - M.bounds.xMin - 20);
      const z = M.bounds.zMin + 10 + hash2(k, 2, 77) * (M.bounds.zMax - M.bounds.zMin - 20);
      const r = dropSkier(M, x, z);
      expect(r.ok && !r.fellThrough, `from ${-x | 0}, ${-z | 0}`).toBe(true);
    }
  }, 60000); // a long simulation: a busy computer needs more than the usual 5 seconds
});

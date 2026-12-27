// The mountain's dressing: the saved trees and boulders fit this mountain,
// leave the runs alone and are good to ski, and the wave function collapse
// that planned them keeps its rules.
import { describe, it, expect } from 'vitest';
import { tuningDefaults as t } from '../src/config/tuning.js';
import { layout } from '../src/world/mountain/layout.js';
import { buildMountain } from '../src/world/mountain/mountain-build.js';
import { bakedTerrain } from '../src/world/mountain/baked/terrain.js';
import { savedDressing } from '../src/world/mountain/dressing/saved.js';
import { decodePlanting, dressingKey, encodePlanting } from '../src/world/mountain/dressing/codec.js';
import { loadDressing, postsNear } from '../src/world/mountain/dressing/index.js';
import { STONES } from '../src/world/mountain/dressing/shapes.js';
import { snowline, stoneGeometry } from '../src/look/rocks.js';
import { pineGeometry, snagGeometry } from '../src/look/pine.js';
import { randomFrom } from '../scripts/bake/grid.mjs';
import { dressingSettings, TILES } from '../scripts/bake/dressing/settings.mjs';
import { besideBits, tileIndex } from '../scripts/bake/dressing/tiles.mjs';
import { collapse, fits } from '../scripts/bake/dressing/wfc.mjs';
import { checkDressing } from '../scripts/bake/dressing/check.mjs';
import { surveyMountain } from '../scripts/bake/dressing/survey.mjs';

const T = t.mountain, plain = buildMountain(t, layout, { wfc: false }), M = buildMountain(t);
if (!M.dressing || !savedDressing) throw new Error('The saved dressing does not fit this mountain. Run: node scripts/bake/dressing.mjs');
const D = M.dressing, saved = savedDressing, tiles = Uint8Array.from(saved.tiles.map, (c) => parseInt(c, 16));
const parts = { layout, T, ground: plain.ground, hf: plain.hf, trees: plain.trees, protectedAt: plain.protectedAt };

describe('the saved dressing', () => {
  it('was made for this layout and this baked terrain', () => {
    expect(saved.key).toBe(dressingKey(layout, T, bakedTerrain));
    expect(JSON.stringify(saved).length).toBeLessThan(250 * 1024);
  });
  it('is refused when it is out of date', () => {
    const moved = { ...layout, park: { ...layout.park, start: [109, 575] } };
    expect(loadDressing({ ...parts, layout: moved })).toBe(null);
    expect(loadDressing({ ...parts, T: { ...T, ridgeHeight: T.ridgeHeight + 1 } })).toBe(null);
    const terrain = /** @type {NonNullable<typeof bakedTerrain>} */ (bakedTerrain);
    expect(dressingKey(layout, T, { ...terrain, delta: `B${terrain.delta.slice(1)}` })).not.toBe(saved.key);
    expect(loadDressing(parts, null)).toBe(null);
  });
  it('leaves every tree on protected ground exactly as it was, and adds nothing there', () => {
    const before = plain.trees.data, now = M.trees.data, looks = /** @type {Float32Array} */ (D.trees.looks);
    let kept = 0;
    for (let k = 0; k < M.trees.count; k++) {
      const old = looks[k * 5];
      if (old >= 0) { kept++; for (let c = 0; c < 4; c++) expect(now[k * 4 + c]).toBe(before[old * 4 + c]); }
      else expect(M.protectedAt(now[k * 4], now[k * 4 + 1])).toBe(0);
    }
    let should = 0;
    for (let k = 0; k < plain.trees.count; k++) if (plain.protectedAt(before[k * 4], before[k * 4 + 1]) > 0) should++;
    expect(kept).toBe(should);
    for (const o of D.obstacles) expect(M.protectedAt(o.x, o.z)).toBeLessThan(0.05);
  });
  it('is off when asked, and works without the eroded ground', () => {
    expect(plain.dressing).toBe(null);
    const flat = buildMountain(t, layout, { erosion: false });
    expect(flat.trees.count).toBeGreaterThan(plain.trees.count);
    for (let k = 0; k < flat.trees.count; k += 37) expect(flat.trees.data[k * 4 + 2]).toBeCloseTo(flat.hf.heightAt(flat.trees.data[k * 4], flat.trees.data[k * 4 + 1]), 2);
  });
  it('plants no trees on cliffs or above the tree line', () => {
    const n = { x: 0, y: 1, z: 0 }, looks = /** @type {Float32Array} */ (D.trees.looks), L = dressingSettings.land;
    for (let k = 0; k < M.trees.count; k++) {
      if (looks[k * 5] >= 0) continue;
      const [x, z, y] = M.trees.data.subarray(k * 4, k * 4 + 3);
      expect(y).toBeLessThan(L.treeLine + L.treeLineFade + L.treeLineWander * 2);
      expect(Math.acos(M.hf.normalAt(x, z, n).y) * 180 / Math.PI).toBeLessThan(L.treeTooSteep + 1);
    }
  });
  it('packs and unpacks to the same places', () => {
    const p = decodePlanting(saved, M.ground.grid), again = encodePlanting(p, M.ground.grid);
    expect(again).toEqual({ trees: saved.trees, rocks: saved.rocks, scrub: saved.scrub, dense: saved.dense });
  });
  it('follows the rules for which tiles may touch, with every kind there', () => {
    expect(saved.tiles.names).toEqual([...TILES]);
    expect(fits(tiles, saved.tiles.nx, besideBits(dressingSettings.beside))).toBe(true);
    for (const name of TILES) expect(tiles.includes(tileIndex[name]), name).toBe(true);
  });
  it('is good to ski: ways in and out, wide glades, kickers that throw you, lines that work', () => {
    const r = checkDressing({
      S: surveyMountain(plain), planting: decodePlanting(saved, M.ground.grid), tiles, beside: besideBits(dressingSettings.beside),
      grid: { size: saved.tiles.size, nx: saved.tiles.nx, nz: saved.tiles.nz, xMin: M.hf.xMin, zMin: M.hf.zMin },
      lines: saved.lines, kickers: saved.kickers, protectedAt: M.protectedAt, world: M, settings: dressingSettings,
    });
    expect(r.problems).toEqual([]);
  }, 60000);
});

describe('boulders', () => {
  it('are found near you exactly as a full search would', () => {
    /** @type {typeof D.obstacles} */ const out = [];
    for (let k = 0; k < D.obstacles.length; k += 9) {
      const x = D.obstacles[k].x + 3, z = D.obstacles[k].z - 2;
      out.length = 0;
      D.bouldersNear(x, z, 4, out);
      const all = D.obstacles.filter((o) => Math.hypot(o.x - x, o.z - z) < 4 + o.radius);
      expect(new Set(out)).toEqual(new Set(all));
      expect(out.length).toBe(all.length);
    }
    expect(postsNear([])).toBeTypeOf('function');
  });
  it('are drawn as big as what you crash into', () => {
    for (let kind = 1; kind < STONES.length; kind++) {
      const S = STONES[kind], stone = stoneGeometry(t.lookTrees, kind, S), at = snowline(stone);
      stone.computeBoundingBox();
      expect(stone.boundingBox?.max.y).toBeCloseTo(S.tall, 2);
      expect(stone.boundingBox?.min.y, 'carries on under the snow').toBeLessThan(-0.15);
      expect(at.along).toBeCloseTo(S.wide, 2);
      expect(at.across).toBeCloseTo(S.reach, 2);
    }
  });
  it('the small ones, which you ski through, are low', () => {
    const p = decodePlanting(saved, M.ground.grid);
    for (const r of p.rocks) if (!STONES[r.kind].solid) expect(r.size * STONES[r.kind].tall).toBeLessThan(0.45);
  });
});

describe('the tree models', () => {
  it('get simpler further away, and are 1 m tall', () => {
    const tris = [0, 1, 2, 3].map((d) => pineGeometry(t.lookTrees, 3, /** @type {0 | 1 | 2 | 3} */ (d)).getAttribute('position').count / 3);
    for (let d = 1; d < 4; d++) expect(tris[d]).toBeLessThan(tris[d - 1]);
    expect(tris[3]).toBeLessThan(16);
    for (const g of [snagGeometry(0), pineGeometry(t.lookTrees, 3, 3, true)]) { g.computeBoundingBox(); expect(g.boundingBox?.max.y).toBeCloseTo(1, 1); }
  });
});

describe('wave function collapse', () => {
  /** Three kinds in a chain: 0 beside 1, 1 beside 2, never 0 beside 2. */
  const chain = [0b011, 0b111, 0b110];
  /** @param {number} seed @param {Partial<import('../scripts/bake/dressing/wfc.mjs').Puzzle>} [o] */
  const solve = (seed, o = {}) => collapse({ nx: 12, nz: 9, kinds: 3, beside: chain, allowed: new Uint32Array(108).fill(0b111), weights: new Float32Array(324).fill(1), likes: () => 1, chance: randomFrom(seed), backtracks: 500, ...o });
  it('keeps the rules and what was fixed beforehand', () => {
    const allowed = new Uint32Array(108).fill(0b111);
    allowed[0] = 0b001; allowed[107] = 0b100;
    for (let seed = 1; seed < 8; seed++) {
      const r = solve(seed, { allowed });
      if (!r) throw new Error('no answer');
      expect(fits(r.tiles, 12, chain)).toBe(true);
      expect(r.tiles[0]).toBe(0); expect(r.tiles[107]).toBe(2);
    }
  });
  it('gives the same answer for the same seed', () => {
    expect(solve(5)?.tiles).toEqual(solve(5)?.tiles);
    expect(solve(5)?.tiles).not.toEqual(solve(6)?.tiles);
  });
  it('backs out of dead ends, and says so when there is no answer', () => {
    // Rules made up at random: many of them lead into corners.
    let undone = 0;
    for (let seed = 1; seed < 200 && undone < 5; seed++) {
      const chance = randomFrom(seed), rules = new Array(7).fill(0);
      for (let i = 0; i < 7; i++) for (let j = i; j < 7; j++) if (chance() < 0.42) { rules[i] |= 1 << j; rules[j] |= 1 << i; }
      const r = solve(seed, { nx: 9, nz: 9, kinds: 7, beside: rules, allowed: new Uint32Array(81).fill(127), weights: new Float32Array(567).fill(1) });
      if (r) { undone += r.backtracks; expect(fits(r.tiles, 9, rules)).toBe(true); }
    }
    expect(undone).toBeGreaterThan(0);
    const three = [0b110, 0b101, 0b011];
    expect(solve(1, { nx: 4, nz: 4, beside: three, allowed: new Uint32Array(16).fill(0b111), weights: new Float32Array(48).fill(1) })).toBe(null);
  });
});

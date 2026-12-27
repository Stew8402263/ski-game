import { describe, it, expect, vi, afterEach } from 'vitest';
import { createExplored, recordJump, loadSecrets, saveSecrets } from '../src/world/mountain/explore.js';
import { touching, hitObstacles, treesAround } from '../src/motion/snow/obstacles.js';
import { createSkierState } from '../src/motion/state.js';
import { planeTerrain } from '../src/world/terrain-shape.js';
import { tuningDefaults } from '../src/config/tuning.js';

const bounds = { xMin: -500, xMax: 500, zMin: -500, zMax: 500 };

describe('exploring', () => {
  it('marks cells near you as found', () => {
    const e = createExplored(bounds, 50);
    expect(e.found(0, 0)).toBe(false);
    expect(e.mark(0, 0, 100)).toBe(true);
    expect(e.found(0, 0)).toBe(true);
    expect(e.found(60, 0)).toBe(true);
    expect(e.found(400, 400)).toBe(false);
    expect(e.mark(0, 0, 100)).toBe(false); // nothing new
    expect(e.fraction()).toBeGreaterThan(0);
    expect(e.fraction()).toBeLessThan(0.2);
  });
  it('ignores places off the map', () => {
    const e = createExplored(bounds, 50);
    expect(e.mark(5000, 5000, 100)).toBe(false);
    expect(e.found(5000, 5000)).toBe(false);
  });
  it('saves and loads', () => {
    const a = createExplored(bounds, 50);
    a.mark(-300, 200, 120);
    a.mark(250, -100, 60);
    const b = createExplored(bounds, 50);
    b.load(a.save());
    expect([...b.cells]).toEqual([...a.cells]);
  });
  it('counts only the spots that matter towards the share found', () => {
    const e = createExplored(bounds, 50, [{ x: 0, z: 0 }, { x: 5, z: 5 }, { x: 300, z: 300 }]);
    e.mark(-400, -400, 60);
    expect(e.fraction()).toBe(0);
    e.mark(0, 0, 10);
    expect(e.fraction()).toBe(0.5); // two spots share a cell
    e.mark(300, 300, 10);
    expect(e.fraction()).toBe(1);
  });
  it('ignores broken saves', () => {
    const e = createExplored(bounds, 50);
    e.load('nonsense,1,2');
    expect(e.fraction()).toBe(0);
  });
});

describe('hidden spots', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('remembers the ones you found, and copes with a broken save', () => {
    /** @type {Record<string, string>} */
    const store = {};
    vi.stubGlobal('localStorage', { getItem: (/** @type {string} */ k) => store[k] ?? null, setItem: (/** @type {string} */ k, /** @type {string} */ v) => { store[k] = v; } });
    expect(loadSecrets().size).toBe(0);
    saveSecrets(new Set(['hollow']));
    expect([...loadSecrets()]).toEqual(['hollow']);
    for (const k of Object.keys(store)) store[k] = '{broken';
    expect(loadSecrets().size).toBe(0);
  });
});

describe('records', () => {
  it('keeps the longest jump and highest drop', () => {
    /** @type {import('../src/world/mountain/explore.js').Records} */
    const r = { jump: null, drop: null };
    expect(recordJump(r, { x: 0, y: 10, z: 0 }, { x: 30, y: 2, z: 40 })).toBe(true);
    expect(r.jump?.value).toBeCloseTo(50);
    expect(r.drop?.value).toBeCloseTo(8);
    expect(recordJump(r, { x: 0, y: 10, z: 0 }, { x: 3, y: 9, z: 4 })).toBe(false);
    expect(recordJump(r, { x: 0, y: 30, z: 0 }, { x: 3, y: 9, z: 4 })).toBe(true);
    expect(r.drop?.value).toBeCloseTo(21);
    expect(r.jump?.value).toBeCloseTo(50);
  });
});

describe('trees', () => {
  const t = () => /** @type {typeof tuningDefaults} */ (JSON.parse(JSON.stringify(tuningDefaults)));
  const tree = { x: 0, z: -10, top: 6, height: 6, radius: 0.6, trunk: 0.5 };
  it('hits a trunk at ground level, not when flying over the top', () => {
    const terrain = planeTerrain(0);
    const s = createSkierState(terrain, 0.2, -10);
    expect(touching(s, [tree], t().bump)).not.toBe(null);
    s.y = 5;
    expect(touching(s, [tree], t().bump)).toBe(null);
    const far = createSkierState(terrain, 3, -10);
    expect(touching(far, [tree], t().bump)).toBe(null);
  });
  it('a light touch only nudges you round; a hard hit crashes', () => {
    const terrain = { ...planeTerrain(0), trees: [tree] };
    const tun = t();
    const soft = createSkierState(terrain, 0.2, -9.6);
    soft.vz = -tun.bump.softSpeed * 0.6;
    expect(hitObstacles(soft, terrain, tun)).toBe(false);
    expect(soft.fallTimer).toBe(0);
    expect(soft.bump).toBeGreaterThan(0);
    const hard = createSkierState(terrain, 0.1, -9.6);
    hard.vz = -(tun.bump.crashSpeed + 6);
    expect(hitObstacles(hard, terrain, tun)).toBe(true);
    expect(Math.hypot(hard.x - tree.x, hard.z - tree.z)).toBeGreaterThan(tree.trunk);
    expect(hard.fallTimer).toBeGreaterThan(0);
    expect(hard.crash?.cause).toBe('tree');
    expect(hard.landed?.grade).toBe('Crash');
  });
  it('reads trees from either kind of world', () => {
    const list = [tree];
    expect(treesAround(/** @type {any} */ ({ trees: list }), 0, 0, 4)).toBe(list);
    expect(treesAround(/** @type {any} */ ({ treesNear: () => list }), 0, 0, 4)).toBe(list);
  });
});

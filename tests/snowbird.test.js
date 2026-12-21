import { describe, it, expect } from 'vitest';
import { createHeightfield, insidePolygon } from '../src/world/snowbird/heightfield.js';
import { fillPolygons, stampLines, maskAt, placeTrees, nearLine, hash2 } from '../src/world/snowbird/masks.js';
import { buildLiftLine, cablePoint, liftAt } from '../src/world/snowbird/lift-line.js';
import { createRiding } from '../src/world/snowbird/riding.js';
import { tuningDefaults } from '../src/config/tuning.js';

/**
 * A small test heightfield: a plane rising `rise` metres per metre to the south (+z).
 * @param {number} [rise]
 */
function plane(rise = 0.3) {
  const nx = 41, nz = 41, cell = 8;
  const meta = { cell, nx, nz, xMin: -160, zMin: -160, base: 2000, scale: 0.1, origin: { lat: 0, lon: 0 }, metresPerDegree: { lat: 1, lon: 1 } };
  const data = new Uint16Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) data[j * nx + i] = Math.round((100 + j * cell * rise) / meta.scale);
  return createHeightfield(meta, data, 2000);
}

const T = () => /** @type {typeof tuningDefaults} */ (JSON.parse(JSON.stringify(tuningDefaults)));

describe('heightfield', () => {
  it('reads grid points exactly, with the offset taken off', () => {
    const hf = plane();
    expect(hf.sample(0, 0)).toBeCloseTo(100, 5);
    expect(hf.heightAt(-160, -160)).toBeCloseTo(100, 5);
    expect(hf.xMax).toBe(160);
  });
  it('is smooth and exact on a plane between grid points', () => {
    const hf = plane(0.3);
    // z = 3 is 163 m from zMin: 100 + 163 × 0.3.
    expect(hf.heightAt(1.7, 3)).toBeCloseTo(100 + 163 * 0.3, 1);
  });
  it('gives an upward normal tilted against the rise', () => {
    const hf = plane(0.5);
    const n = hf.normalAt(0, 0, { x: 0, y: 0, z: 0 });
    expect(n.y).toBeGreaterThan(0.8);
    expect(n.z).toBeLessThan(0); // ground rises to +z, so it faces -z
    expect(Math.hypot(n.x, n.y, n.z)).toBeCloseTo(1, 5);
  });
  it('clamps outside the map instead of failing', () => {
    const hf = plane();
    expect(Number.isFinite(hf.heightAt(-1e5, 1e5))).toBe(true);
  });
  it('tests points inside outlines', () => {
    const sq = [[0, 0], [10, 0], [10, 10], [0, 10]];
    expect(insidePolygon(5, 5, sq)).toBe(true);
    expect(insidePolygon(15, 5, sq)).toBe(false);
  });
});

describe('masks', () => {
  it('fills polygons and stamps lines', () => {
    const hf = plane();
    const m = new Uint8Array(hf.nx * hf.nz);
    fillPolygons(hf, [[[-40, -40], [40, -40], [40, 40], [-40, 40]]], m, 1);
    expect(maskAt(hf, m, 0, 0)).toBe(1);
    expect(maskAt(hf, m, 100, 100)).toBe(0);
    const r = new Uint8Array(hf.nx * hf.nz);
    stampLines(hf, [[[-150, 120], [150, 120]]], 10, r, 2);
    expect(maskAt(hf, r, 0, 120)).toBe(2);
    expect(maskAt(hf, r, 0, 60)).toBe(0);
  });
  it('hashes are repeatable and between 0 and 1', () => {
    for (let i = 0; i < 50; i++) {
      const h = hash2(i, i * 3, 1);
      expect(h).toBeGreaterThanOrEqual(0);
      expect(h).toBeLessThan(1);
      expect(hash2(i, i * 3, 1)).toBe(h);
    }
  });
  it('places trees in forests, never on runs or near lifts', () => {
    const hf = plane(0.2);
    const runs = new Uint8Array(hf.nx * hf.nz);
    stampLines(hf, [[[0, -160], [0, 160]]], 12, runs, 1);
    const forest = new Uint8Array(hf.nx * hf.nz).fill(1);
    const lift = [[[-100, -160], [-100, 160]]];
    const trees = placeTrees(hf, runs, forest, lift, {
      spacing: 10, forestDensity: 1, openDensity: 0, treeLine: 1e9, maxSlopeDeg: 60, minSize: 1, maxSize: 1,
    });
    expect(trees.count).toBeGreaterThan(200);
    for (let t = 0; t < trees.count; t++) {
      const x = trees.data[t * 4], z = trees.data[t * 4 + 1];
      expect(maskAt(hf, runs, x, z)).toBe(0);
      expect(nearLine(x, z, lift, 15)).toBe(false);
    }
    const list = trees.near(60, 0, 30, []);
    expect(list.length).toBeGreaterThan(0);
  });
  it('keeps trees below the tree line', () => {
    const hf = plane(0.3);
    const none = new Uint8Array(hf.nx * hf.nz);
    const forest = new Uint8Array(hf.nx * hf.nz).fill(1);
    const trees = placeTrees(hf, none, forest, [], {
      spacing: 10, forestDensity: 1, openDensity: 0, treeLine: 150, maxSlopeDeg: 60, minSize: 1, maxSize: 1,
    });
    for (let t = 0; t < trees.count; t++) expect(trees.data[t * 4 + 2]).toBeLessThanOrEqual(150);
  });
});

const liftOpts = { towerSpacing: 60, towerHeight: 12, stationHeight: 6, clearance: 8, exitDistance: 20 };

describe('lift line', () => {
  it('runs from the low end to the high end, whichever way it was drawn', () => {
    const hf = plane(0.3);
    const l = buildLiftLine({ name: 'Test', kind: 'chair_lift', pts: [[0, 140], [0, -140]] }, hf, liftOpts);
    expect(l.bottom.z).toBe(-140);
    expect(l.top.z).toBe(140);
    expect(l.top.y).toBeGreaterThan(l.bottom.y);
    expect(l.towers.length).toBeGreaterThan(2);
  });
  it('keeps the cable above the snow and measures its length', () => {
    const hf = plane(0.3);
    const l = buildLiftLine({ name: 'Test', kind: 'gondola', pts: [[0, -140], [0, 140]] }, hf, liftOpts);
    for (let d = 0; d <= l.length; d += 5) {
      const p = cablePoint(l, d);
      // Lower only at the stations, where you get on and off.
      const want = d < 20 || d > l.length - 20 ? liftOpts.stationHeight : liftOpts.clearance;
      expect(p.y - hf.heightAt(p.x, p.z)).toBeGreaterThan(want - 0.5);
    }
    expect(l.length).toBeGreaterThan(280);
    const end = cablePoint(l, l.length + 100);
    expect(end.z).toBeCloseTo(140, 5);
  });
  it('drops you just past the top, facing downhill', () => {
    const hf = plane(0.3);
    const l = buildLiftLine({ name: 'Test', kind: 'gondola', pts: [[0, -140], [0, 100]] }, hf, liftOpts);
    expect(l.exit.z).toBeCloseTo(120, 5);
    // Downhill is -z: heading atan2(x, -z) ≈ 0.
    expect(Math.abs(l.exitHeading)).toBeLessThan(0.1);
  });
  it('finds the lift whose bottom station you are in', () => {
    const hf = plane(0.3);
    const a = buildLiftLine({ name: 'A', kind: 'chair_lift', pts: [[-50, -140], [-50, 100]] }, hf, liftOpts);
    const b = buildLiftLine({ name: 'B', kind: 'chair_lift', pts: [[50, -140], [50, 100]] }, hf, liftOpts);
    expect(liftAt([a, b], 48, -138, 10)?.name).toBe('B');
    expect(liftAt([a, b], 0, -138, 10)).toBe(null);
  });
});

describe('riding', () => {
  const hf = plane(0.3);
  const lift = buildLiftLine({ name: 'Test', kind: 'gondola', pts: [[0, -140], [0, 140]] }, hf, liftOpts);
  /** @param {number} x @param {number} z */
  const skier = (x, z) => /** @type {any} */ ({ x, z, airborne: false, rail: -1, fallTimer: 0 });

  it('boards in the bottom station, rides up and gets off at the top', () => {
    const T2 = T().snowbird;
    const r = createRiding([lift], T2);
    expect(r.check(skier(lift.bottom.x + 2, lift.bottom.z), 1 / 120)).toBe(lift);
    const at = { x: 0, y: 0, z: 0 };
    let arrived = null, steps = 0;
    let lastY = -Infinity;
    while (!arrived && steps < 120 * 600) {
      arrived = r.advance(1 / 120, at);
      if (!arrived) { expect(at.y).toBeGreaterThanOrEqual(lastY - 1e-6); lastY = at.y; }
      steps++;
    }
    expect(arrived).toBe(lift);
    expect(steps / 120).toBeCloseTo(lift.length / T2.rideSpeed, 0);
    expect(r.lift).toBe(null);
    // Straight after arriving you can't re-board.
    expect(r.check(skier(lift.bottom.x, lift.bottom.z), 1 / 120)).toBe(null);
  });
  it('does not board while in the air or far away', () => {
    const r = createRiding([lift], T().snowbird);
    expect(r.check({ ...skier(lift.bottom.x, lift.bottom.z), airborne: true }, 0.01)).toBe(null);
    expect(r.check(skier(lift.bottom.x + 100, lift.bottom.z), 0.01)).toBe(null);
  });
  it('skips to the top on a tap', () => {
    const r = createRiding([lift], T().snowbird);
    r.check(skier(lift.bottom.x, lift.bottom.z), 0.01);
    r.skip();
    expect(r.advance(1 / 120, { x: 0, y: 0, z: 0 })).toBe(lift);
  });
  it('can be cancelled', () => {
    const r = createRiding([lift], T().snowbird);
    r.check(skier(lift.bottom.x, lift.bottom.z), 0.01);
    r.cancel();
    expect(r.lift).toBe(null);
    expect(r.advance(1 / 120, { x: 0, y: 0, z: 0 })).toBe(null);
  });
});

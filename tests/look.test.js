import { describe, it, expect } from 'vitest';
import { createHeightfield } from '../src/world/snowbird/heightfield.js';
import { placeRocks, placeLodges, spotSet } from '../src/world/snowbird/props.js';
import { createQualityGovernor } from '../src/core/quality.js';

/** A test heightfield: flat for x < 0, a 50° cliff for x >= 0. */
function field() {
  const nx = 41, nz = 41, cell = 8;
  const meta = { cell, nx, nz, xMin: -160, zMin: -160, base: 2000, scale: 0.1, origin: { lat: 0, lon: 0 }, metresPerDegree: { lat: 1, lon: 1 } };
  const data = new Uint16Array(nx * nz);
  const steep = Math.tan((50 * Math.PI) / 180);
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const x = meta.xMin + i * cell;
      data[j * nx + i] = Math.round((100 + Math.max(0, x) * steep) / meta.scale);
    }
  }
  return createHeightfield(meta, data, 2000);
}

describe('props', () => {
  const hf = field();
  const none = new Uint8Array(hf.nx * hf.nz);

  it('puts boulders on the cliff, not on flat snow or runs', () => {
    const rocks = placeRocks(hf, none, { spacing: 10, rockDeg: 40, cliffChance: 1, openChance: 1 });
    expect(rocks.count).toBeGreaterThan(20);
    let onCliff = 0;
    for (let t = 0; t < rocks.count; t++) if (rocks.data[t * 5] > -8) onCliff++; // the bend at x = 0 is smoothed over a grid cell
    // Flat ground (under 18°) gets no boulders even at full chance.
    expect(onCliff).toBe(rocks.count);
    const allRun = new Uint8Array(hf.nx * hf.nz).fill(1);
    const onRuns = placeRocks(hf, allRun, { spacing: 10, rockDeg: 40, cliffChance: 1, openChance: 1 });
    for (let t = 0; t < onRuns.count; t++) expect(Math.abs(onRuns.data[t * 5]) > 150 || Math.abs(onRuns.data[t * 5 + 1]) > 150).toBe(true); // only right at the map edge
  });

  it('builds lodges on flat ground near the lowest station, apart from each other', () => {
    const lift = { bottom: { x: -100, y: 100, z: 0 }, top: { x: -100, z: -150 } };
    const lodges = placeLodges(hf, none, [lift], { baseRise: 50, perStation: 3 });
    expect(lodges.count).toBe(3);
    for (let t = 0; t < lodges.count; t++) {
      const x = lodges.data[t * 5], z = lodges.data[t * 5 + 1];
      expect(x).toBeLessThan(0);
      expect(Math.hypot(x + 100, z)).toBeLessThan(110);
      for (let u = 0; u < t; u++) expect(Math.hypot(x - lodges.data[u * 5], z - lodges.data[u * 5 + 1])).toBeGreaterThanOrEqual(24);
    }
  });

  it('finds spots near a point', () => {
    const set = spotSet([0, 0, 0, 1, 0, 500, 500, 0, 1, 0]);
    const list = /** @type {number[]} */ ([]);
    expect(set.near(10, 10, 50, list)).toContain(0);
    expect(list).not.toContain(1);
  });
});

describe('quality governor', () => {
  const r = { lowFps: 50, minPixelRatio: 1 };
  it('leaves a smooth game alone', () => {
    const g = createQualityGovernor(r);
    for (let i = 0; i < 300; i++) expect(g.sample(1 / 60, 2)).toBe(false);
    expect(g.cap).toBe(Infinity);
  });
  it('steps the pixel ratio down when frames are slow, but not below the minimum', () => {
    const g = createQualityGovernor(r);
    let changed = false;
    for (let i = 0; i < 100; i++) changed = g.sample(1 / 30, 2) || changed;
    expect(changed).toBe(true);
    expect(g.cap).toBe(1.75);
    for (let i = 0; i < 100; i++) g.sample(1 / 30, 1);
    expect(g.cap).toBe(1.75);
  });
  it('ignores long pauses', () => {
    const g = createQualityGovernor(r);
    expect(g.sample(5, 2)).toBe(false);
    expect(g.cap).toBe(Infinity);
  });
});

import { describe, it, expect } from 'vitest';
import { createHeightfield } from '../src/world/mountain/heightfield.js';
import { placeRocks, spotSet } from '../src/world/mountain/props.js';

/** A test heightfield: flat for x < 0, a 50° cliff for x >= 0. */
function field() {
  const nx = 41, nz = 41, cell = 8;
  const data = new Float32Array(nx * nz);
  const steep = Math.tan((50 * Math.PI) / 180);
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      data[j * nx + i] = 100 + Math.max(0, -160 + i * cell) * steep;
    }
  }
  return createHeightfield({ cell, nx, nz, xMin: -160, zMin: -160 }, data);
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

  it('finds spots near a point', () => {
    const set = spotSet([0, 0, 0, 1, 0, 500, 500, 0, 1, 0]);
    const list = /** @type {number[]} */ ([]);
    expect(set.near(10, 10, 50, list)).toContain(0);
    expect(list).not.toContain(1);
  });
});

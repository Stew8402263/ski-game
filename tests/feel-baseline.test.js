// The feel test: fixed inputs on every route must take the skier exactly
// where they did before the graphics upgrade (recorded at version 0.16.0).
// If this fails, fix the graphics change, not the test.
import { describe, it, expect } from 'vitest';
import { tuningDefaults as t } from '../src/config/tuning.js';
import { buildMountain } from '../src/world/mountain/mountain-build.js';
import { loadBaseline, replayRun } from '../scripts/graphics/feel.mjs';

const M = buildMountain(t);

describe('skiing feels exactly the same', () => {
  it.each(Object.entries(loadBaseline()))('%s', (_name, run) => {
    const d = replayRun(M, run);
    expect(d.worst, `strays ${d.worst.toFixed(3)} m, first at ${d.at.toFixed(1)} s`).toBeLessThan(0.001);
  });
});

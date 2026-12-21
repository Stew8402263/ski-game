import { describe, it, expect } from 'vitest';
import { tuningDefaults } from '../src/config/tuning.js';
import { createRewindHistory, playbackFrame } from '../src/skier/rewind.js';
import { createSkierState } from '../src/skier/physics.js';
import { planeTerrain } from '../src/world/terrain-shape.js';

const DT = 1 / 120;
const terrain = planeTerrain(10);
const rt = () => ({ ...tuningDefaults.rewind, seconds: 3, historySeconds: 30, snapshotsPerSecond: 20 });

/** Records `seconds` of a skier whose z is the time in seconds (easy to check). */
function recorded(/** @type {number} */ seconds, t = rt(), fallenFrom = Infinity, fallenTo = -Infinity) {
  const h = createRewindHistory(t);
  const s = createSkierState(terrain, 0, 0);
  for (let i = 0; i <= Math.round(seconds * 120); i++) {
    const time = i * DT;
    s.z = time;
    s.fallTimer = time >= fallenFrom && time <= fallenTo ? 1 : 0;
    h.record(s, DT);
  }
  return h;
}

describe('rewind history', () => {
  it('goes back the asked-for number of seconds', () => {
    const h = recorded(10);
    const path = h.rewind(3);
    expect(path[path.length - 1].z).toBeCloseTo(7, 1);
    expect(path[0].z).toBeCloseTo(10, 1); // playback starts from now
  });

  it('goes further back each time, as often as you like', () => {
    const h = recorded(10);
    const at = () => { const p = h.rewind(3); return p[p.length - 1].z; };
    expect(at()).toBeCloseTo(7, 1);
    expect(at()).toBeCloseTo(4, 1);
    expect(at()).toBeCloseTo(1, 1);
    expect(at()).toBeCloseTo(0, 1); // stops at the start of the history
    expect(at()).toBeCloseTo(0, 1);
  });

  it('skips back past time spent crashed', () => {
    const h = recorded(10, rt(), 5.5, 8);
    const p = h.rewind(3); // 7 s is mid-crash, so go back to before 5.5 s
    expect(p[p.length - 1].z).toBeLessThan(5.5);
    expect(p[p.length - 1].fallTimer).toBe(0);
  });

  it('keeps only the newest history', () => {
    const t = rt();
    t.historySeconds = 5;
    const h = recorded(20, t);
    expect(h.seconds).toBeLessThanOrEqual(5.01);
    const p = h.rewind(100);
    expect(p[p.length - 1].z).toBeGreaterThan(14.9);
  });

  it('is empty after clearing', () => {
    const h = recorded(5);
    h.clear();
    expect(h.rewind(3)).toEqual([]);
  });

  it('stores copies, not the live skier', () => {
    const h = createRewindHistory(rt());
    const s = createSkierState(terrain, 0, 0);
    h.record(s, DT);
    s.z = 99;
    expect(h.rewind(1)[0].z).toBe(0);
  });
});

describe('playbackFrame', () => {
  it('runs through the path and finishes on the last snapshot', () => {
    expect(playbackFrame(0, 0.4, 10)).toEqual({ index: 0, done: false });
    expect(playbackFrame(0.2, 0.4, 10)).toEqual({ index: 5, done: false });
    expect(playbackFrame(0.4, 0.4, 10)).toEqual({ index: 9, done: true });
    expect(playbackFrame(0, 0, 10)).toEqual({ index: 9, done: true });
  });
});

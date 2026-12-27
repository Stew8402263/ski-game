import { describe, it, expect } from 'vitest';
import { tuningDefaults } from '../src/config/tuning.js';
import { createRewindHistory, playbackFrame } from '../src/motion/rewind.js';
import { createSkierState } from '../src/motion/state.js';
import { planeTerrain } from '../src/world/terrain-shape.js';
import { stepSkier } from '../src/motion/step.js';
import { noInput } from '../src/motion/input.js';
import { startCrash } from '../src/motion/crash.js';
import { kick, shape, tun } from './air-kit.js';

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

describe('crash rewind', () => {
  const before = tuningDefaults.fall.rewindBefore;
  /** Where it lands: the time (z) of the last snapshot. @param {ReturnType<typeof createRewindHistory>} h */
  const go = (h, b = before) => { const p = h.rewindCrash(b); return p.length ? p[p.length - 1].z : NaN; };

  it('goes to just before the crash began, during it or after getting up', () => {
    expect(go(recorded(8.5, rt(), 6, 9))).toBeCloseTo(6 - before, 0.9);
    expect(go(recorded(6.1, rt(), 6, 9))).toBeCloseTo(6 - before, 0.9);
    expect(go(recorded(11, rt(), 6, 9))).toBeCloseTo(6 - before, 0.9);
  });
  it('pressed again, it goes further back by the same step', () => {
    const h = recorded(8, rt(), 6, 9);
    expect(go(h)).toBeCloseTo(6 - before, 0.9);
    expect(go(h)).toBeCloseTo(6 - 2 * before, 0.9);
    expect(go(h)).toBeCloseTo(6 - 3 * before, 0.9);
    for (let i = 0; i < 5; i++) go(h);
    expect(go(h)).toBeCloseTo(0, 1);
  });
  it('long after a crash, or without one, it is an ordinary rewind', () => {
    expect(go(recorded(20, rt(), 6, 9))).toBeCloseTo(20 - before, 0.9);
    expect(go(recorded(10))).toBeCloseTo(10 - before, 0.9);
  });
  it('a crash right at the start goes to the start, on your skis', () => {
    const h = recorded(2, rt(), 0.3, 9), p = h.rewindCrash(before);
    expect(p[p.length - 1].z).toBeCloseTo(0, 5);
    expect(p[p.length - 1].fallTimer).toBe(0);
    // Crashed before anything was saved: nothing to go back to, and no crashed copy.
    expect(recorded(2, rt(), 0, 9).rewindCrash(before)).toEqual([]);
    expect(createRewindHistory(rt()).rewindCrash(before)).toEqual([]);
  });
  it('never lands inside an earlier crash, or on its doorstep', () => {
    const h = createRewindHistory(rt()), s = createSkierState(terrain, 0, 0);
    for (let i = 0; i <= 10 * 120; i++) {
      s.z = i * DT;
      s.fallTimer = (s.z > 4 && s.z < 6) || s.z > 7 ? 1 : 0;
      h.record(s, DT);
    }
    const p = h.rewindCrash(before), at = p[p.length - 1];
    expect(at.fallTimer).toBe(0);
    expect(at.z).toBeLessThan(3.6);
  });
  it('a botched trick goes back to before the take-off, not into mid air', () => {
    const h = createRewindHistory(tuningDefaults.rewind);
    const r = kick({ air: () => ({ lHeld: 1, rHeld: 1, ly: 1, ry: 1 }), start: (s) => h.record(s, DT), each: (s, dt) => h.record(s, dt), kicker: 'small', speed: 10 });
    expect(r.grade).toBe('Crash');
    const p = h.rewindCrash(before), at = p[p.length - 1];
    expect(at.airborne).toBe(false);
    expect(at.fallTimer).toBe(0);
  });
});

describe('replaying from a snapshot', () => {
  it('plays out exactly the same from any moment, through turns, tricks, landings and crashes', () => {
    /** @param {number} i @returns {Partial<import('../src/motion/input.js').SkierInput>} */
    const thumbs = (i) => {
      const p = (i / 120) % 9;
      return p < 1 ? { turn: 1 } : p < 1.6 ? { turn: -1, sharp: -1 } : p < 2 ? { jump: i % 120 === 0 ? 1 : 0 } : p < 2.05 ? { jump: 1 }
        : p < 2.9 ? { lHeld: 1, lx: -1 } : p < 4 ? {} : p < 4.4 ? { turn: 1, drift: 1 } : p < 5 ? { brake: 0.6 } : p < 5.05 ? { jump: 1 }
          : p < 6 ? { lHeld: 1, rHeld: 1, ly: 1, ry: 0.9 } : p < 7 ? { lHeld: 1, rHeld: 1, lx: -1, rx: 1 } : { push: i % 45 === 0 ? 1 : 0 };
    };
    const t = tun(), s = createSkierState(shape, 0, -60, 12), h = createRewindHistory({ ...rt(), historySeconds: 120 });
    const end = 120 * 45, saves = [];
    let crashes = 0, flights = 0;
    for (let i = 0; i < end; i++) {
      stepSkier(s, { ...noInput(), ...thumbs(i) }, shape, t, DT);
      if (i === 1500) startCrash(s, 'impact', 12, shape, t);
      if (s.crash) crashes++;
      if (s.takeoff) flights++;
      h.record(s, DT);
      if (i % 397 === 0 && i > 1500) saves.push({ i, copy: JSON.parse(JSON.stringify({ ...s, takeoff: null, landed: null, crash: null, spinTap: false, bump: 0 })) });
    }
    expect(crashes).toBeGreaterThan(0);
    expect(flights).toBeGreaterThan(5);
    for (const { i, copy } of saves) {
      for (let k = i + 1; k < end; k++) stepSkier(copy, { ...noInput(), ...thumbs(k) }, shape, t, DT);
      expect(copy).toEqual(s);
    }
  });
  it('copies never carry events', () => {
    const h = createRewindHistory(rt());
    kick({ each: (s, dt) => h.record(s, dt) });
    for (const c of h.rewind(100)) expect([c.takeoff, c.landed, c.crash, c.spinTap, c.bump]).toEqual([null, null, null, false, 0]);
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

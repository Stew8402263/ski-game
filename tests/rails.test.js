import { describe, it, expect } from 'vitest';
import { tuningDefaults } from '../src/config/tuning.js';
import { createTerrainShape, planeTerrain } from '../src/world/terrain-shape.js';
import { parkFeatures, railTop } from '../src/world/park.js';
import { nextBalance, crookedness } from '../src/motion/air/rail.js';
import { createSkierState } from '../src/motion/state.js';
import { stepSkier } from '../src/motion/step.js';
import { noInput } from '../src/motion/input.js';
import { takeOff } from '../src/motion/air/flight.js';
import { createTrickTracker } from '../src/tricks/tracker.js';

const DT = 1 / 120;
const tun = () => /** @type {typeof tuningDefaults} */ (JSON.parse(JSON.stringify(tuningDefaults)));
const T = tun();

describe('park layout', () => {
  it('every bar stays above the snow along its whole length', () => {
    const shape = createTerrainShape(T.slope, T.jumps);
    const rails = parkFeatures(shape.heightAt, T.park);
    expect(rails.length).toBe(4);
    for (const r of rails) {
      for (let s = r.s0; s <= r.s1; s += 0.5) expect(railTop(r, s)).toBeGreaterThan(shape.heightAt(r.x, -s) + 0.1);
    }
  });
});

describe('balance', () => {
  it('drifts off without help, and holding the tipping side pulls it back', () => {
    let free = 0.2, held = 0.2;
    for (let i = 0; i < 240; i++) {
      free = nextBalance(free, 0, i * DT, 0, T.bars, DT);
      held = nextBalance(held, Math.max(-1, Math.min(1, held * 3)), i * DT, 0, T.bars, DT);
    }
    expect(Math.abs(free)).toBeGreaterThan(1);
    expect(Math.abs(held)).toBeLessThan(0.5);
  });
  it('forwards and switch both count as lined up', () => {
    expect(crookedness(0.1)).toBeCloseTo(0.1);
    expect(crookedness(Math.PI - 0.1)).toBeCloseTo(0.1);
    expect(crookedness(Math.PI / 2)).toBeCloseTo(Math.PI / 2);
  });
});

// A plain 15° slope with one 20 m rail on it.
const plane = planeTerrain(15);
const top = (/** @type {number} */ s) => plane.heightAt(0, -s) + 0.7;
const terrain = { ...plane, rails: [/** @type {import('../src/world/park.js').RailFeature} */ ({ kind: 'rail', name: 'Rail', x: 0, s0: 10, s1: 30, y0: top(10), y1: top(30), halfWidth: 0.06 })] };

/** @param {number} heading @param {(s: any) => Partial<import('../src/motion/input.js').SkierInput>} [control] */
function dropOn(heading, control = () => ({})) {
  const t = tun();
  const s = createSkierState(plane, 0.1, -11, 8);
  s.heading = heading;
  s.y = top(11) + 0.3;
  s.vy = 0;
  takeOff(s, false, 0);
  const tracker = createTrickTracker(t, () => terrain.rails);
  let caught = false;
  /** @type {any} */
  let event = null;
  for (let i = 0; i < 120 * 8 && !event; i++) {
    stepSkier(s, { ...noInput(), ...control(s) }, terrain, t, DT);
    if (s.rail >= 0) caught = true;
    event = tracker.step(s, DT) || event;
  }
  return { s, caught, event };
}

describe('sliding', () => {
  it('lands on a rail, balances to the end and scores the slide', () => {
    const { caught, event } = dropOn(0, (s) => ({ turn: Math.max(-1, Math.min(1, s.railBalance * 3)) }));
    expect(caught).toBe(true);
    expect(event?.grade).not.toBe('Crash');
    expect(event?.name).toMatch(/m Rail/);
    expect(event?.points).toBeGreaterThan(0);
  });
  it('landing crooked knocks you off', () => {
    const { event, s } = dropOn(1.1);
    expect(event?.grade).toBe('Crash');
    expect(s.crashed).toBe(true);
  });
  it('losing balance knocks you off', () => {
    const { event } = dropOn(0, (s) => ({ turn: s.rail >= 0 ? -1 : 0 }));
    expect(event?.grade).toBe('Crash');
  });
});

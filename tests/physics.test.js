import { describe, it, expect } from 'vitest';
import { tuningDefaults } from '../src/config/tuning.js';
import { createSkierState, stepSkier, noInput, turnRateFor } from '../src/skier/physics.js';
import { planeTerrain } from '../src/world/terrain-shape.js';
import { planSteps } from '../src/core/loop.js';

const DT = 1 / 120;
/** Fresh copy of the default tuning, so tests can't affect each other. */
const tun = () => /** @type {typeof tuningDefaults} */ (JSON.parse(JSON.stringify(tuningDefaults)));

/**
 * Runs the skier for some seconds with fixed controls.
 * @param {import('../src/skier/physics.js').SkierState} s
 * @param {Partial<import('../src/skier/physics.js').SkierInput>} controls
 * @param {number} seconds
 * @param {ReturnType<typeof planeTerrain>} terrain
 * @param {ReturnType<typeof tun>} t
 */
function run(s, controls, seconds, terrain, t) {
  const input = { ...noInput(), ...controls };
  for (let i = 0; i < Math.round(seconds * 120); i++) stepSkier(s, input, terrain, t, DT);
  return s;
}

describe('speed from slope', () => {
  it('speeds up from a standstill on a slope', () => {
    const t = tun();
    const terrain = planeTerrain(15);
    const s = run(createSkierState(terrain, 0, 0), {}, 1, terrain, t);
    expect(s.speed).toBeGreaterThan(1);
    expect(s.z).toBeLessThan(0); // moved downhill
  });

  it('reaches a higher top speed on a steeper slope, capped by drag', () => {
    const t = tun();
    const top = (/** @type {number} */ deg) => {
      const terrain = planeTerrain(deg);
      return run(createSkierState(terrain, 0, 0), {}, 60, terrain, t).speed;
    };
    const gentle = top(10), steep = top(28);
    expect(steep).toBeGreaterThan(gentle);
    // Matches the balance of gravity, friction and drag.
    const a = (28 * Math.PI) / 180;
    const g = t.physics.gravity;
    const expected = Math.sqrt((g * (Math.sin(a) - t.speed.friction * Math.cos(a))) / t.speed.drag);
    expect(steep).toBeCloseTo(expected, 0);
  });

  it('more drag means a lower top speed', () => {
    const t = tun();
    const terrain = planeTerrain(20);
    const a = run(createSkierState(terrain, 0, 0), {}, 60, terrain, t).speed;
    t.speed.drag *= 2;
    const b = run(createSkierState(terrain, 0, 0), {}, 60, terrain, t).speed;
    expect(b).toBeLessThan(a);
  });

  it('going uphill slows you down', () => {
    const t = tun();
    const terrain = planeTerrain(-10); // downhill (-z) is now uphill
    const s = run(createSkierState(terrain, 0, 0, 10), {}, 1, terrain, t);
    expect(s.speed).toBeLessThan(10 - 1.5);
  });

  it('friction stops you on the flat', () => {
    const t = tun();
    const terrain = planeTerrain(0);
    const s = run(createSkierState(terrain, 0, 0, 5), {}, 20, terrain, t);
    expect(s.speed).toBeLessThan(0.01);
  });
});

describe('carving and skidding', () => {
  it('a held turn carves and keeps nearly all its speed', () => {
    const t = tun();
    t.speed.friction = 0;
    t.speed.drag = 0;
    const terrain = planeTerrain(0);
    const s = run(createSkierState(terrain, 0, 0, 15), { steer: 1 }, 1, terrain, t);
    expect(Math.abs(s.heading)).toBeGreaterThan(0.5); // actually turned
    // Like GMA, a hard held turn may skid a little at its peak (that throws spray),
    // but it keeps nearly all its speed.
    expect(s.speed).toBeGreaterThan(15 * 0.95);
  });

  it('a gentle turn is a pure carve', () => {
    const t = tun();
    t.speed.friction = 0;
    t.speed.drag = 0;
    const terrain = planeTerrain(0);
    const s = run(createSkierState(terrain, 0, 0, 15), { steer: 0.4 }, 1, terrain, t);
    expect(s.skid).toBe(0);
    expect(s.speed).toBeGreaterThan(14.9);
  });

  it('a sharp turn skids and loses speed', () => {
    const t = tun();
    t.speed.friction = 0;
    t.speed.drag = 0;
    const terrain = planeTerrain(0);
    const s = createSkierState(terrain, 0, 0, 15);
    let maxSkid = 0;
    for (let i = 0; i < 120; i++) {
      stepSkier(s, { ...noInput(), sharp: 1 }, terrain, t, DT);
      maxSkid = Math.max(maxSkid, s.skid);
    }
    expect(maxSkid).toBeGreaterThan(0.5);
    const held = run(createSkierState(terrain, 0, 0, 15), { steer: 1 }, 1, terrain, t);
    expect(s.speed).toBeLessThan(held.speed - 0.5);
  });

  it('turning is slower at high speed', () => {
    const t = tun();
    const input = { ...noInput(), steer: 1 };
    expect(turnRateFor(input, 25, t)).toBeLessThan(turnRateFor(input, 5, t));
    expect(turnRateFor(input, 0, t)).toBeCloseTo(t.turning.turnRate);
  });

  it('pressing left turns left and right turns right (screen-relative)', () => {
    const t = tun();
    const terrain = planeTerrain(15);
    const left = run(createSkierState(terrain, 0, 0, 8), { steer: -1 }, 1, terrain, t);
    const right = run(createSkierState(terrain, 0, 0, 8), { steer: 1 }, 1, terrain, t);
    expect(left.x).toBeLessThan(-0.5);
    expect(right.x).toBeGreaterThan(0.5);
  });
});

describe('braking', () => {
  it('pulling down brings you to a stop on a medium slope', () => {
    const t = tun();
    const terrain = planeTerrain(15);
    const s = run(createSkierState(terrain, 0, 0, 15), { brake: 1 }, 6, terrain, t);
    expect(s.speed).toBeLessThan(1);
  });

  it('half braking slows less than full braking', () => {
    const t = tun();
    const terrain = planeTerrain(0);
    const half = run(createSkierState(terrain, 0, 0, 15), { brake: 0.5 }, 1, terrain, t).speed;
    const full = run(createSkierState(terrain, 0, 0, 15), { brake: 1 }, 1, terrain, t).speed;
    expect(full).toBeLessThan(half);
  });
});

describe('pole pushes', () => {
  it('a push adds speed when slow', () => {
    const t = tun();
    const terrain = planeTerrain(0);
    const s = createSkierState(terrain, 0, 0, 0);
    stepSkier(s, { ...noInput(), push: 1 }, terrain, t, DT);
    expect(s.speed).toBeCloseTo(t.pushing.impulse, 1);
  });

  it('a push does nothing above the top pushing speed', () => {
    const t = tun();
    t.speed.friction = 0;
    t.speed.drag = 0;
    const terrain = planeTerrain(0);
    const v = t.pushing.maxSpeed + 2;
    const s = createSkierState(terrain, 0, 0, v);
    stepSkier(s, { ...noInput(), push: 1 }, terrain, t, DT);
    expect(s.speed).toBeCloseTo(v, 5);
  });
});

describe('edge catches', () => {
  it('a hard skid across a steep slope catches an edge', () => {
    const t = tun();
    const terrain = planeTerrain(32);
    const s = createSkierState(terrain, 0, 0, 20);
    let caught = false;
    for (let i = 0; i < 240 && !caught; i++) {
      stepSkier(s, { ...noInput(), sharp: 1 }, terrain, t, DT);
      caught = s.edgeCaught;
    }
    expect(caught).toBe(true);
    expect(s.fallTimer).toBeGreaterThan(0);
  });

  it('carving down the same slope never catches an edge', () => {
    const t = tun();
    const terrain = planeTerrain(32);
    const s = createSkierState(terrain, 0, 0, 20);
    for (let i = 0; i < 240; i++) {
      stepSkier(s, { ...noInput(), steer: 0.3 }, terrain, t, DT);
      expect(s.edgeCaught).toBe(false);
    }
  });

  it('linked full-strength turns on a steep slope never catch an edge', () => {
    const t = tun();
    for (const deg of [22, 30, 38]) {
      const terrain = planeTerrain(deg);
      const s = createSkierState(terrain, 0, 0, 16);
      // GMA-style rhythm: hold one side about a second, then the other.
      for (let i = 0; i < 120 * 10; i++) {
        const side = Math.floor(i / 132) % 2 ? 1 : -1;
        const held = (i % 132) / 120;
        stepSkier(s, { ...noInput(), steer: side * Math.min(1, held / t.controls.turnRampTime) }, terrain, t, DT);
        expect(s.edgeCaught).toBe(false);
      }
    }
  });

  it('never catches on a gentle slope, and not at all when switched off', () => {
    const t = tun();
    for (const [deg, enabled] of [[8, 1], [32, 0]]) {
      t.edgeCatch.enabled = enabled;
      const terrain = planeTerrain(deg);
      const s = createSkierState(terrain, 0, 0, 20);
      for (let i = 0; i < 240; i++) {
        stepSkier(s, { ...noInput(), sharp: 1 }, terrain, t, DT);
        expect(s.edgeCaught).toBe(false);
      }
    }
  });

  it('after falling you get back up facing downhill', () => {
    const t = tun();
    const terrain = planeTerrain(32);
    const s = createSkierState(terrain, 0, 0, 0);
    s.heading = 2;
    s.fallTimer = 0.5;
    run(s, {}, t.edgeCatch.fallDuration + 0.1, terrain, t);
    expect(s.fallTimer).toBe(0);
    expect(Math.abs(s.heading)).toBeLessThan(0.2);
  });
});

describe('fixed step', () => {
  it('gives the same result at 60 fps and 120 fps', () => {
    const t = tun();
    const terrain = planeTerrain(15);
    /** @param {number} fps */
    function simulate(fps) {
      const s = createSkierState(terrain, 0, 0);
      let acc = 0;
      for (let f = 0; f < fps * 5; f++) {
        const plan = planSteps(acc, 1 / fps, DT, 12);
        acc = plan.accumulator;
        for (let i = 0; i < plan.steps; i++) stepSkier(s, { ...noInput(), steer: 0.5 }, terrain, t, DT);
      }
      return s;
    }
    const a = simulate(60), b = simulate(120);
    expect(a.x).toBeCloseTo(b.x, 6);
    expect(a.z).toBeCloseTo(b.z, 6);
  });
});

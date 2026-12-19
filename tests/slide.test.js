import { describe, it, expect } from 'vitest';
import { stepSlide, topSpeed } from '../src/skier/skier.js';
import { planSteps } from '../src/core/loop.js';

const params = { gravity: 9.81, angleRad: (18 * Math.PI) / 180, friction: 0.04, drag: 0.004 };

describe('stepSlide', () => {
  it('speeds up from a standstill on a slope', () => {
    const v = stepSlide(0, 1 / 120, params);
    expect(v).toBeGreaterThan(0);
  });

  it('never goes negative on a gentle slope with lots of friction', () => {
    const v = stepSlide(0, 1 / 120, { ...params, angleRad: 0.01, friction: 0.5 });
    expect(v).toBe(0);
  });

  it('settles at the top speed set by drag', () => {
    let v = 0;
    for (let i = 0; i < 120 * 60; i++) v = stepSlide(v, 1 / 120, params);
    expect(v).toBeCloseTo(topSpeed(params), 2);
  });

  it('gives the same result at 60 fps and 120 fps, because physics is fixed-step', () => {
    /** @param {number} fps */
    function simulate(fps) {
      let acc = 0;
      let v = 0;
      for (let f = 0; f < fps * 5; f++) {
        const plan = planSteps(acc, 1 / fps, 1 / 120, 12);
        acc = plan.accumulator;
        for (let i = 0; i < plan.steps; i++) v = stepSlide(v, 1 / 120, params);
      }
      return v;
    }
    expect(simulate(60)).toBeCloseTo(simulate(120), 6);
  });
});

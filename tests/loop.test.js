import { describe, it, expect } from 'vitest';
import { planSteps } from '../src/core/loop.js';

const step = 1 / 120;

describe('planSteps', () => {
  it('runs two 120 Hz steps in a 60 fps frame', () => {
    const p = planSteps(0, 1 / 60, step, 12);
    expect(p.steps).toBe(2);
    expect(p.accumulator).toBeCloseTo(0, 9);
  });

  it('keeps leftover time for the next frame and reports the blend', () => {
    const p = planSteps(0, step * 1.5, step, 12);
    expect(p.steps).toBe(1);
    expect(p.alpha).toBeCloseTo(0.5, 9);
  });

  it('clamps a long gap so the game does not freeze catching up', () => {
    const p = planSteps(0, 2, step, 12);
    expect(p.steps).toBe(12);
    expect(p.accumulator).toBeCloseTo(0, 9);
  });

  it('ignores negative frame times', () => {
    const p = planSteps(0, -1, step, 12);
    expect(p.steps).toBe(0);
  });
});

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

describe('startLoop pause', () => {
  it('runs no physics or drawing while paused, but keeps the idle check', async () => {
    const { startLoop } = await import('../src/core/loop.js');
    /** @type {Array<(t: number) => void>} */
    let queue = [];
    const g = /** @type {any} */ (globalThis);
    g.requestAnimationFrame = (/** @type {(t: number) => void} */ fn) => { queue.push(fn); return queue.length; };
    g.cancelAnimationFrame = () => {};
    g.document = { hidden: false, addEventListener() {} };
    let now = 0;
    const tick = () => { const q = queue; queue = []; now += 1000 / 60; q.forEach((fn) => fn(now)); };

    let steps = 0, renders = 0, idles = 0;
    const loop = startLoop({
      stepsPerSecond: 120, maxStepsPerFrame: 12,
      step() { steps++; }, render() { renders++; }, idle() { idles++; },
    });
    tick(); tick();
    loop.setPaused(true);
    const s = steps, r = renders;
    tick(); tick(); tick();
    expect(steps).toBe(s);
    expect(renders).toBe(r);
    expect(idles).toBe(5);
    loop.setPaused(false);
    tick(); // first frame after resume counts no time
    expect(steps).toBe(s);
    tick();
    expect(steps).toBe(s + 2);
  });
});

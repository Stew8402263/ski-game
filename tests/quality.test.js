import { describe, it, expect } from 'vitest';
import { createQualityGovernor, frameDue } from '../src/core/quality.js';
import { tuning } from '../src/config/tuning.js';

/** @param {Partial<typeof tuning.render>} [over] */
const render = (over) => ({ ...tuning.render, warmupSeconds: 0, ...over });

/**
 * Feeds `seconds` worth of frames at `fps`, returning every change seen.
 * @param {ReturnType<typeof createQualityGovernor>} g @param {number} fps @param {number} seconds
 */
function run(g, fps, seconds, ratio = 2, blur = true) {
  const out = [];
  for (let t = 0; t < seconds; t += 1 / fps) {
    const c = g.sample(1 / fps, ratio, blur);
    if (c) out.push(c);
  }
  return out;
}

describe('frame cap', () => {
  it('draws every refresh with no cap', () => {
    expect(frameDue(0.001, 0)).toBe(true);
  });
  it('draws every other refresh of a 120 Hz screen when capped at 60', () => {
    expect(frameDue(1 / 120, 60)).toBe(false);
    expect(frameDue(2 / 120, 60)).toBe(true);
  });
  it('tolerates slightly early refreshes', () => {
    expect(frameDue(1 / 120 - 0.0005, 120)).toBe(true);
    expect(frameDue(1 / 60 - 0.001, 60)).toBe(true);
  });
});

describe('quality ladder', () => {
  it('leaves a smooth 120 fps game alone', () => {
    const g = createQualityGovernor(render());
    expect(run(g, 120, 20)).toEqual([]);
    expect(g.fpsCap).toBe(120);
    expect(g.cap).toBe(Infinity);
    expect(g.blurAllowed).toBe(true);
  });
  it('falls back to 60 fps when 120 is not smooth, and stops there if 60 is fine', () => {
    const g = createQualityGovernor(render());
    expect(run(g, 90, 10)).toEqual(['fps']);
    expect(g.fpsCap).toBe(60);
    expect(run(g, 60, 10)).toEqual([]);
    expect(g.cap).toBe(Infinity);
  });
  it('a screen Safari holds at 60 just settles on the 60 cap', () => {
    const g = createQualityGovernor(render());
    run(g, 60, 10);
    expect(g.fpsCap).toBe(60);
    expect(g.blurAllowed).toBe(true);
    expect(g.cap).toBe(Infinity);
  });
  it('then drops the blur, then steps the pixel ratio down to the minimum', () => {
    const g = createQualityGovernor(render());
    expect(run(g, 30, 4.2)).toEqual(['fps']);
    expect(run(g, 30, 4.2)).toEqual(['blur']);
    expect(run(g, 30, 4.2, 2, false)).toEqual(['ratio']);
    expect(g.cap).toBe(1.75);
    run(g, 30, 30, 1, false);
    expect(g.cap).toBe(1.75); // already at the minimum ratio: nothing more to drop
  });
  it('skips the blur step when it is turned off in tuning', () => {
    const g = createQualityGovernor(render({ maxFps: 60, dropBlur: 0 }));
    expect(run(g, 30, 4.2)).toEqual(['ratio']);
  });
  it('shrugs off one slow window (a loading hiccup)', () => {
    const g = createQualityGovernor(render());
    expect(run(g, 30, 2.1)).toEqual([]);
    expect(run(g, 120, 2.1)).toEqual([]);
    expect(run(g, 30, 2.1)).toEqual([]);
    expect(g.fpsCap).toBe(120);
  });
  it('ignores long pauses and the warm-up time', () => {
    const g = createQualityGovernor(render({ warmupSeconds: 4 }));
    expect(g.sample(5, 2)).toBe(null);
    expect(run(g, 20, 3.9)).toEqual([]);
    expect(g.fpsCap).toBe(120);
  });
  it('follows the frame cap slider', () => {
    const r = render({ maxFps: 60 });
    const g = createQualityGovernor(r);
    expect(g.fpsCap).toBe(60);
    r.maxFps = 120;
    expect(g.fpsCap).toBe(120);
  });
});

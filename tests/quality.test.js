import { describe, it, expect } from 'vitest';
import { createQualityGovernor, frameDue, QUALITY_KEY } from '../src/core/quality.js';
import { autoSteps, levelSettings } from '../src/core/quality-steps.js';
import { tuning } from '../src/config/tuning.js';

/** @typedef {ReturnType<typeof createQualityGovernor>} Governor */
/** @typedef {Partial<import('../src/core/quality-steps.js').Uses>} Uses */
const Q = tuning.quality;
/** @param {Partial<typeof tuning.render>} [over] */
const render = (over) => ({ ...tuning.render, warmupSeconds: 0, ...over });
/** Capped at 60 from the start, for looking at the steps alone. */
const at60 = () => render({ maxFps: 60 });
const uses = { rays: true, shadow: true, trees: true, blur: true, full: 2 };

/**
 * Feeds `seconds` of frames, each as long as `length` says, returning every change seen.
 * @param {Governor} g @param {number} seconds @param {(i: number, t: number) => number} length seconds for frame i
 */
function play(g, seconds, length, outer = false) {
  /** @type {string[]} */ const out = [];
  for (let t = 0, i = 0; t < seconds; i++) {
    const dt = length(i, t), c = g.sample(dt, outer);
    t += dt;
    if (c) out.push(c);
  }
  return out;
}
/** @param {Governor} g @param {number} fps @param {number} seconds */
const run = (g, fps, seconds, outer = false) => play(g, seconds, () => 1 / fps, outer);
/** Every n-th frame is one refresh late. @param {number} n */
const missing = (n) => (/** @type {number} */ i) => (i % n === 0 ? 2 : 1) / 60;

function memory() {
  /** @type {Record<string, string>} */ const data = {};
  return { data, getItem: (/** @type {string} */ k) => data[k] ?? null, setItem: (/** @type {string} */ k, /** @type {string} */ v) => { data[k] = v; } };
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

describe('120 fps', () => {
  it('leaves a smooth 120 fps game alone', () => {
    const g = createQualityGovernor(render(), Q);
    expect(run(g, 120, 20)).toEqual([]);
    expect(g.fpsCap).toBe(120);
    expect(g.settled).toBe(true);
    expect(g.settings).toEqual(levelSettings('high', Q));
  });
  it('falls back to 60 within about two seconds when 120 is not smooth, and stops there if 60 is fine', () => {
    const g = createQualityGovernor(render(), Q);
    expect(run(g, 90, 2.1)).toEqual(['fps']);
    expect(g.fpsCap).toBe(60);
    expect(run(g, 60, 60)).toEqual([]);
    expect(g.settings.ratio).toBe(1);
  });
  it('a screen Safari holds at 60 just settles on the 60 cap', () => {
    const g = createQualityGovernor(render(), Q);
    expect(run(g, 60, 10)).toEqual(['fps']);
    expect(g.settings.blur).toBe(true);
  });
  it('stays at a steady 60 while the game loads', () => {
    const g = createQualityGovernor(render({ warmupSeconds: 4 }), Q);
    expect(g.fpsCap).toBe(60);
    expect(g.settled).toBe(false);
    run(g, 60, 4.1);
    expect(g.fpsCap).toBe(120);
  });
  it('remembers that 120 did not hold, until a new version or another level', () => {
    const storage = memory();
    /** @type {import('../src/core/quality-steps.js').QualityLevel} */ let level = 'auto';
    const make = (/** @type {string} */ version) => createQualityGovernor(render(), Q, { storage, version, level: () => level });
    run(make('1.0'), 90, 5);
    expect(JSON.parse(storage.data[QUALITY_KEY]).no120).toBe(true);
    const again = make('1.0');
    expect([again.fpsCap, again.settled]).toEqual([60, true]);
    expect(make('1.1').fpsCap).toBe(120);
    level = 'low';
    again.sample(1 / 60);
    expect(again.fpsCap).toBe(120);
  });
  it('follows the frame cap slider', () => {
    const r = render({ maxFps: 60 });
    const g = createQualityGovernor(r, Q);
    expect(g.fpsCap).toBe(60);
    r.maxFps = 120;
    expect(g.fpsCap).toBe(120);
  });
  it('works without storage, or with a broken save', () => {
    const storage = memory();
    storage.data[QUALITY_KEY] = '{"version":"1","level":"auto","no120":"yes","inner":-4,"outer":1e9}';
    const g = createQualityGovernor(render(), Q, { storage, version: '1' });
    expect(g.fpsCap).toBe(120);
    expect(g.settingsFor(false).rays).toBe(1);
    expect(g.settingsFor(true).ratio).toBeGreaterThan(0);
  });
});

describe('the steps', () => {
  it('go down in order: sunbeams, shadows, far trees, blur, resolution', () => {
    const steps = autoSteps(Q, render(), uses), order = ['rays', 'shadow', 'trees', 'blur', 'ratio'];
    let last = 0;
    steps.slice(1).forEach((s, i) => {
      const before = /** @type {any} */ (steps[i]), changed = order.filter((k) => /** @type {any} */ (s)[k] !== before[k]);
      expect(changed.length).toBe(1);
      expect(Number(/** @type {any} */ (s)[changed[0]])).toBeLessThan(Number(before[changed[0]]));
      expect(order.indexOf(changed[0])).toBeGreaterThanOrEqual(last);
      last = order.indexOf(changed[0]);
    });
    expect(last).toBe(4);
    expect(steps[steps.length - 1].ratio * 2).toBeCloseTo(tuning.render.minPixelRatio);
  });
  it('leave out what would change nothing', () => {
    const steps = autoSteps(Q, render({ dropBlur: 0 }), { ...uses, rays: false, full: 1 });
    expect(steps.every((s) => s.rays === 1 && s.blur && s.ratio === 1)).toBe(true);
    expect(steps.length).toBe(5);
  });
  it('High draws everything; Medium and Low draw less and less', () => {
    const [h, m, l] = /** @type {const} */ (['high', 'medium', 'low']).map((v) => levelSettings(v, Q));
    expect(h).toEqual({ rays: 1, shadow: 1, trees: 1, blur: true, ratio: 1 });
    for (const k of /** @type {const} */ (['rays', 'shadow', 'trees', 'ratio'])) {
      expect(m[k]).toBeLessThan(h[k]);
      expect(l[k]).toBeLessThan(m[k]);
    }
  });
  it('a fixed level never changes, however slow it gets', () => {
    const g = createQualityGovernor(at60(), Q, { level: () => 'high' });
    expect(run(g, 20, 60)).toEqual([]);
    expect(g.settings).toEqual(levelSettings('high', Q));
  });
});

describe('Auto', () => {
  it('steps down within a few seconds of missing frames, long before the average is under 50 fps', () => {
    const g = createQualityGovernor(at60(), Q);
    // One frame in ten is late: the average is still over 54 fps.
    expect(play(g, 6, missing(10))).toEqual(['down']);
    expect(g.settings.rays).toBe(Q.mediumRays);
  });
  it('also acts on a few percent, more slowly', () => {
    const g = createQualityGovernor(at60(), Q);
    expect(play(g, 5, missing(22))).toEqual([]);
    expect(play(g, 15, missing(22))[0]).toBe('down');
  });
  it('leaves one missed frame in a hundred alone', () => {
    const g = createQualityGovernor(at60(), Q);
    expect(play(g, 120, missing(100))).toEqual([]);
  });
  it('shrugs off a single hitch, even one every couple of seconds', () => {
    const g = createQualityGovernor(at60(), Q);
    expect(play(g, 120, (i) => (i % 130 === 60 ? 0.14 : 1 / 60))).toEqual([]);
  });
  it('shrugs off a burst of slow frames, as when something loads', () => {
    const g = createQualityGovernor(at60(), Q);
    expect(play(g, 60, (_, t) => (t % 10 < 0.6 ? 0.05 : 1 / 60))).toEqual([]);
  });
  it('ignores pauses, the time it loads, and the moment after a fold', () => {
    const g = createQualityGovernor(render({ maxFps: 60, warmupSeconds: 4 }), Q);
    expect(g.sample(5)).toBe(null);
    expect(run(g, 20, 3.9)).toEqual([]);
    const h = createQualityGovernor(at60(), Q);
    for (let k = 0; k < 10; k++) { h.settle(); expect(run(h, 20, 1)).toEqual([]); run(h, 60, 2); }
    expect(h.settings.rays).toBe(1);
  });
  it('goes all the way down when nothing helps, and stops at the smallest resolution', () => {
    const g = createQualityGovernor(at60(), Q);
    const n = autoSteps(Q, at60(), uses).length - 1;
    expect(run(g, 30, 300).length).toBe(n);
    expect(g.settings.ratio * 2).toBeCloseTo(tuning.render.minPixelRatio);
  });
  it('tries one step better after a long smooth spell', () => {
    const g = createQualityGovernor(at60(), Q);
    play(g, 6, missing(10));
    expect(run(g, 60, Q.retrySeconds + 3)).toEqual(['up']);
    expect(g.settings.rays).toBe(1);
  });
  it('never swings to and fro: a phone that can just do the third step settles there after one more try', () => {
    const g = createQualityGovernor(at60(), Q);
    const steps = autoSteps(Q, at60(), uses);
    const good = (/** @type {number} */ k) => steps.indexOf(g.settings) >= k || steps.findIndex((s) => JSON.stringify(s) === JSON.stringify(g.settings)) >= k;
    const changes = play(g, 3600, (i) => (good(3) ? 1 / 60 : missing(8)(i)));
    expect(changes).toEqual(['down', 'down', 'down', 'up', 'down']);
  });
  it('makes only so many changes in an hour, however the load goes up and down', () => {
    const n = autoSteps(Q, at60(), uses).length - 1;
    for (const swing of [70, 130, 200, 400]) {
      const g = createQualityGovernor(at60(), Q);
      const changes = play(g, 3600, (i, t) => (t % swing < swing / 6 ? missing(6)(i) : 1 / 60));
      const ups = changes.filter((c) => c === 'up').length;
      expect(ups).toBeLessThanOrEqual(n);
      expect(changes.length).toBeLessThanOrEqual(3 * n);
      // The second half hour is quieter than the first: it settles.
      expect(play(g, 3600, (i, t) => (t % swing < swing / 6 ? missing(6)(i) : 1 / 60)).filter((c) => c === 'up').length).toBeLessThanOrEqual(ups);
    }
  });
  it('keeps the inner and the outer screen apart', () => {
    const g = createQualityGovernor(at60(), Q);
    play(g, 10, missing(8), false);
    expect(g.settingsFor(false).rays).toBeLessThan(1);
    expect(g.settingsFor(true).rays).toBe(1);
    run(g, 60, 5, true);
    expect(g.settings.rays).toBe(1);
  });
  it('starts the next time where it was smooth, but not from a step that never was', () => {
    const storage = memory(), make = () => createQualityGovernor(at60(), Q, { storage, version: '1' });
    const g = make();
    play(g, 6, missing(10));
    expect(make().settings.rays).toBe(1); // not smooth yet
    run(g, 60, 15);
    expect(make().settings.rays).toBe(Q.mediumRays);
    g.forget(); // a graphics switch changed
    expect(make().settings.rays).toBe(1);
  });
});

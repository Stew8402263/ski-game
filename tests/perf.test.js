// The numbers behind "Copy results", and that drawing fewer far trees can never hide one you could hit.
import { describe, it, expect } from 'vitest';
import { createFrameStats } from '../src/core/frame-stats.js';
import { isMissed } from '../src/core/quality.js';
import { startLoop } from '../src/core/loop.js';
import { drawsFar } from '../src/world/mountain/trees-mesh.js';
import { tuningDefaults as t } from '../src/config/tuning.js';
import { buildMountain } from '../src/world/mountain/mountain-build.js';
import { createSkierState } from '../src/motion/state.js';
import { noInput } from '../src/motion/input.js';
import { stepSkier } from '../src/motion/step.js';
import { loadBaseline } from '../scripts/graphics/feel.mjs';

const f = { layout: 'inner-upright', work: 2, draws: 60, tris: 218000, res: '1338 × 1738 pixels', missed: false, settled: true, counts: true, x: 0, z: 0 };

describe('missed frames', () => {
  it('are those that took over one and a half refreshes at the cap', () => {
    expect(isMissed(1 / 60, 60, 1.5)).toBe(false);
    expect(isMissed(0.024, 60, 1.5)).toBe(false);
    expect(isMissed(2 / 60, 60, 1.5)).toBe(true);
    expect(isMissed(1 / 60, 120, 1.5)).toBe(true);
  });
});

describe('the slowest frames', () => {
  it('are listed slowest first, with the code of the frame before (which held it up), the place and the reason', () => {
    const s = createFrameStats();
    for (let i = 0; i < 300; i++) s.add(1 / 60, f);
    s.note('lift'); s.note('new shader');
    s.add(1 / 60, { ...f, work: 118, x: 3, z: -893 });
    s.add(0.14, { ...f, missed: true });
    for (let i = 0; i < 300; i++) s.add(1 / 60, f);
    s.add(0.05, { ...f, missed: true });
    const [, line] = s.lines();
    expect(line).toMatch(/^ {2}missed 2 of 603 frames \(0\.3%\); slowest: 140 ms \(code 118\) at -3 across, 893 down, lift \+ new shader; 50 ms \(code 2\) at 0 across, 0 down; 17 ms/);
  });
  it('are only a few, however many there are', () => {
    const s = createFrameStats();
    for (let i = 0; i < 200; i++) s.add(0.02 + (i % 50) / 1000, f);
    expect(s.lines()[1].match(/ ms \(code/g)?.length).toBe(4);
    expect(s.lines()[1]).toContain('slowest: 69 ms');
  });
  it('keeps start-up apart, and leaves out the time under the panel but still shows live fps there', () => {
    const s = createFrameStats();
    for (let i = 0; i < 60; i++) s.add(1 / 30, { ...f, settled: false, missed: true });
    for (let i = 0; i < 60; i++) s.add(1 / 60, f);
    for (let i = 0; i < 60; i++) s.add(1 / 20, { ...f, counts: false });
    expect(s.totals('inner-upright').frames).toBe(60);
    expect(s.fps).toBeCloseTo(20);
    expect(s.lines()[2]).toBe('Not counted above, starting up and trying 120 fps: 2 s at 30 fps, 60 of 60 missed, slowest 33 ms');
  });
  it('knows how often the screen refreshes', () => {
    const s = createFrameStats();
    for (let i = 0; i < 500; i++) s.tick(i * (1000 / 120) + (i % 3) * 0.2);
    expect(s.refresh).toBeGreaterThan(114);
    expect(s.refresh).toBeLessThan(126);
  });
});

describe('the loop', () => {
  it('does not stand still for a frame when told to carry on while already running (a resize does that)', () => {
    /** @type {((now: number) => void)[]} */ let queue = [];
    const g = /** @type {any} */ (globalThis), old = [g.requestAnimationFrame, g.document];
    g.requestAnimationFrame = (/** @type {(now: number) => void} */ cb) => queue.push(cb);
    g.document = { addEventListener() {} };
    let steps = 0, now = 0;
    const loop = startLoop({ stepsPerSecond: 120, maxStepsPerFrame: 20, step: () => { steps++; }, render() {} });
    const frame = () => { const q = queue; queue = []; now += 1000 / 60; q.forEach((cb) => cb(now)); };
    frame(); frame(); frame();
    const before = steps;
    loop.setPaused(false);
    frame();
    expect(steps - before).toBeGreaterThanOrEqual(1);
    // Time spent really paused still doesn't count.
    loop.setPaused(true);
    for (let i = 0; i < 100; i++) frame();
    const held = steps;
    loop.setPaused(false);
    frame();
    expect(steps).toBe(held);
    [g.requestAnimationFrame, g.document] = old;
  });
});

describe('far trees', () => {
  const Q = t.quality;
  it('are all there up to the start distance, thin out after it, and always the same ones', () => {
    for (let i = 0; i < 5000; i++) expect(drawsFar(i, Q.treesFrom, 0, Q.treesFrom, Q.treesOver)).toBe(true);
    const left = (/** @type {number} */ d, /** @type {number} */ share) => { let n = 0; for (let i = 0; i < 5000; i++) if (drawsFar(i, d, share, Q.treesFrom, Q.treesOver)) n++; return n / 5000; };
    expect(left(Q.treesFrom + Q.treesOver / 2, 0.35)).toBeCloseTo(0.675, 1);
    expect(left(Q.treesFrom + Q.treesOver, 0.35)).toBeCloseTo(0.35, 1);
    expect(left(400, 1)).toBe(1);
    // One that shows from afar never goes as you come nearer.
    for (let i = 0; i < 300; i++) for (let d = 300, was = false; d > 150; d -= 3) { const now = drawsFar(i, d, 0.35, Q.treesFrom, Q.treesOver); expect(was && !now).toBe(false); was = now; }
  });

  it('only go missing far beyond where the fastest skier could stop', () => {
    const M = buildMountain(t), runs = Object.entries(loadBaseline());
    // The fastest moment on every recorded run, then full brakes from there.
    let furthest = 0, top = 0;
    for (const [, run] of runs) {
      const fast = run.track.reduce((a, b) => (b[4] > a[4] && !b[5] ? b : a));
      const s = /** @type {import('../src/motion/state.js').SkierState} */ ({ ...skierAt(M, fast) });
      const x = s.x, z = s.z;
      top = Math.max(top, s.speed);
      for (let i = 0; i < 120 * 30 && s.speed > 1; i++) stepSkier(s, { ...noInput(), brake: 1 }, { ...M.shape, trees: [], treesNear: () => [] }, t, 1 / 120);
      furthest = Math.max(furthest, Math.hypot(s.x - x, s.z - z));
    }
    // Trees are sorted again only every 12 m, and the camera can stand some way behind the skier.
    const camera = Math.max(t.lookLab.distance, t.camBehind.distance, 35), nearest = Q.treesFrom - camera - 12;
    expect(top).toBeGreaterThan(20);
    expect(nearest).toBeGreaterThan(furthest * 1.5);
  });
});

/** A skier at a saved spot of a run: x, y, z, heading, speed. @param {ReturnType<typeof buildMountain>} M @param {number[]} b */
function skierAt(M, b) {
  const s = createSkierState(M.shape, b[0], b[2], b[4]), n = M.shape.normalAt(b[0], b[2], { x: 0, y: 1, z: 0 });
  // Along the snow in the direction it was heading (0 = downhill, −z).
  const hx = Math.sin(b[3]), hz = -Math.cos(b[3]), hy = -(n.x * hx + n.z * hz) / n.y, l = Math.hypot(hx, hy, hz);
  return Object.assign(s, { heading: b[3], vx: (hx / l) * b[4], vy: (hy / l) * b[4], vz: (hz / l) * b[4] });
}

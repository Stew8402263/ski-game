import { describe, it, expect } from 'vitest';
import { rig, play, T, c, DT } from './touch-helpers.js';
import { createTerrainShape } from '../src/world/terrain-shape.js';
import { createSkierState } from '../src/motion/state.js';
import { noInput } from '../src/motion/input.js';
import { stepSkier } from '../src/motion/step.js';
import { eventTime } from '../src/input/poles.js';
import { createKeyPoles } from '../src/input/key-poles.js';

/** @typedef {import('../src/input/pole-core.js').PoleEvent} PoleEvent */

/** @type {PoleEvent[]} */
const RUN = [];
/** One finger: down, some moves, up. @param {'L' | 'R'} id @param {number} from @param {number} to @param {number[][]} [moves] [time, dx, dy] */
function touch(id, from, to, moves = []) {
  const x = id === 'L' ? 90 : 310, y = 500;
  RUN.push({ type: 'down', id, x, y, time: from });
  let at = { x, y };
  for (const [time, dx, dy] of moves) { at = { x: x + dx, y: y + dy }; RUN.push({ type: 'move', id, ...at, time }); }
  RUN.push({ type: 'up', id, ...at, time: to });
}
// Pushes, turns, a sharp turn, a drift, a brake, two jumps with tricks.
for (let i = 0; i < 6; i++) touch(i % 2 ? 'R' : 'L', 0.1037 + i * 0.3711, 0.2413 + i * 0.3711);
touch('L', 2.613, 3.481);
touch('R', 3.6027, 4.7071, [[3.9, 20, 3], [3.95, 48, 6], [4.013, 80, 8]]);
touch('L', 4.811, 5.902, [[5.1003, 30, 2], [5.13, 62, 3]]);
touch('R', 6.1, 6.6012, [[6.21, 4, 40], [6.25, 6, 90]]);
touch('L', 7.0031, 7.9, [[7.2207, 0, -40], [7.23, 0, -80]]);
touch('R', 7.0517, 7.88, [[7.2219, 0, -45], [7.24, 2, -84]]);
touch('L', 8.8, 10.2);
touch('L', 10.502, 11.5, [[10.8, -80, 0]]);
touch('R', 10.5611, 11.6);
RUN.sort((a, b) => a.time - b.time);

describe('the same finger movements at 30, 60 and 120 frames a second', () => {
  const terrain = createTerrainShape(T.slope, T.jumps);
  /** @param {number} fps */
  function run(fps) {
    const s = createSkierState(terrain, 0, -5, 0);
    /** @type {import('../src/motion/input.js').SkierInput[]} */
    const inputs = [];
    let flew = false;
    play(RUN, fps, 13, (input) => {
      if (inputs.length >= 12.9 / DT) return;
      inputs.push({ ...input });
      stepSkier(s, input, terrain, T, DT);
      flew ||= s.airborne;
    }, () => s);
    return { inputs, s, flew };
  }
  const a = run(30), b = run(60), d = run(120);
  /** Hold times come from the screen's clock, so they can differ in the last few digits. @param {ReturnType<typeof run>} p @param {ReturnType<typeof run>} q */
  function same(p, q) {
    expect(p.inputs.length).toBe(q.inputs.length);
    let worst = 0;
    p.inputs.forEach((i, n) => {
      for (const k of /** @type {(keyof typeof i)[]} */ (Object.keys(i))) worst = Math.max(worst, Math.abs(i[k] - q.inputs[n][k]));
    });
    expect(worst).toBeLessThan(1e-9);
    for (const k of /** @type {const} */ (['x', 'y', 'z', 'vx', 'vy', 'vz', 'heading'])) expect(p.s[k]).toBeCloseTo(q.s[k], 5);
    expect(p.s.airborne).toBe(q.s.airborne);
  }
  it('gives the same controls step by step, and the same run', () => {
    same(a, b);
    same(b, d);
  });
  it('the run really used every control', () => {
    const used = noInput();
    for (const i of a.inputs) for (const k of /** @type {(keyof typeof used)[]} */ (Object.keys(used))) used[k] = Math.max(used[k], Math.abs(i[k]));
    for (const k of /** @type {const} */ (['turn', 'sharp', 'drift', 'brake', 'push', 'jump'])) expect(used[k], k).toBeGreaterThan(0.3);
    expect(a.flew).toBe(true);
  });
});

describe('the event queue', () => {
  it('waits for the step an event belongs to', () => {
    const r = rig();
    r.down('L', 5.5 * DT);
    const all = r.steps(8);
    expect(all.map((i) => i.turn !== 0)).toEqual([false, false, false, false, false, true, true, true]);
  });
  it('a touch that starts and ends between two steps still counts, once', () => {
    const r = rig();
    r.down('L', 0.001); r.up('L', 0, 0, 0.002);
    expect(r.wait(0.4).filter((i) => i.push > 0)).toHaveLength(1);
  });
  it('a touch that turns up late counts on the next step, as long as it has really been held', () => {
    const r = rig();
    r.steps(30);
    r.down('R', r.now - 0.1);
    expect(r.steps()[0].turn).toBeGreaterThan(0.4);
  });
  it('events from two fingers that arrive out of order are put in time order', () => {
    const r = rig();
    r.down('R', 0.06); r.down('L', 0.01);
    expect(r.wait(0.2).filter((i) => i.jump).length).toBe(1);
    // One finger's own events never swap, whatever their times say.
    const q = rig();
    q.down('L', 0.05); q.up('L', 0, 0, 0.02);
    q.wait(0.1);
    expect(q.core.held).toBe(0);
  });
  it("trusts an event's own time only when it is from the same clock", () => {
    expect(eventTime(1000, 1016)).toBe(1);
    expect(eventTime(1020, 1016)).toBe(1.016); // never in the future
    expect(eventTime(1000, 5000)).toBe(5);
    expect(eventTime(1.7e12, 5000)).toBe(5);
  });
});

describe('steering feel through the real skier', () => {
  const flat = createTerrainShape({ ...T.slope, bumpyLength: 0 });
  /** Most the heading swings, degrees, while a rig plays. @param {number} speed @param {(r: ReturnType<typeof rig>) => void} plan @param {number} seconds */
  function swing(speed, plan, seconds) {
    const r = rig(), s = createSkierState(flat, 0, -20, speed);
    plan(r);
    let most = 0;
    for (let i = 0; i < seconds / DT; i++) {
      const input = r.core.sample(noInput(), (i + 1) * DT, s);
      stepSkier(s, input, flat, T, DT);
      most = Math.max(most, Math.abs(s.heading) * 57.3);
    }
    return most;
  }
  it('a quick tap barely steers, a held press turns properly', () => {
    expect(swing(12, (r) => { r.down('L', 0.01); r.up('L', 0, 0, 0.11); }, 1)).toBeLessThan(5);
    expect(swing(12, (r) => { r.down('L', 0.01); }, 1)).toBeGreaterThan(35);
  });
  it('pushing in rhythm does not wag the skis', () => {
    expect(swing(1, (r) => {
      for (let i = 0; i < 12; i++) {
        const f = i % 2 ? 'R' : 'L', t = 0.01 + i * T.push.idealInterval;
        r.down(f, t); r.up(f, 0, 0, t + 0.18);
      }
    }, 4.5)).toBeLessThan(9);
  });
});

describe('keyboard stand-ins', () => {
  function keyRig() {
    const r = rig();
    const keys = createKeyPoles(T, r.core.add);
    return { ...r, key: (/** @type {string} */ k, down = true) => keys.key(k, down, r.now + DT / 2), keys };
  }
  it('arrows turn, Shift is sharp, C drifts, down brakes', () => {
    const r = keyRig();
    r.key('ArrowLeft');
    expect(r.last(0.4)).toMatchObject({ turn: -1, sharp: 0 });
    r.key('Shift');
    expect(r.last(0.1)).toMatchObject({ turn: -1, sharp: -1 });
    r.key('Shift', false); r.key('c');
    expect(r.last(0.1)).toMatchObject({ turn: -1, sharp: 0, drift: -1 });
    r.key('ArrowDown');
    expect(r.last(0.1)).toMatchObject({ turn: 0, brake: 1 });
    r.keys.releaseAll(r.now);
    expect(r.last(0.1)).toMatchObject(noInput());
    expect(r.core.held).toBe(0);
  });
  it('Space jumps, Z and X push, I flips in the air, and the flip setting leaves keys alone', () => {
    const r = keyRig();
    r.core.setFlip(true);
    r.key(' ');
    expect(r.wait(0.1).filter((i) => i.jump).length).toBe(1);
    r.key('z');
    expect(r.wait(0.1).filter((i) => i.push > 0).length).toBe(1);
    r.key('ArrowRight');
    expect(r.last(0.1).turn).toBeGreaterThan(0);
    r.key('ArrowRight', false);
    r.takeOff(); r.steps();
    r.key('i');
    expect(r.wait(0.1).every((i) => i.jump === 0)).toBe(true);
    expect(r.steps()[0]).toMatchObject({ ly: 1, ry: 1, lx: 0, rx: 0 });
    r.land();
    expect(r.last(0.2)).toMatchObject({ ly: 0, turn: 0, brake: 0 });
  });
  it('left and right arrows pressed together jump, like two thumbs', () => {
    const r = keyRig();
    r.key('ArrowLeft'); r.key('ArrowRight');
    expect(r.wait(0.1).filter((i) => i.jump).length).toBe(1);
    expect(c.jumpPair).toBeGreaterThan(0);
  });
});

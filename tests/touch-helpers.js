// Shared by the touch tests: a pretend skier, finger events by hand, and the
// game loop's own step planning at any frame rate.
import { tuningDefaults } from '../src/config/tuning.js';
import { createPoleCore } from '../src/input/pole-core.js';
import { noInput } from '../src/motion/input.js';
import { createSkierState } from '../src/motion/state.js';
import { planSteps } from '../src/core/loop.js';

/** @typedef {import('../src/input/pole-core.js').PoleEvent} PoleEvent */
/** @typedef {import('../src/motion/input.js').SkierInput} SkierInput */

export const T = tuningDefaults, c = T.touch;
export const DT = 1 / T.sim.stepsPerSecond;

const flat = /** @type {any} */ ({
  heightAt: () => 0,
  normalAt: (/** @type {number} */ _x, /** @type {number} */ _z, /** @type {any} */ o) => Object.assign(o, { x: 0, y: 1, z: 0 }),
});

/** Two halves of a 400-point screen, stepped by hand. */
export function rig() {
  const core = createPoleCore(T);
  core.setSplit(200);
  const s = createSkierState(flat, 0, 0, 10);
  const out = noInput();
  let step = 0;
  const time = () => step * DT;
  const at = { L: { x: 100, y: 500 }, R: { x: 300, y: 500 } };
  return {
    core, s, out,
    /** The time of the last step. */
    get now() { return time(); },
    /** @param {'L' | 'R'} f @param {number} [when] */
    down(f, when = time() + DT / 2) { core.add({ type: 'down', id: f, ...at[f], time: when }); },
    /** Moves a finger to this far from where it first went down. @param {'L' | 'R'} f @param {number} dx right @param {number} dy down @param {number} [when] */
    drag(f, dx, dy, when = time() + DT / 2) { core.add({ type: 'move', id: f, x: at[f].x + dx, y: at[f].y + dy, time: when }); },
    /** @param {'L' | 'R'} f @param {number} [dx] @param {number} [dy] @param {number} [when] */
    up(f, dx = 0, dy = 0, when = time() + DT / 2) { core.add({ type: 'up', id: f, x: at[f].x + dx, y: at[f].y + dy, time: when }); },
    /** Runs steps and returns a copy of every step's controls. @param {number} [n] @returns {SkierInput[]} */
    steps(n = 1) {
      /** @type {SkierInput[]} */
      const all = [];
      for (let i = 0; i < n; i++) all.push({ ...core.sample(out, ++step * DT, s) });
      return all;
    },
    /** @param {number} seconds */
    wait(seconds) { return this.steps(Math.round(seconds / DT)); },
    /** @param {number} seconds */
    last(seconds) { const all = this.wait(seconds); return all[all.length - 1]; },
    takeOff() { s.airborne = true; },
    land() { s.airborne = false; },
  };
}

/**
 * Plays a list of finger events the way the browser would: at each frame, the
 * events that have happened by then arrive, then that frame's steps run.
 * @param {PoleEvent[]} events @param {number} fps @param {number} seconds
 * @param {(input: SkierInput, time: number) => void} onStep
 * @param {() => import('../src/motion/state.js').SkierState} skier
 * @param {(core: ReturnType<typeof createPoleCore>) => void} [setUp]
 */
export function play(events, fps, seconds, onStep, skier, setUp) {
  const core = createPoleCore(T);
  core.setSplit(200);
  setUp?.(core);
  const out = noInput(), start = 5;
  let acc = 0, sent = 0;
  for (let i = 1; i <= Math.round(seconds * fps); i++) {
    const now = start + i / fps;
    while (sent < events.length && start + events[sent].time <= now) {
      core.add({ ...events[sent], time: start + events[sent].time });
      sent++;
    }
    const plan = planSteps(acc, 1 / fps, DT, T.sim.maxStepsPerFrame);
    acc = plan.accumulator;
    for (let k = 0; k < plan.steps; k++) {
      const time = now - acc - (plan.steps - 1 - k) * DT;
      onStep(core.sample(out, time, skier()), time - start);
    }
  }
}

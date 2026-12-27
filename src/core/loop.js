// Fixed-step game loop: physics runs at a steady rate, drawing happens once
// per screen refresh (or less often, under the frame cap) and blends between
// the last two physics states.
import { frameDue } from './quality.js';

/**
 * Works out how many fixed physics steps to run for the time that passed.
 * Pure function so it can be unit tested.
 * @param {number} accumulator leftover time from earlier frames, seconds
 * @param {number} frameTime time since the last frame, seconds
 * @param {number} stepTime length of one physics step, seconds
 * @param {number} maxSteps most steps allowed in one frame
 * @returns {{ steps: number, accumulator: number, alpha: number }}
 */
export function planSteps(accumulator, frameTime, stepTime, maxSteps) {
  let acc = accumulator + Math.max(0, frameTime);
  let steps = Math.floor(acc / stepTime);
  if (steps > maxSteps) {
    steps = maxSteps;
    acc = steps * stepTime; // drop the extra time instead of spiralling
  }
  acc -= steps * stepTime;
  return { steps, accumulator: acc, alpha: acc / stepTime };
}

/**
 * @typedef {object} LoopOptions
 * @property {number} stepsPerSecond
 * @property {number} maxStepsPerFrame
 * @property {(dt: number, time: number) => void} step one physics step; `time` is the moment it stands for, in seconds on performance.now()'s clock
 * @property {(alpha: number, frameTime: number) => void} render draw a frame
 * @property {() => void} [idle] cheap check run every frame, even while paused
 * @property {() => number} [maxFps] frame cap, read every screen refresh (0: none)
 */

/**
 * Starts the loop. Drawing stops while the page is hidden. While paused, no
 * physics or drawing happens (apart from a still frame asked for with
 * redraw); only the cheap idle check runs, so the game can notice when to resume.
 * @param {LoopOptions} opts
 * @returns {{ setPaused: (p: boolean) => void, redraw: () => void, readonly paused: boolean }}
 */
export function startLoop(opts) {
  const stepTime = 1 / opts.stepsPerSecond;
  let accumulator = 0;
  let last = -1;
  /** @type {number} */
  let rafId = 0;
  let paused = false;
  let redraw = false;
  let lastAlpha = 0;

  /** @param {number} now */
  function frame(now) {
    rafId = requestAnimationFrame(frame);
    if (opts.idle) opts.idle();
    if (paused) {
      last = -1; // don't count paused time as physics time
      // One still frame when asked (e.g. the screen was resized under the pause menu).
      if (redraw) { redraw = false; opts.render(lastAlpha, 0); }
      return;
    }
    const frameTime = last < 0 ? 0 : (now - last) / 1000;
    // Under the frame cap, skip this screen refresh; the time carries over.
    if (last >= 0 && opts.maxFps && !frameDue(frameTime, opts.maxFps())) return;
    last = now;
    const plan = planSteps(accumulator, frameTime, stepTime, opts.maxStepsPerFrame);
    accumulator = plan.accumulator;
    // Each step gets its own moment, so a touch lands on the same step however often the screen draws.
    const end = now / 1000 - accumulator;
    for (let i = 0; i < plan.steps; i++) opts.step(stepTime, end - (plan.steps - 1 - i) * stepTime);
    lastAlpha = plan.alpha;
    opts.render(plan.alpha, frameTime);
  }

  function onVisibility() {
    if (document.hidden) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    } else if (!rafId) {
      last = -1; // don't count the hidden time
      rafId = requestAnimationFrame(frame);
    }
  }

  document.addEventListener('visibilitychange', onVisibility);
  rafId = requestAnimationFrame(frame);

  return {
    setPaused(p) {
      if (paused && !p) last = -1; // only when it really was paused: otherwise the skier would stop for one frame
      paused = p;
    },
    /** While paused, draws one still frame on the next screen refresh. */
    redraw() { redraw = true; },
    get paused() { return paused; },
  };
}

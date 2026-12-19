// Fixed-step game loop: physics runs at a steady rate, drawing happens once
// per screen refresh and blends between the last two physics states.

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
 * @property {(dt: number) => void} step one physics step
 * @property {(alpha: number, frameTime: number) => void} render draw a frame
 */

/**
 * Starts the loop. Drawing stops while the page is hidden.
 * @param {LoopOptions} opts
 */
export function startLoop(opts) {
  const stepTime = 1 / opts.stepsPerSecond;
  let accumulator = 0;
  let last = -1;
  /** @type {number} */
  let rafId = 0;

  /** @param {number} now */
  function frame(now) {
    rafId = requestAnimationFrame(frame);
    const frameTime = last < 0 ? 0 : (now - last) / 1000;
    last = now;
    const plan = planSteps(accumulator, frameTime, stepTime, opts.maxStepsPerFrame);
    accumulator = plan.accumulator;
    for (let i = 0; i < plan.steps; i++) opts.step(stepTime);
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
}

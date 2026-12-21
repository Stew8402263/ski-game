// Kickers (jumps) on the test slope, as pure maths. Each kicker is a ramp that
// curves up to a lip, then drops away down a steep back face. Its height is
// added on top of the slope, so the landing is the slope itself.
//
// Distances are "down the run" (s = -z), like the rest of the slope.

/**
 * @typedef {object} Kicker
 * @property {string} name small, medium or large
 * @property {number} lip distance down the run of the lip, metres
 * @property {number} height lip height above the slope, metres
 * @property {number} length ramp length before the lip, metres
 * @property {number} back back face length after the lip, metres
 * @property {number} x centre across the run, metres
 * @property {number} halfWidth metres
 */

/** @typedef {typeof import('../config/tuning.js').tuning.jumps} JumpTuning */

/** Metres over which a kicker's sides blend into the slope. */
const SIDE_FADE = 1.5;

/** @param {number} t */
const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/**
 * The three kickers from the tuning numbers. A position of 0 leaves that one out.
 * @param {JumpTuning} j
 * @returns {Kicker[]}
 */
export function kickerList(j) {
  /** @type {Kicker[]} */
  const list = [];
  const add = (/** @type {string} */ name, /** @type {number} */ at, /** @type {number} */ height, /** @type {number} */ length) => {
    if (at <= 0 || height <= 0 || length <= 0) return;
    list.push({ name, lip: at, height, length, back: height * j.backScale, x: j.offsetX, halfWidth: j.width / 2 });
  };
  add('small', j.smallAt, j.smallHeight, j.smallLength);
  add('medium', j.mediumAt, j.mediumHeight, j.mediumLength);
  add('large', j.largeAt, j.largeHeight, j.largeLength);
  return list;
}

/**
 * How high one kicker raises the snow at (x, s). Zero away from it.
 * The ramp is a curve (height × u²) that gets steeper toward the lip; the back
 * face starts steep and flattens out (height × (1 − u)²), so the lip is sharp.
 * @param {Kicker} k
 * @param {number} x across the run
 * @param {number} s down the run
 */
export function kickerHeight(k, x, s) {
  const start = k.lip - k.length;
  if (s <= start || s >= k.lip + k.back) return 0;
  const side = smooth((k.halfWidth - Math.abs(x - k.x)) / SIDE_FADE);
  if (side <= 0) return 0;
  let h;
  if (s <= k.lip) {
    const u = (s - start) / k.length;
    h = k.height * u * u;
  } else {
    const u = 1 - (s - k.lip) / k.back;
    h = k.height * u * u;
  }
  return h * side;
}

/**
 * Lip angle above the slope, degrees (the ramp's steepness at the lip).
 * @param {Kicker} k
 */
export function lipAngleDeg(k) {
  return (Math.atan((2 * k.height) / k.length) * 180) / Math.PI;
}

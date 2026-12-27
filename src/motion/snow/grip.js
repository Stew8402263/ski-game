// Grip: how the snow turns the momentum. The velocity is split into a part
// along the skis and a part sideways. The edges fight the sideways part, and
// that push is what bends the path round toward the skis. A clean carve hands
// nearly all of the lost sideways speed back as forward speed; a skid or a
// drift scrubs it away. Pure maths, on a flat plane: `along` and `side` are
// in the averaged slope under the skis.
import { DEG, clamp01 } from '../vec.js';
import { mixTurn, smooth } from './steer.js';

/** @typedef {import('../state.js').SkierState} SkierState */
/** @typedef {import('../state.js').Tuning} Tuning */

/** Slip angles between which the edges stop biting and just slide, degrees. */
const LET_GO = [26, 58];
/** Sliding slower than this (m/s) the edges bite fully, whatever the angle: standing across the hill doesn't slip. */
const STANDING = 2.5;

/**
 * One step of the edges at work.
 * @param {SkierState} s @param {Tuning} t @param {number} dt
 * @param {{ along: number, side: number }} v speed the way you face, and to your right; changed in place
 * @returns {number} sideways push of the snow, m/s² (+ = to the right)
 */
export function edgeGrip(s, t, dt, v) {
  const T = t.turn;
  const before = Math.hypot(v.along, v.side);
  if (before < 1e-6) return 0;
  const angle = Math.atan2(Math.abs(v.side), Math.abs(v.along)) / DEG;
  // The more sideways the skis are, the less they bite.
  const loose = smooth(LET_GO[0], LET_GO[1], angle) * clamp01(before / STANDING);
  const mix = (/** @type {number} */ gentle, /** @type {number} */ sharp, /** @type {number} */ drift) => {
    const m = mixTurn(s, gentle, sharp, drift);
    return m + (drift - m) * loose;
  };
  const strength = t.knobs.grip * (1 + (T.powderGrip - 1) * s.powder);
  const push = Math.min(T.mostGrip, mix(T.carveHold, T.sharpHold, T.driftHold) + mix(T.carveGrip, T.sharpGrip, T.driftGrip) * Math.abs(v.side)) * strength;
  const change = Math.min(Math.abs(v.side), push * dt) * -Math.sign(v.side);
  v.side += change;
  const after = Math.hypot(v.along, v.side);
  // A carve or a sharp turn gives speed back only while the edges bite.
  const bite = 1 - smooth(LET_GO[0], LET_GO[1], angle);
  const keep = s.ease > 0 ? bite : mixTurn(s, T.carveKeep * bite, T.sharpKeep * bite, T.driftKeep);
  const kept = after + (before - after) * keep;
  if (after > 1e-6) { v.along *= kept / after; v.side *= kept / after; }
  return change / dt;
}

/**
 * Slowing from the skis scraping sideways through the snow, m/s². Uses the slide measured this step.
 * @param {SkierState} s @param {Tuning} t @param {number} speed
 */
export function scrub(s, t, speed) {
  const T = t.turn, drift = Math.min(1, Math.abs(s.driftIn));
  const how = T.sharpScrub * (1 - drift) + T.driftScrub * t.knobs.driftSlowdown * drift;
  return how * s.skid * clamp01(speed / T.scrubFade) * (s.ease > 0 ? 0 : 1);
}

/** Fills in how the skis are sliding. @param {SkierState} s @param {Tuning} t @param {{ along: number, side: number }} v */
export function measureSlip(s, t, v) {
  const T = t.turn, speed = Math.hypot(v.along, v.side);
  if (speed < t.glide.minSpeed) { s.slip = 0; s.skid = 0; s.sideSpeed = 0; return; }
  s.slip = Math.atan2(v.side, v.along);
  s.sideSpeed = Math.abs(v.side);
  s.skid = clamp01((Math.abs(s.slip) / DEG - T.skidFrom) / Math.max(1, T.skidFull - T.skidFrom)) * clamp01(s.sideSpeed / T.skidSpeed);
}

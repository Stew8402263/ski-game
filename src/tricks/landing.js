// Landing grades: how well the skis meet the snow. Pure maths, unit tested.
//
// Two things are checked when the skier touches down:
//   tilt – how far the skis' "up" is from the snow's "up" (nose or tail
//          first, or on one edge). Upside down is always a crash.
//   yaw  – how far the skis point from the direction of travel along the
//          snow. Riding backwards counts as lined up (that's switch).
// The worse of the two picks the grade.

/** @typedef {'Perfect' | 'Good' | 'Sketchy' | 'Crash'} Grade */
/** @typedef {{ x: number, y: number, z: number }} Vec */
/** @typedef {{ tiltDeg: number, yawDeg: number, upsideDown: boolean }} LandingErrors */
/** @typedef {typeof import('../config/tuning.js').tuning.landing} LandingTuning */

const DEG = 180 / Math.PI;

/** @param {Vec} a @param {Vec} b */
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;

/**
 * Removes the part of `v` along unit vector `n`, leaving it flat on that plane.
 * @param {Vec} v @param {Vec} n
 * @returns {Vec}
 */
function flatten(v, n) {
  const d = dot(v, n);
  return { x: v.x - d * n.x, y: v.y - d * n.y, z: v.z - d * n.z };
}

/** @param {Vec} v */
const len = (v) => Math.hypot(v.x, v.y, v.z);

/**
 * How far off a landing is.
 * @param {Vec} skiForward unit vector along the skis (tips)
 * @param {Vec} skiUp unit vector out of the top of the skis
 * @param {Vec} normal unit vector up out of the snow
 * @param {Vec} velocity metres per second
 * @param {number} [minSpeed] below this sliding speed the yaw doesn't matter
 * @returns {LandingErrors}
 */
export function landingErrors(skiForward, skiUp, normal, velocity, minSpeed = 0.5) {
  const upDot = Math.max(-1, Math.min(1, dot(skiUp, normal)));
  const tiltDeg = Math.acos(upDot) * DEG;
  let yawDeg = 0;
  const v = flatten(velocity, normal);
  const f = flatten(skiForward, normal);
  const vl = len(v), fl = len(f);
  if (vl > minSpeed && fl > 1e-6) {
    const c = Math.abs(dot(v, f)) / (vl * fl); // forwards or backwards both count
    yawDeg = Math.acos(Math.min(1, c)) * DEG;
  }
  return { tiltDeg, yawDeg, upsideDown: upDot < 0 };
}

/**
 * The grade for a landing, or null for a hop too short to count.
 * @param {LandingErrors} e
 * @param {number} airTime seconds in the air
 * @param {LandingTuning} t
 * @returns {Grade | null}
 */
export function gradeLanding(e, airTime, t) {
  if (e.upsideDown) return 'Crash';
  if (airTime < t.minAirTime) return null;
  const worst = Math.max(e.tiltDeg, e.yawDeg);
  if (worst <= t.perfectDeg) return 'Perfect';
  if (worst <= t.goodDeg) return 'Good';
  if (worst <= t.sketchyDeg) return 'Sketchy';
  return 'Crash';
}

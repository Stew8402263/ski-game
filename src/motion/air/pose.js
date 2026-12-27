// The skier's 3D pose while flying, sliding a bar or tumbling: reading and
// writing the orientation in the shared state. Pure maths.
import { fromForwardUp, upOf, forwardOf, rotate } from '../../tricks/quat.js';

/** @typedef {import('../state.js').SkierState} SkierState */
/** @typedef {import('../../tricks/quat.js').Quat} Quat */
/** @typedef {{ x: number, y: number, z: number }} Vec */

/** The skier's orientation from the state. @param {SkierState} s @returns {Quat} */
export function orientation(s) {
  return { x: s.qx, y: s.qy, z: s.qz, w: s.qw };
}

/** Stores an orientation, and the body's up direction with it. @param {SkierState} s @param {Quat} q */
export function setBody(s, q) {
  s.qx = q.x; s.qy = q.y; s.qz = q.z; s.qw = q.w;
  const up = upOf(q);
  s.ux = up.x; s.uy = up.y; s.uz = up.z;
}

/**
 * Stores an orientation and keeps the up direction and heading in step with
 * it. The heading is the level direction square to the skier's own right, so
 * it holds still through a flip or a roll and only spins change it.
 * @param {SkierState} s @param {Quat} q
 */
export function setOrientation(s, q) {
  setBody(s, q);
  const r = rotate(q, { x: 1, y: 0, z: 0 });
  if (Math.hypot(r.x, r.z) < 0.2) return; // on edge in mid roll: no clear heading, keep the last one
  const flip = s.uy < 0.5 && r.x * Math.cos(s.heading) + r.z * Math.sin(s.heading) < 0 ? -1 : 1;
  s.heading = Math.atan2(r.z * flip, r.x * flip);
}

/**
 * The heading of skis that lie along `v` on a slope with this normal (the
 * reverse of alongSlope in vec.js, so nothing jumps between air and snow).
 * @param {Vec} v @param {Vec} n
 */
export function headingAlong(v, n) {
  const k = v.y / (n.y || 1e-9);
  return Math.atan2(v.x - k * n.x, -(v.z - k * n.z));
}

/**
 * Skis flat on the snow, turned `share` of the way toward the direction of
 * travel, forwards or backwards, whichever is nearer.
 * @param {Quat} q @param {Vec} travel @param {Vec} n
 * @returns {{ yaw: number, turned: (share: number) => Quat }} yaw = how far off they are now, radians
 */
export function towardTravel(q, travel, n) {
  const f = forwardOf(q);
  const flat = (/** @type {Vec} */ v) => {
    const d = v.x * n.x + v.y * n.y + v.z * n.z;
    return { x: v.x - d * n.x, y: v.y - d * n.y, z: v.z - d * n.z };
  };
  const a = flat(f), b = flat(travel);
  const la = Math.hypot(a.x, a.y, a.z), lb = Math.hypot(b.x, b.y, b.z);
  if (la < 1e-3 || lb < 0.5) return { yaw: 0, turned: () => fromForwardUp(f, n) };
  let c = (a.x * b.x + a.y * b.y + a.z * b.z) / (la * lb);
  // Sideways part: (a × b) · n, + = travel is to the left of the skis.
  let s = ((a.y * b.z - a.z * b.y) * n.x + (a.z * b.x - a.x * b.z) * n.y + (a.x * b.y - a.y * b.x) * n.z) / (la * lb);
  if (c < 0) { c = -c; s = -s; }
  const yaw = Math.atan2(s, c);
  return {
    yaw,
    turned(share) {
      const w = yaw * share, cos = Math.cos(w), sin = Math.sin(w);
      // Turns a about n (they're square to each other): a cos + (n × a) sin.
      return fromForwardUp({
        x: a.x * cos + (n.y * a.z - n.z * a.y) * sin,
        y: a.y * cos + (n.z * a.x - n.x * a.z) * sin,
        z: a.z * cos + (n.x * a.y - n.y * a.x) * sin,
      }, n);
    },
  };
}

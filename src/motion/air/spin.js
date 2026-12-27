// How the body turns in the air: spins, flips, rolls and their mixes build up
// with some weight, carry on while held, and slow as the body opens when let
// go, easing off early or late (within reason) so they finish lined up with
// the landing. Pure maths, run inside the fixed 120 Hz step.
import { DEG, clamp } from '../vec.js';
import { isRotating } from '../../tricks/air-gestures.js';
import { rotate, forwardOf, upOf, spinBody, slerp, fromForwardUp } from '../../tricks/quat.js';
import { towardTravel } from './pose.js';

/** @typedef {import('../state.js').SkierState} SkierState */
/** @typedef {import('../state.js').Tuning} Tuning */
/** @typedef {import('../../tricks/air-gestures.js').AirIntent} AirIntent */
/** @typedef {import('../../tricks/quat.js').Quat} Quat */
/** @typedef {{ x: number, y: number, z: number }} Vec */

/** Below this turning speed (radians per second) there's nothing left to line up. */
const STILL = 0.1;
/** The body must tip this much through a turn (0 to 1) before "upright" matters more than "lined up". */
const TIPS = 0.2;

/** Spin speed asked for: holding one pole, dragging it out, or both poles sideways. @param {number} yaw 0..2 @param {Tuning['rotate']} k */
function spinRate(yaw, k) {
  const y = Math.abs(yaw);
  return y <= 1 ? k.holdSpin + (k.dragSpin - k.holdSpin) * y : k.dragSpin + (k.bothSpin - k.dragSpin) * (y - 1);
}

/**
 * The turning speed the thumbs ask for, round the skier's own axes, radians
 * per second: x = right (+ = backflip), y = up (+ = left spin), z = back (+ = left roll).
 * @param {AirIntent} intent @param {Tuning} t
 * @returns {Vec}
 */
export function wantedSpin(intent, t) {
  const k = t.rotate, all = DEG * t.knobs.spinSpeed;
  const style = intent.style === 'tuck' ? 1 + k.tuckBoost : intent.style === 'layout' ? 1 - k.layoutSlow : 1;
  const spin = intent.yaw ? spinRate(intent.yaw, k) * (intent.cls === 'offaxis' ? k.offAxisSpin * Math.abs(intent.yaw) : 1) : 0;
  const w = { x: intent.pitch * k.flipRate * style * all, y: -Math.sign(intent.yaw) * spin * all, z: -intent.roll * k.rollRate * all };
  // A body only has so much turning in it: mixing a flip with a spin shares it out.
  if (intent.cls === 'rodeo' || intent.cls === 'misty' || intent.cls === 'offaxis') {
    const most = k.mixRate * all, now = Math.hypot(w.x, w.y, w.z);
    if (now > most) { w.x *= most / now; w.y *= most / now; w.z *= most / now; }
  }
  return w;
}

/**
 * Changes the skier's turning speed for one step, from what the thumbs ask.
 * @param {SkierState} s @param {AirIntent} intent @param {Vec} n the snow they'll land on @param {Tuning} t @param {number} dt
 */
export function driveSpin(s, intent, n, t, dt) {
  const k = t.rotate;
  if (s.tapSpin > 0) {
    // Spin tap: a quick extra half turn, whatever the thumbs do.
    s.tapSpin = Math.max(0, s.tapSpin - dt);
    s.wy = (s.wy < 0 ? -1 : 1) * k.tapRate * DEG;
    return;
  }
  if (isRotating(intent.cls)) {
    // Builds: a push that can only be so strong, softening near full speed.
    const w = wantedSpin(intent, t);
    const kick = 1 + (k.dragKick - 1) * Math.min(1, Math.abs(intent.yaw));
    const f = 1 - Math.exp(-k.buildRate * kick * dt);
    let dx = (w.x - s.wx) * f, dy = (w.y - s.wy) * f, dz = (w.z - s.wz) * f;
    const push = Math.hypot(dx, dy, dz), most = k.buildPush * DEG * t.knobs.spinSpeed * kick * dt;
    if (push > most) { dx *= most / push; dy *= most / push; dz *= most / push; }
    s.wx += dx; s.wy += dy; s.wz += dz;
    return;
  }
  // Grabbing keeps you compact, so the turning carries on; letting go opens the body.
  const rate = intent.cls === 'align' ? k.alignStop : s.grab ? k.grabSlow : k.releaseRate * lineUp(s, n, k);
  const keep = Math.exp(-rate * dt);
  s.wx *= keep; s.wy *= keep; s.wz *= keep;
}

/**
 * How much quicker or slower than usual to stop turning, so it finishes
 * lined up: upright for flips and rolls, along the way you're flying for spins.
 * @param {SkierState} s @param {Vec} n @param {Tuning['rotate']} k
 */
function lineUp(s, n, k) {
  const speed = Math.hypot(s.wx, s.wy, s.wz);
  if (speed < STILL || k.lineUp <= 0) return 1;
  const q = { x: s.qx, y: s.qy, z: s.qz, w: s.qw };
  const axis = rotate(q, { x: s.wx / speed, y: s.wy / speed, z: s.wz / speed });
  // Turning on by an angle a, "how lined up" goes A + B cos a + C sin a: best at atan2(C, B).
  let { b, c } = swing(upOf(q), axis, n);
  let every = Math.PI * 2;
  if (Math.hypot(b, c) < TIPS) {
    const v = Math.hypot(s.vx, s.vy, s.vz);
    if (v < 1) return 1;
    ({ b, c } = swing(forwardOf(q), axis, { x: s.vx / v, y: s.vy / v, z: s.vz / v }));
    every = Math.PI; // backwards is as good as forwards
  }
  const coast = speed / k.releaseRate; // how far it would turn on its own
  let best = Math.atan2(c, b);
  best += Math.round((coast - best) / every) * every;
  if (best <= 1e-3) return 1 + k.lineUp;
  return clamp(coast / best, 1 / (1 + k.lineUp), 1 + k.lineUp);
}

/** How a direction's match with `goal` swings as it turns round an axis. @param {Vec} v @param {Vec} a unit axis @param {Vec} goal */
function swing(v, a, goal) {
  const along = v.x * a.x + v.y * a.y + v.z * a.z;
  const px = v.x - along * a.x, py = v.y - along * a.y, pz = v.z - along * a.z;
  const qx = a.y * v.z - a.z * v.y, qy = a.z * v.x - a.x * v.z, qz = a.x * v.y - a.y * v.x;
  return { b: px * goal.x + py * goal.y + pz * goal.z, c: qx * goal.x + qy * goal.y + qz * goal.z };
}

/**
 * Turns the body for one step, and once it has nearly stopped turning helps
 * the skis level with the landing and round to the way you're flying.
 * @param {Quat} q @param {SkierState} s @param {AirIntent} intent @param {Vec} n the snow they'll land on @param {Tuning} t @param {number} dt
 * @returns {Quat}
 */
export function turnBody(q, s, intent, n, t, dt) {
  const k = t.rotate;
  q = spinBody(q, { x: s.wx, y: s.wy, z: s.wz }, dt);
  if (s.tapSpin > 0 || isRotating(intent.cls)) return q;
  const way = towardTravel(q, { x: s.vx, y: s.vy, z: s.vz }, n);
  if (intent.cls === 'align') return slerp(q, way.turned(1), 1 - Math.exp(-k.alignRate * dt));
  const calm = clamp(1 - Math.hypot(s.wx, s.wy, s.wz) / (k.helpBelow * DEG), 0, 1);
  if (calm <= 0) return q;
  const up = upOf(q);
  const tilt = Math.acos(clamp(up.x * n.x + up.y * n.y + up.z * n.z, -1, 1));
  // Just riding off something, with no trick asked for, always comes level and round: no surprise crashes.
  if (s.tricked && tilt > k.assistDeg * DEG) return q;
  // Round to the way you're flying first (keeping the tilt), then level.
  const flat = fromForwardUp(forwardOf(q), n);
  const rate = !s.tricked ? k.rideYawRate : Math.abs(way.yaw) <= k.assistYawDeg * DEG ? k.yawRate : 0;
  const yaw = 1 - Math.exp(-rate * calm * dt);
  q = slerp(q, flat, 1 - Math.exp(-k.levelRate * calm * dt));
  return yaw > 0 ? turnAbout(q, n, way.yaw * yaw) : q;
}

/** Turns an orientation by an angle round a world axis. @param {Quat} q @param {Vec} a unit axis @param {number} angle @returns {Quat} */
function turnAbout(q, a, angle) {
  const inv = { x: -q.x, y: -q.y, z: -q.z, w: q.w };
  return spinBody(q, rotate(inv, { x: a.x * angle, y: a.y * angle, z: a.z * angle }), 1);
}

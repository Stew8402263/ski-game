// Camera maths with no three.js scene, so it can be unit tested: smooth
// following that comes out the same at any frame rate, where the camera sits
// for a given angle and distance, how to turn it so the skier lands on a
// chosen spot of the screen, where a point is drawn, easing out with speed,
// and the framing numbers per layout.

const RAD = Math.PI / 180;

/**
 * How far to move toward a target this frame for a given follow rate
 * (per second). Frame-rate independent: two half frames equal one full frame.
 * @param {number} rate per second
 * @param {number} dt seconds
 */
export function smoothFactor(rate, dt) {
  return 1 - Math.exp(-rate * dt);
}

/**
 * Follows a target that moved evenly from `from` to `to` during this frame.
 * Exact for that movement, so 30, 60 and 120 frames a second end up in the
 * same place even while the target is moving.
 * @param {number} now current value
 * @param {number} from the target at the last frame
 * @param {number} to the target now
 * @param {number} rate per second
 * @param {number} dt seconds
 */
export function followMoving(now, from, to, rate, dt) {
  if (dt <= 0) return now;
  if (!(rate * dt > 1e-6)) return now + (to - now) * Math.max(0, rate) * dt;
  const lag = (to - from) / (rate * dt); // how far behind a steady movement it stays
  return to - lag + (now - from + lag) * Math.exp(-rate * dt);
}

/**
 * A number that glides to its target: it starts and stops gently (two
 * followers in a row), so its speed never jumps.
 * @param {number} [start]
 */
export function createGlide(start = 0) {
  let target = start, first = start, value = start;
  return {
    get value() { return value; },
    /** @param {number} to @param {number} rate per second @param {number} dt seconds */
    update(to, rate, dt) {
      const before = first;
      first = followMoving(first, target, to, rate, dt);
      value = followMoving(value, before, first, rate, dt);
      target = to;
      return value;
    },
    /** Straight there. @param {number} to */
    snap(to) { target = first = value = to; return to; },
  };
}

/**
 * Follows a moving thing without shaking and without trailing behind it: on a
 * steady movement it sits exactly on it, and only sudden changes are smoothed.
 * @param {number} [start]
 */
export function createTracker(start = 0) {
  let target = start, a = start, b = start;
  return {
    get value() { return 2 * a - b; },
    /** @param {number} to @param {number} rate per second @param {number} dt seconds */
    update(to, rate, dt) {
      const before = a;
      a = followMoving(a, target, to, rate, dt);
      b = followMoving(b, before, a, rate, dt);
      target = to;
      return 2 * a - b;
    },
    /** Straight there. @param {number} to */
    snap(to) { target = a = b = to; return to; },
  };
}

/** Wraps an angle into -π..π. @param {number} a radians */
export function wrapAngle(a) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

/** 0 below `from`, 1 above `to`, smooth between. @param {number} from @param {number} to @param {number} v */
export function smoothBetween(from, to, v) {
  const f = to > from ? Math.min(1, Math.max(0, (v - from) / (to - from))) : v >= to ? 1 : 0;
  return f * f * (3 - 2 * f);
}

/**
 * Where the camera sits relative to the point it watches: behind the yaw
 * direction and up, looking down at `pitchDeg`.
 * @param {number} yaw radians
 * @param {number} pitchDeg look-down angle, degrees (90 = straight down)
 * @param {number} distance metres from the point
 * @returns {{ x: number, y: number, z: number }}
 */
export function orbitOffset(yaw, pitchDeg, distance) {
  const p = pitchDeg * RAD;
  const flat = Math.cos(p) * distance;
  return { x: -Math.sin(yaw) * flat, y: Math.sin(p) * distance, z: Math.cos(yaw) * flat };
}

/**
 * How far to tilt the camera up (radians) after aiming at the skier, so the
 * skier appears `screenY` of the way down the screen (0.5 = middle).
 * @param {number} screenY 0 top .. 1 bottom
 * @param {number} fovDeg vertical field of view, degrees
 */
export function aimTilt(screenY, fovDeg) {
  const half = (fovDeg * RAD) / 2;
  return Math.atan((2 * screenY - 1) * Math.tan(half));
}

/**
 * One finished camera picture: what it watches and how.
 * @typedef {object} Shot
 * @property {number} x the point it watches
 * @property {number} y
 * @property {number} z
 * @property {number} yaw which way it looks, seen from above (radians, 0 = -z)
 * @property {number} pitch look-down angle of the line to that point, radians
 * @property {number} distance metres
 * @property {number} fov vertical field of view, degrees
 * @property {number} aspect picture width ÷ height
 * @property {number} sx where the point is drawn: 0 left .. 1 right
 * @property {number} sy 0 top .. 1 bottom
 */

/** @typedef {{ x: number, y: number, z: number, yaw: number, pitch: number }} Placed camera position and turn, radians */

/**
 * Works out where the camera stands and how it is turned so the watched point
 * is drawn exactly at (sx, sy), with the picture always level.
 * @param {Shot} s @param {Placed} out
 */
export function placeCamera(s, out) {
  const flat = Math.cos(s.pitch) * s.distance;
  out.x = s.x - Math.sin(s.yaw) * flat;
  out.y = s.y + Math.sin(s.pitch) * s.distance;
  out.z = s.z + Math.cos(s.yaw) * flat;
  const tan = Math.tan((s.fov * RAD) / 2);
  const right = (2 * s.sx - 1) * tan * s.aspect, up = (1 - 2 * s.sy) * tan;
  // The ray through (sx, sy) must look down at `pitch`.
  const want = (Math.sqrt(1 + right * right + up * up) * Math.sin(s.pitch)) / Math.sqrt(1 + up * up);
  out.pitch = Math.asin(Math.min(1, want)) + Math.atan(up);
  out.yaw = s.yaw - Math.atan2(right, Math.cos(out.pitch) + up * Math.sin(out.pitch));
  return out;
}

/**
 * Where a point is drawn: 0 left .. 1 right, 0 top .. 1 bottom.
 * @param {Shot} s @param {Placed} at the camera, from placeCamera
 * @param {number} x @param {number} y @param {number} z the point
 * @param {{ x: number, y: number, front: boolean }} out `front` is false behind the camera
 */
export function drawnAt(s, at, x, y, z, out) {
  const dx = x - at.x, dy = y - at.y, dz = z - at.z;
  const sinY = Math.sin(at.yaw), cosY = Math.cos(at.yaw), sinP = Math.sin(at.pitch), cosP = Math.cos(at.pitch);
  const ahead = dx * sinY - dz * cosY, right = dx * cosY + dz * sinY;
  const depth = ahead * cosP - dy * sinP, up = ahead * sinP + dy * cosP;
  const tan = Math.tan((s.fov * RAD) / 2);
  out.front = depth > 0.1;
  const d = Math.max(0.1, depth);
  out.x = 0.5 + right / (d * tan * s.aspect) / 2;
  out.y = 0.5 - up / (d * tan) / 2;
  return out;
}

/**
 * How steeply the snow drops away along a direction, in degrees (positive =
 * downhill ahead). Sampled `span` metres either side, so small bumps barely count.
 * @param {(x: number, z: number) => number} groundAt
 * @param {number} x @param {number} z centre point
 * @param {number} yaw direction, radians
 * @param {number} span metres
 */
export function slopeAlongDeg(groundAt, x, z, yaw, span) {
  const fx = Math.sin(yaw) * span, fz = -Math.cos(yaw) * span;
  const drop = groundAt(x - fx, z - fz) - groundAt(x + fx, z + fz);
  return Math.atan2(drop, 2 * span) / RAD;
}

/**
 * Extra metres of distance at high speed.
 * @param {number} speed m/s
 * @param {{ pullFrom: number, pullPerSpeed: number, pullMax: number }} c
 */
export function speedPull(speed, c) {
  return Math.min(c.pullMax, Math.max(0, speed - c.pullFrom) * c.pullPerSpeed);
}

/**
 * Framing numbers for the live layout.
 * @param {import('../core/layout.js').LayoutName} layout
 * @param {typeof import('../config/tuning.js').tuning['camMove']} c
 * @returns {{ tall: boolean, distanceScale: number }}
 */
export function layoutFraming(layout, c) {
  if (layout === 'inner-sideways') return { tall: false, distanceScale: c.scaleInnerSideways };
  if (layout === 'inner-upright') return { tall: true, distanceScale: c.scaleInnerUpright };
  // Outer screen (sideways is paused, so frame it like upright).
  return { tall: layout === 'outer-upright', distanceScale: c.scaleOuterUpright };
}

/**
 * True when a tap at (x, y) lands on the skier drawn at (sx, sy), all in CSS
 * pixels. `visible` is false when the skier is behind the camera.
 * @param {number} x @param {number} y tap
 * @param {{ x: number, y: number, visible: boolean }} skier
 * @param {number} radius CSS pixels
 */
export function hitsSkier(x, y, skier, radius) {
  return skier.visible && Math.hypot(x - skier.x, y - skier.y) <= radius;
}

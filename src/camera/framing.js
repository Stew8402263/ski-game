// Camera maths with no three.js scene, so it can be unit tested: smooth
// following, where the camera sits for a given angle and distance, the tilt
// that puts the skier at a chosen height on screen, speed pull-back, and the
// per-layout framing numbers.

/**
 * How far to move toward a target this frame for a given follow rate
 * (per second). Frame-rate independent: two half frames equal one full frame.
 * @param {number} rate per second
 * @param {number} dt seconds
 */
export function smoothFactor(rate, dt) {
  return 1 - Math.exp(-rate * dt);
}

/** Wraps an angle into -π..π. @param {number} a radians */
export function wrapAngle(a) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

/**
 * Turns `current` toward `target` the short way round.
 * @param {number} current radians
 * @param {number} target radians
 * @param {number} rate per second
 * @param {number} dt seconds
 */
export function followAngle(current, target, rate, dt) {
  return current + wrapAngle(target - current) * smoothFactor(rate, dt);
}

/**
 * Direction of travel on the map (0 = straight down the hill, -z), or the
 * ski direction when nearly stopped. Riding switch still gives the travel
 * direction, so cameras stay behind your path.
 * @param {number} vx @param {number} vz velocity, m/s
 * @param {number} heading ski direction, radians
 * @param {number} minSpeed below this, use the ski direction
 */
export function travelYaw(vx, vz, heading, minSpeed) {
  return Math.hypot(vx, vz) > minSpeed ? Math.atan2(vx, -vz) : heading;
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
  const p = (pitchDeg * Math.PI) / 180;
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
  const half = (fovDeg * Math.PI) / 360;
  return Math.atan((2 * screenY - 1) * Math.tan(half));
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
  return (Math.atan2(drop, 2 * span) * 180) / Math.PI;
}

/**
 * Extra metres of distance at high speed.
 * @param {number} speed m/s
 * @param {{ speedPullStart: number, speedPullPerMs: number, speedPullMax: number }} c
 */
export function speedPull(speed, c) {
  return Math.min(c.speedPullMax, Math.max(0, speed - c.speedPullStart) * c.speedPullPerMs);
}

/**
 * Framing numbers for the live layout.
 * @param {import('../core/layout.js').LayoutName} layout
 * @param {typeof import('../config/tuning.js').tuning['camera']} c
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

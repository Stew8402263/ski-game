// The look lab's little world as plain maths (unit tested): the slope's
// shape and the skier's scripted carve. The slope drops toward -z, like the
// test slope, so the camera looks down the hill toward -z. The skier passes
// the spot (0, 0) at the reference pose, mid-carve, like the GMA shot.

/** How steep the lab slope is, degrees. */
export const SLOPE_DEG = 22;
const TAN = Math.tan((SLOPE_DEG * Math.PI) / 180);

/**
 * Snow height at (x, z): an even slope with long, gentle rolls.
 * @param {number} x @param {number} z metres
 */
export function groundHeight(x, z) {
  return z * TAN + 0.9 * Math.sin(x * 0.045 + z * 0.021) + 0.5 * Math.sin(z * 0.06 - x * 0.03 + 1.3);
}

/**
 * Upward unit normal of the snow at (x, z).
 * @param {number} x @param {number} z
 * @param {{ x: number, y: number, z: number }} out
 */
export function groundNormal(x, z, out) {
  const e = 0.25;
  const dx = (groundHeight(x + e, z) - groundHeight(x - e, z)) / (2 * e);
  const dz = (groundHeight(x, z + e) - groundHeight(x, z - e)) / (2 * e);
  const l = Math.hypot(dx, 1, dz);
  out.x = -dx / l; out.y = 1 / l; out.z = -dz / l;
  return out;
}

/**
 * @typedef {object} CarveSettings
 * @property {number} speed metres per second down the hill
 * @property {number} turnWidth metres either side of the line
 * @property {number} turnTime seconds for a left plus a right turn
 * @property {number} turnPhaseDeg how far through the S-turn the reference pose is
 */

/**
 * @typedef {object} Carve
 * @property {number} x @property {number} z position, metres (0, 0 at the reference pose)
 * @property {number} vx @property {number} vz velocity across the map, m/s
 * @property {number} speed m/s
 * @property {number} heading ski direction (0 = straight down the hill, -z; positive = toward +x)
 * @property {number} turnRate radians per second (positive = turning toward +x)
 */

/**
 * The skier's scripted S-turns: sideways swings on a sine wave while moving
 * steadily down the hill. Time 0 is the reference pose.
 * @param {number} t seconds from the reference pose
 * @param {CarveSettings} c
 * @param {Carve} out
 */
export function carveAt(t, c, out) {
  const w = (2 * Math.PI) / Math.max(0.1, c.turnTime);
  const p0 = (c.turnPhaseDeg * Math.PI) / 180;
  const p = w * t + p0;
  const a = c.turnWidth;
  out.x = a * (Math.sin(p) - Math.sin(p0));
  out.z = -c.speed * t;
  out.vx = a * w * Math.cos(p);
  out.vz = -c.speed;
  const ax = -a * w * w * Math.sin(p);
  out.speed = Math.hypot(out.vx, out.vz);
  out.heading = Math.atan2(out.vx, -out.vz);
  // d/dt atan2(vx, -vz) with vz steady.
  out.turnRate = (c.speed * ax) / (out.speed * out.speed || 1);
  return out;
}

/**
 * Where a lab loop is: seconds from the reference pose, running from
 * −before to +after and starting again.
 * @param {number} clock seconds since the loop started
 * @param {{ before: number, after: number }} c
 */
export function loopTime(clock, c) {
  const span = Math.max(0.5, c.before + c.after);
  return (((clock % span) + span) % span) - c.before;
}

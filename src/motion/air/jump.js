// Jump maths: finding a lip ahead and how hard a jump pops. Pure, unit tested.
// "Tap both sides at the same time to jump. Jumping right at the lip goes farther."

/** @typedef {Pick<import('../../world/terrain-shape.js').TerrainShape, 'heightAt'>} Heights */
/** @typedef {typeof import('../../config/tuning.js').tuning} Tuning */

/** @typedef {import('../state.js').SkierState} SkierState */

const DEG = 180 / Math.PI;
const STEP = 0.25; // metres between samples
const SPAN = 0.5; // metres either side of a point used to measure pitch

/**
 * Distance to the first lip ahead along a direction, or -1 if none within
 * `maxDist`. A lip is where the snow's upward pitch breaks downward sharply
 * (by at least `breakDeg` from just before the point to just after it).
 * @param {Heights} terrain
 * @param {number} x @param {number} z start point
 * @param {number} dx @param {number} dz flat direction to look (any length)
 * @param {number} maxDist metres
 * @param {number} breakDeg degrees
 */
export function lipAhead(terrain, x, z, dx, dz, maxDist, breakDeg) {
  const l = Math.hypot(dx, dz);
  if (l < 1e-9 || maxDist <= 0) return -1;
  dx /= l; dz /= l;
  const h = (/** @type {number} */ d) => terrain.heightAt(x + dx * d, z + dz * d);
  for (let d = 0; d <= maxDist; d += STEP) {
    const before = Math.atan2(h(d) - h(d - SPAN), SPAN) * DEG;
    const after = Math.atan2(h(d + SPAN) - h(d), SPAN) * DEG;
    if (before - after >= breakDeg) return d;
  }
  return -1;
}

/**
 * How well a jump is timed to the lip: 1 right at the lip, falling to 0 at
 * `window` seconds away. 0 when there's no lip.
 * @param {number} dist metres to the lip (-1 = none)
 * @param {number} speed metres per second
 * @param {number} window seconds
 */
export function lipTiming(dist, speed, window) {
  if (dist < 0) return 0;
  const reach = speed * window;
  if (reach <= 1e-6) return dist <= 0 ? 1 : 0;
  return Math.max(0, 1 - dist / reach);
}

/**
 * Timing for a jump just after flying off a lip: 1 at take-off, 0 at `window` seconds later.
 * @param {number} airTime seconds since leaving the snow
 * @param {number} window seconds
 */
export function lateTiming(airTime, window) {
  if (window <= 0) return 0;
  return Math.max(0, 1 - airTime / window);
}

/**
 * Upward speed a jump adds, metres per second.
 * @param {number} timing 0..1
 * @param {Tuning} t
 */
export function popSpeed(timing, t) {
  return t.knobs.jumpHeight * (t.jump.pop + t.jump.lipPop * Math.max(0, Math.min(1, timing)));
}

/**
 * Adds a jump to the skier's own momentum: square to the way they're going
 * (up out of the ramp), so it never eats into the speed they brought.
 * @param {SkierState} s @param {number} amount m/s
 */
export function pop(s, amount) {
  let x = s.nx, y = s.ny, z = s.nz;
  const v = Math.hypot(s.vx, s.vy, s.vz);
  if (v > 1e-6) {
    const along = (x * s.vx + y * s.vy + z * s.vz) / (v * v);
    x -= along * s.vx; y -= along * s.vy; z -= along * s.vz;
  }
  const l = Math.hypot(x, y, z);
  if (l < 1e-6) { s.vy += amount; return; }
  s.vx += (x / l) * amount; s.vy += (y / l) * amount; s.vz += (z / l) * amount;
}

// How the skis meet the snow. Two slopes are used on purpose:
//  - the slope averaged under the skis, for gravity and grip, so small bumps
//    don't jitter the speed or the turn;
//  - the true surface just ridden over, for the direction of travel, so a
//    ramp throws the skier at its real angle, never a flattened one.
// Pure maths.

/** @typedef {import('../state.js').Terrain} Terrain */
/** @typedef {import('../state.js').SkierState} SkierState */
/** @typedef {{ x: number, y: number, z: number }} Vec */

/** Half the width of snow the skis stand on, metres (for the sideways tilt). */
const HALF_WIDTH = 0.5;
/** How far back the true surface is measured, metres. Behind only, so a lip's drop can't flatten its ramp. */
const JUST_BEHIND = 0.15;
/** Moments ahead checked (close together at first) when deciding whether the skier takes off. */
const LOOKS = 5;
/** Lengths of ground behind compared, up to the ski length. */
const RUN_UPS = 3;

/**
 * The slope's normal under the skis: the best-fitting flat board through ten
 * spots, five from tail to tip and pairs either side.
 * @param {Pick<Terrain, 'heightAt'>} terrain
 * @param {number} x @param {number} z the middle of the skis
 * @param {number} heading way the skis point
 * @param {number} length metres to average over
 * @param {Vec} out
 * @returns {Vec}
 */
export function slopeUnder(terrain, x, z, heading, length, out) {
  const fx = Math.sin(heading), fz = -Math.cos(heading), q = Math.max(0.05, length / 4);
  const h = (/** @type {number} */ a, /** @type {number} */ b) => terrain.heightAt(x + fx * a - fz * b, z + fz * a + fx * b);
  // Rise per metre along the skis (least squares) and across them.
  const up = (2 * (h(2 * q, 0) - h(-2 * q, 0)) + h(q, 0) - h(-q, 0)) / (10 * q);
  const w = HALF_WIDTH, a = q * 1.5;
  const tilt = (h(a, w) - h(a, -w) + h(0, w) - h(0, -w) + h(-a, w) - h(-a, -w)) / (6 * w);
  const nx = -up * fx + tilt * fz, nz = -up * fz - tilt * fx, l = Math.hypot(nx, 1, nz);
  out.x = nx / l; out.y = 1 / l; out.z = nz / l;
  return out;
}

/**
 * Which way the skier is going, laid on the averaged slope without turning it
 * at all (unit vector). Standing still: `still`.
 * @param {SkierState} s @param {Vec} n @param {Vec} still @param {Vec} out
 */
export function travelOn(s, n, still, out) {
  if (Math.hypot(s.vx, s.vz) < 1e-6) { out.x = still.x; out.y = still.y; out.z = still.z; return; }
  const y = -(s.vx * n.x + s.vz * n.z) / n.y, l = Math.hypot(s.vx, y, s.vz);
  out.x = s.vx / l; out.y = y / l; out.z = s.vz / l;
}

/**
 * Sets the velocity to this speed along the true surface just ridden over, going the way (vx, vz) points.
 * @param {SkierState} s standing on the snow @param {Pick<Terrain, 'heightAt'>} terrain
 * @param {number} vx @param {number} vz @param {number} speed
 */
export function layOnSnow(s, terrain, vx, vz, speed) {
  const flat = Math.hypot(vx, vz);
  if (flat < 1e-9 || speed <= 0) { s.vx = 0; s.vy = 0; s.vz = 0; return; }
  const dx = vx / flat, dz = vz / flat;
  const rise = (s.y - terrain.heightAt(s.x - dx * JUST_BEHIND, s.z - dz * JUST_BEHIND)) / JUST_BEHIND;
  const level = speed / Math.hypot(1, rise);
  s.vx = dx * level; s.vy = rise * level; s.vz = dz * level;
}

/**
 * Does the snow really fall away here? The legs soak up small bumps, so the
 * skier only takes off if flying on would leave a gap they can't reach across,
 * and only if the ground behind has been throwing them that way for more than
 * the length of a bump. (They then leave at the true angle, whatever this
 * test measured.)
 * @param {SkierState} s its velocity lies along the surface
 * @param {Terrain} terrain
 * @param {import('../state.js').Tuning} t
 * @param {number} dt
 */
export function takesOff(s, terrain, t, dt) {
  const gap = (/** @type {number} */ rise, /** @type {number} */ time) =>
    s.y + (rise - 0.5 * t.sim.gravity * time) * time - terrain.heightAt(s.x + s.vx * time, s.z + s.vz * time);
  if (gap(s.vy, dt) <= 0) return false;
  const flat = Math.hypot(s.vx, s.vz);
  if (flat < 1e-6) return false;
  let rise = s.vy;
  for (let i = 1; i <= RUN_UPS; i++) {
    const back = (t.glide.skiLength * i) / RUN_UPS;
    rise = Math.min(rise, ((s.y - terrain.heightAt(s.x - (s.vx / flat) * back, s.z - (s.vz / flat) * back)) / back) * flat);
  }
  for (let i = 1; i <= LOOKS; i++) {
    const clear = gap(rise, t.glide.legTime * (i / LOOKS) ** 2);
    if (clear < 0) return false; // you'd only touch down again: the crest is still ahead
    if (clear > t.glide.legReach) return true;
  }
  return false;
}

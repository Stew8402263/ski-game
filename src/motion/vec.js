// Small vector and angle helpers shared by the movement code.

/** @typedef {{ x: number, y: number, z: number }} Vec */

export const DEG = Math.PI / 180;

/** Angle to -π..π. @param {number} a */
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** @param {number} v */
export const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

/** @param {number} v @param {number} lo @param {number} hi */
export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

/**
 * Share of the way to a target covered in one step, for something that takes
 * about `time` seconds to get there.
 * @param {number} time @param {number} dt
 */
export const easeStep = (time, dt) => (time > 0 ? 1 - Math.exp((-3 * dt) / time) : 1);

/** Sets the speed, keeping the direction. @param {{ vx: number, vy: number, vz: number }} s @param {number} speed */
export function setSpeed(s, speed) {
  const now = Math.hypot(s.vx, s.vy, s.vz);
  if (now < 1e-9) return;
  const k = speed / now;
  s.vx *= k; s.vy *= k; s.vz *= k;
}

/**
 * Unit vector along the skis for a heading, laid flat on a slope with this normal.
 * @param {number} heading @param {Vec} n @param {Vec} [out]
 * @returns {Vec}
 */
export function alongSlope(heading, n, out = { x: 0, y: 0, z: 0 }) {
  const hx = Math.sin(heading), hz = -Math.cos(heading);
  const d = hx * n.x + hz * n.z;
  const x = hx - d * n.x, y = -d * n.y, z = hz - d * n.z;
  const l = Math.hypot(x, y, z) || 1;
  out.x = x / l; out.y = y / l; out.z = z / l;
  return out;
}

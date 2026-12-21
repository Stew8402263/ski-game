// Tiny quaternion helpers for the skier's 3D orientation in the air (flips,
// spins, rolls). Plain objects {x, y, z, w}, no Three.js, so physics stays
// pure and testable. A quaternion here turns the skier's own axes into world
// axes: own +x = right, +y = up out of the skis, -z = along the skis (tips).

/** @typedef {{ x: number, y: number, z: number, w: number }} Quat */
/** @typedef {{ x: number, y: number, z: number }} Vec */

/** @returns {Quat} */
export function identity() {
  return { x: 0, y: 0, z: 0, w: 1 };
}

/** a × b (apply b first, then a). @param {Quat} a @param {Quat} b @returns {Quat} */
export function mul(a, b) {
  return {
    x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
    y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
    z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
    w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
  };
}

/** @param {Quat} q @returns {Quat} */
export function normalize(q) {
  const l = Math.hypot(q.x, q.y, q.z, q.w) || 1;
  return { x: q.x / l, y: q.y / l, z: q.z / l, w: q.w / l };
}

/**
 * Rotates vector v by q.
 * @param {Quat} q @param {Vec} v @returns {Vec}
 */
export function rotate(q, v) {
  // t = 2 (q.xyz × v); v' = v + w t + q.xyz × t
  const tx = 2 * (q.y * v.z - q.z * v.y);
  const ty = 2 * (q.z * v.x - q.x * v.z);
  const tz = 2 * (q.x * v.y - q.y * v.x);
  return {
    x: v.x + q.w * tx + (q.y * tz - q.z * ty),
    y: v.y + q.w * ty + (q.z * tx - q.x * tz),
    z: v.z + q.w * tz + (q.x * ty - q.y * tx),
  };
}

/** The skier's up (out of the skis). @param {Quat} q */
export const upOf = (q) => rotate(q, { x: 0, y: 1, z: 0 });
/** Along the skis toward the tips. @param {Quat} q */
export const forwardOf = (q) => rotate(q, { x: 0, y: 0, z: -1 });

/**
 * Orientation whose up is `up` and whose tips point as close to `fwd` as possible.
 * @param {Vec} fwd @param {Vec} up @returns {Quat}
 */
export function fromForwardUp(fwd, up) {
  const ul = Math.hypot(up.x, up.y, up.z) || 1;
  const u = { x: up.x / ul, y: up.y / ul, z: up.z / ul };
  // Flatten fwd onto the plane of up.
  const d = fwd.x * u.x + fwd.y * u.y + fwd.z * u.z;
  let f = { x: fwd.x - d * u.x, y: fwd.y - d * u.y, z: fwd.z - d * u.z };
  let fl = Math.hypot(f.x, f.y, f.z);
  if (fl < 1e-6) {
    // fwd is straight along up: pick any direction flat on the plane.
    const a = Math.abs(u.z) < 0.9 ? { x: 0, y: 0, z: -1 } : { x: 0, y: 1, z: 0 };
    const e = a.x * u.x + a.y * u.y + a.z * u.z;
    f = { x: a.x - e * u.x, y: a.y - e * u.y, z: a.z - e * u.z };
    fl = Math.hypot(f.x, f.y, f.z) || 1;
  }
  f = { x: f.x / fl, y: f.y / fl, z: f.z / fl };
  // Right = fwd × up.
  const r = { x: f.y * u.z - f.z * u.y, y: f.z * u.x - f.x * u.z, z: f.x * u.y - f.y * u.x };
  // Columns: right, up, back (= -fwd).
  return fromBasis(r, u, { x: -f.x, y: -f.y, z: -f.z });
}

/** @param {number} heading @param {Vec} up @returns {Quat} */
export function fromHeadingUp(heading, up) {
  return fromForwardUp({ x: Math.sin(heading), y: 0, z: -Math.cos(heading) }, up);
}

/**
 * Rotation matrix columns (x, y, z axes) to a quaternion.
 * @param {Vec} c0 @param {Vec} c1 @param {Vec} c2 @returns {Quat}
 */
function fromBasis(c0, c1, c2) {
  const m00 = c0.x, m10 = c0.y, m20 = c0.z;
  const m01 = c1.x, m11 = c1.y, m21 = c1.z;
  const m02 = c2.x, m12 = c2.y, m22 = c2.z;
  const tr = m00 + m11 + m22;
  let q;
  if (tr > 0) {
    const s = 0.5 / Math.sqrt(tr + 1);
    q = { w: 0.25 / s, x: (m21 - m12) * s, y: (m02 - m20) * s, z: (m10 - m01) * s };
  } else if (m00 > m11 && m00 > m22) {
    const s = 2 * Math.sqrt(1 + m00 - m11 - m22);
    q = { w: (m21 - m12) / s, x: 0.25 * s, y: (m01 + m10) / s, z: (m02 + m20) / s };
  } else if (m11 > m22) {
    const s = 2 * Math.sqrt(1 + m11 - m00 - m22);
    q = { w: (m02 - m20) / s, x: (m01 + m10) / s, y: 0.25 * s, z: (m12 + m21) / s };
  } else {
    const s = 2 * Math.sqrt(1 + m22 - m00 - m11);
    q = { w: (m10 - m01) / s, x: (m02 + m20) / s, y: (m12 + m21) / s, z: 0.25 * s };
  }
  return normalize(q);
}

/**
 * Turns q by angular velocity w (radians per second, around the skier's own
 * x, y and z axes) for dt seconds.
 * @param {Quat} q @param {Vec} w @param {number} dt @returns {Quat}
 */
export function spinBody(q, w, dt) {
  const a = Math.hypot(w.x, w.y, w.z) * dt;
  if (a < 1e-12) return q;
  const s = Math.sin(a / 2) / (a / dt);
  return normalize(mul(q, { x: w.x * s, y: w.y * s, z: w.z * s, w: Math.cos(a / 2) }));
}

/**
 * Spherical blend from a to b (k = 0..1), the short way round.
 * @param {Quat} a @param {Quat} b @param {number} k @returns {Quat}
 */
export function slerp(a, b, k) {
  let d = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w;
  let bx = b.x, by = b.y, bz = b.z, bw = b.w;
  if (d < 0) { d = -d; bx = -bx; by = -by; bz = -bz; bw = -bw; }
  if (d > 0.9995) {
    return normalize({ x: a.x + (bx - a.x) * k, y: a.y + (by - a.y) * k, z: a.z + (bz - a.z) * k, w: a.w + (bw - a.w) * k });
  }
  const th = Math.acos(d);
  const sa = Math.sin((1 - k) * th) / Math.sin(th);
  const sb = Math.sin(k * th) / Math.sin(th);
  return { x: a.x * sa + bx * sb, y: a.y * sa + by * sb, z: a.z * sa + bz * sb, w: a.w * sa + bw * sb };
}

/** Angle between two orientations, radians. @param {Quat} a @param {Quat} b */
export function angleBetween(a, b) {
  const d = Math.abs(a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w);
  return 2 * Math.acos(Math.min(1, d));
}

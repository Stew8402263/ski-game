// A run's line as pure maths: a smooth curve through its points, with the
// height, width, direction and banking at every few metres. Unit tested.
import { toWorld } from './layout.js';

/** @typedef {import('./layout.js').RunDef} RunDef */

/** Metres between samples along a run. */
export const SAMPLE = 4;

/**
 * @typedef {object} RunPath
 * @property {RunDef} def
 * @property {number} count samples
 * @property {number} length metres
 * @property {Float64Array} x
 * @property {Float64Array} z
 * @property {Float64Array} h height of the middle of the run
 * @property {Float64Array} w half width
 * @property {Float64Array} dx unit direction downhill along the run
 * @property {Float64Array} dz
 * @property {Float64Array} bank rise per metre to the right going down (+ = right side higher)
 * @property {number[]} knots metres along the run of each of its points
 */

/** @param {number} t 0..1 */
export const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/**
 * A curve through (xs, ys) that never overshoots, so a run whose points go
 * down always goes down.
 * @param {number[]} xs increasing @param {number[]} ys
 * @returns {(x: number) => number}
 */
export function monotoneCurve(xs, ys) {
  const n = xs.length;
  const d = [], m = new Array(n).fill(0);
  for (let i = 0; i + 1 < n; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  for (let i = 1; i + 1 < n; i++) {
    if (d[i - 1] * d[i] <= 0) continue;
    const a = xs[i] - xs[i - 1], b = xs[i + 1] - xs[i];
    m[i] = (3 * (a + b)) / ((2 * b + a) / d[i - 1] + (b + 2 * a) / d[i]);
  }
  m[0] = d[0]; m[n - 1] = d[n - 2];
  return (x) => {
    let i = 0;
    while (i + 2 < n && x > xs[i + 1]) i++;
    const L = xs[i + 1] - xs[i], t = Math.max(0, Math.min(1, (x - xs[i]) / L));
    const t2 = t * t, t3 = t2 * t;
    return ys[i] * (2 * t3 - 3 * t2 + 1) + m[i] * L * (t3 - 2 * t2 + t) + ys[i + 1] * (3 * t2 - 2 * t3) + m[i + 1] * L * (t3 - t2);
  };
}

/** Catmull-Rom between b and c. @param {number} a @param {number} b @param {number} c @param {number} d @param {number} t */
const spline = (a, b, c, d, t) =>
  0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

/**
 * @param {RunDef} def
 * @param {{ bankPerCurve: number, bankMax: number }} o banking: rise per metre for a bend of 1 m radius, and the most
 * @returns {RunPath}
 */
export function buildRunPath(def, o) {
  const P = def.points.map((p) => ({ ...toWorld(p), h: p[2], w: p[3] }));
  // Fine points along the curve, with the distance to each.
  const fx = [], fz = [], fs = [0], knots = [0];
  const N = 40;
  for (let i = 0; i + 1 < P.length; i++) {
    const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)];
    for (let k = i === 0 ? 0 : 1; k <= N; k++) {
      fx.push(spline(a.x, b.x, c.x, d.x, k / N));
      fz.push(spline(a.z, b.z, c.z, d.z, k / N));
      const n = fx.length - 1;
      if (n > 0) fs.push(fs[n - 1] + Math.hypot(fx[n] - fx[n - 1], fz[n] - fz[n - 1]));
    }
    knots.push(fs[fs.length - 1]);
  }
  const length = fs[fs.length - 1];
  const count = Math.max(2, Math.round(length / SAMPLE) + 1);
  const step = length / (count - 1);
  const make = () => new Float64Array(count);
  const r = { def, count, length, knots, x: make(), z: make(), h: make(), w: make(), dx: make(), dz: make(), bank: make() };

  const cliffs = def.cliffs || [], rollers = def.rollers || [];
  // The points' heights are the finished ones, so take the cliffs out before smoothing and put them back sheer.
  const before = (/** @type {number} */ s) => cliffs.reduce((a, c) => a + (s > c.along ? c.drop : 0), 0);
  const height = monotoneCurve(knots, P.map((p, i) => p.h + before(knots[i])));
  const width = monotoneCurve(knots, P.map((p) => p.w));
  let f = 0;
  for (let i = 0; i < count; i++) {
    const s = i * step;
    while (f + 2 < fs.length && fs[f + 1] < s) f++;
    const t = Math.max(0, Math.min(1, (s - fs[f]) / Math.max(1e-9, fs[f + 1] - fs[f])));
    r.x[i] = fx[f] + (fx[f + 1] - fx[f]) * t;
    r.z[i] = fz[f] + (fz[f + 1] - fz[f]) * t;
    r.w[i] = width(s);
    r.h[i] = runHeight(s);
  }
  /** @param {number} s */
  function runHeight(s) {
    let h = height(s);
    for (const c of cliffs) h -= c.drop * smooth((s - c.along) / c.run);
    for (const b of rollers) h += b.height * Math.exp(-(((s - b.along) / b.width) ** 2));
    return h;
  }
  for (let i = 0; i < count; i++) {
    const a = Math.max(0, i - 1), b = Math.min(count - 1, i + 1);
    const ux = r.x[b] - r.x[a], uz = r.z[b] - r.z[a], l = Math.hypot(ux, uz) || 1;
    r.dx[i] = ux / l; r.dz[i] = uz / l;
  }
  // Banked turns: the outside of each bend is higher. Smoothed over about 50 m and flat at both ends.
  const curve = make();
  for (let i = 1; i + 1 < count; i++) {
    // + = bending right going down (towards +x when heading -z).
    curve[i] = (r.dz[i] * r.dx[i - 1] - r.dx[i] * r.dz[i - 1]) / step;
  }
  const R = Math.round(25 / step);
  for (let i = 0; i < count; i++) {
    let sum = 0;
    for (let k = -R; k <= R; k++) sum += curve[Math.max(0, Math.min(count - 1, i + k))];
    const ends = smooth((i * step) / 60) * smooth((length - i * step) / 60);
    // Bending right puts the outside on the left, so the right side goes down.
    r.bank[i] = Math.max(-o.bankMax, Math.min(o.bankMax, (-sum / (2 * R + 1)) * o.bankPerCurve)) * ends;
  }
  return r;
}

/**
 * The spot `along` metres down a run and `offset` metres to the right of its middle.
 * @param {RunPath} p @param {number} along @param {number} [offset]
 * @returns {{ x: number, z: number, dx: number, dz: number, h: number, w: number }}
 */
export function pointAlong(p, along, offset = 0) {
  const f = Math.max(0, Math.min(p.count - 1.001, (along / p.length) * (p.count - 1)));
  const i = Math.floor(f), t = f - i;
  const mix = (/** @type {Float64Array} */ a) => a[i] + (a[i + 1] - a[i]) * t;
  const dx = mix(p.dx), dz = mix(p.dz), l = Math.hypot(dx, dz) || 1;
  // Right of the direction of travel: heading -z, right is +x.
  return { x: mix(p.x) + (-dz / l) * offset, z: mix(p.z) + (dx / l) * offset, dx: dx / l, dz: dz / l, h: mix(p.h), w: mix(p.w) };
}

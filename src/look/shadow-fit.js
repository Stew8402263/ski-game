// Fits the sun's shadow box tightly around the ground the camera can see,
// so the shadow map's pixels are spent where you look and shadows come out
// sharp. The box only needs to cover the ground: anything that shades it
// lies along the same sun ray, so it's in the box too. The box grows in
// whole steps and slides in whole shadow pixels, so edges don't shimmer.
import * as THREE from 'three';

/** @typedef {{ x: number, y: number, z: number }} Vec */

/**
 * The sun's view axes: `r` (right) and `u` (up) across the shadow map, and
 * `f` along the sunlight. Matches how three.js aims the shadow camera.
 * @param {Vec} dir unit vector towards the sun (not straight up)
 */
export function lightBasis(dir) {
  const f = { x: -dir.x, y: -dir.y, z: -dir.z };
  // r = f × up, normalised; u = r × f
  let rx = -f.z, rz = f.x;
  const len = Math.hypot(rx, rz) || 1;
  rx /= len; rz /= len;
  const r = { x: rx, y: 0, z: rz };
  const u = { x: r.y * f.z - r.z * f.y, y: r.z * f.x - r.x * f.z, z: r.x * f.y - r.y * f.x };
  return { r, u, f };
}

const dot = (/** @type {Vec} */ a, /** @type {Vec} */ b) => a.x * b.x + a.y * b.y + a.z * b.z;

/**
 * The shadow box around some ground points, in the sun's view.
 * @param {Vec[]} points ground the camera sees (corners and the skier)
 * @param {Vec} dir towards the sun
 * @param {{ margin: number, step: number, mapSize: number }} o margin in metres around the points,
 *   sizes rounded up to whole `step`s of metres, and the shadow map's size in pixels
 * @returns {{ cx: number, cy: number, hw: number, hh: number, basis: ReturnType<typeof lightBasis> }}
 *   centre across and up, and half the width and height, in metres
 */
export function fitShadowBox(points, dir, o) {
  const basis = lightBasis(dir);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const p of points) {
    const x = dot(p, basis.r), y = dot(p, basis.u);
    x0 = Math.min(x0, x); x1 = Math.max(x1, x);
    y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  const step = Math.max(0.5, o.step);
  const hw = Math.ceil(((x1 - x0) / 2 + o.margin) / step) * step;
  const hh = Math.ceil(((y1 - y0) / 2 + o.margin) / step) * step;
  // Slide in whole shadow pixels.
  const tx = (2 * hw) / o.mapSize, ty = (2 * hh) / o.mapSize;
  const cx = Math.round((x0 + x1) / 2 / tx) * tx;
  const cy = Math.round((y0 + y1) / 2 / ty) * ty;
  return { cx, cy, hw, hh, basis };
}

const ndc = new THREE.Vector3();
const dirV = new THREE.Vector3();

/**
 * Where the camera's four corner rays meet the ground (or `maxDist` along
 * the ray, for rays that miss), plus the point under the screen's middle.
 * @param {THREE.Camera} camera
 * @param {(x: number, z: number) => number} heightAt
 * @param {number} maxDist metres
 * @param {Vec[]} out five points, filled in
 */
export function groundCorners(camera, heightAt, maxDist, out) {
  const o = camera.position;
  const spots = [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]];
  spots.forEach(([sx, sy], i) => {
    ndc.set(sx, sy, 0.5).unproject(camera);
    dirV.copy(ndc).sub(o).normalize();
    const above = (/** @type {number} */ t) => o.y + dirV.y * t > heightAt(o.x + dirV.x * t, o.z + dirV.z * t);
    let lo = 0, hi = 4;
    while (hi < maxDist && above(hi)) hi *= 1.6;
    hi = Math.min(hi, maxDist);
    if (above(hi)) lo = hi; // misses the ground: use the far point
    else for (let k = 0; k < 10; k++) { const mid = (lo + hi) / 2; if (above(mid)) lo = mid; else hi = mid; }
    const t = above(hi) ? hi : (lo + hi) / 2;
    const x = o.x + dirV.x * t, z = o.z + dirV.z * t;
    out[i].x = x; out[i].z = z; out[i].y = Math.min(o.y + dirV.y * t, heightAt(x, z));
  });
  return out;
}

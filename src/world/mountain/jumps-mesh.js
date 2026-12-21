// Draws the jumps. The ground is drawn from points 4 m apart, too coarse for
// a sharp lip, so each jump also gets its own finer mesh on top. All of them
// together are one draw call.
import * as THREE from 'three';
import { jumpHeight } from './jumps.js';

/**
 * @param {import('./jumps.js').Jump[]} jumps
 * @param {(x: number, z: number) => number} heightAt ground plus jumps
 * @param {(x: number, z: number, out: THREE.Color) => import('./terrain-mesh.js').Surface} snowAt the ground there, which the ramp fades out of
 * @param {THREE.Color} color of the lip
 * @param {THREE.Material} material the snow's
 */
export function jumpMesh(jumps, heightAt, snowAt, color, material) {
  /** @type {number[]} */
  const pos = [], idx = [], col = [], groom = [];
  const c = new THREE.Color();
  for (const j of jumps) {
    const { k } = j;
    const xs = [], ss = [];
    for (let x = -k.halfWidth - 1.5; x <= k.halfWidth + 1.5 + 1e-6; x += 0.75) xs.push(x);
    for (let s = -k.length - 1; s <= k.back + 1 + 1e-6; s += 0.5) ss.push(s);
    if (!ss.includes(0)) { ss.push(0); ss.sort((a, b) => a - b); }
    const base = pos.length / 3, W = xs.length;
    for (const s of ss) {
      for (const a of xs) {
        const x = j.x + j.dx * s - j.dz * a, z = j.z + j.dz * s + j.dx * a;
        const rise = jumpHeight(j, x, z) / k.height;
        // The rim sinks gently under the drawn ground, so no edge shows.
        pos.push(x, heightAt(x, z) - 0.12 + 0.16 * Math.min(1, rise * 12), z);
        const on = snowAt(x, z, c);
        groom.push(rise > 0 ? 0 : on.groom, on.dirX, on.dirZ);
        c.lerp(color, Math.min(1, rise * 1.5));
        col.push(c.r, c.g, c.b);
      }
    }
    for (let r = 0; r + 1 < ss.length; r++) {
      for (let i = 0; i + 1 < W; i++) {
        const a = base + r * W + i, b = a + 1, d = a + W, e = d + 1;
        idx.push(a, b, d, b, e, d);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('groom', new THREE.Float32BufferAttribute(groom, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = true;
  return mesh;
}

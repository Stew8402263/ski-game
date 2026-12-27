// Little lumps of snow that fly out with the puffs, land, lie there for a
// while and sink away. Small and rounded, lit like the snow, one draw call
// (plus its shadow).
import * as THREE from 'three';
import { castsShadow } from '../../world/look/parts.js';
import { dice, flown } from './math.js';

const MOST = 40;
/** They're heavy: the air slows them only this much (per second). */
const DRAG = 0.7;

/** A squashed, dented little ball. */
function lump() {
  const geo = new THREE.IcosahedronGeometry(0.5, 1), at = geo.getAttribute('position'), v = new THREE.Vector3();
  for (let i = 0; i < at.count; i++) {
    v.fromBufferAttribute(at, i);
    const k = 0.86 + 0.2 * Math.sin(v.x * 9 + 1) * Math.sin(v.y * 8 + 2) + 0.12 * Math.sin(v.z * 11);
    at.setXYZ(i, v.x * k * 1.15, v.y * k * 0.8, v.z * k);
  }
  // Rounded shading: every point faces away from the middle.
  const n = at.clone();
  for (let i = 0; i < n.count; i++) { v.fromBufferAttribute(at, i).normalize(); n.setXYZ(i, v.x, v.y, v.z); }
  geo.setAttribute('normal', n);
  return geo;
}

/** @param {THREE.Scene} scene @param {(x: number, z: number) => number} heightAt */
export function createChunks(scene, heightAt) {
  const mat = new THREE.MeshLambertMaterial();
  const mesh = new THREE.InstancedMesh(lump(), mat, MOST);
  mesh.frustumCulled = false;
  mesh.count = 0;
  castsShadow(mesh);
  scene.add(mesh);
  const all = Array.from({ length: MOST }, () => ({
    p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), size: 1, t: 0, stay: 0, landed: -1e9, live: false,
  }));
  const m = new THREE.Matrix4(), at = new THREE.Vector3(), scale = new THREE.Vector3(), e = new THREE.Euler();
  let next = 0;
  return {
    mesh,
    /**
     * @param {number} x @param {number} y @param {number} z @param {number} vx @param {number} vy @param {number} vz
     * @param {number} size metres @param {number} stay seconds @param {number} age already flying for this long @param {number} seed
     */
    add(x, y, z, vx, vy, vz, size, stay, age, seed) {
      const c = all[next], rand = dice(seed);
      next = (next + 1) % MOST;
      c.p.set(x, y, z); c.v.set(vx, vy, vz);
      c.q.setFromEuler(e.set(rand() * 6, rand() * 6, rand() * 6));
      c.size = size; c.stay = stay; c.t = age; c.landed = -1e9; c.live = true;
    },
    /** @param {number} dt seconds @param {number} gravity @param {THREE.ColorRepresentation} color the puffs' @param {number} bright × */
    update(dt, gravity, color, bright) {
      mat.color.set(color).multiplyScalar(bright);
      let n = 0;
      for (const c of all) {
        if (!c.live) continue;
        c.t += dt;
        if (c.t > c.stay) { c.live = false; continue; }
        if (c.landed < -1e8) {
          at.set(c.p.x + flown(c.v.x, 0, DRAG, c.t), c.p.y + flown(c.v.y, gravity, DRAG, c.t), c.p.z + flown(c.v.z, 0, DRAG, c.t));
          const snow = heightAt(at.x, at.z) + c.size * 0.18;
          if (at.y <= snow && c.t > 0.05) { at.y = snow; c.p.copy(at); c.landed = snow; }
        } else at.copy(c.p);
        // Sinks into the snow over its last part.
        mesh.setMatrixAt(n++, m.compose(at, c.q, scale.setScalar(c.size * Math.min(1, (c.stay - c.t) * 2.5))));
      }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
    },
    clear() { for (const c of all) c.live = false; mesh.count = 0; },
  };
}

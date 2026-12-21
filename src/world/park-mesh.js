// Draws the park's rails and boxes: a straight bar for each (metal rails,
// blue-sided boxes with a light top) on posts down to the snow. The posts
// are one instanced draw call.
import * as THREE from 'three';
import { railDir } from './park.js';

/**
 * @param {THREE.Group} group where to add the meshes
 * @param {import('./park.js').RailFeature[]} rails
 * @param {(x: number, z: number) => number} heightAt
 */
export function buildParkMeshes(group, rails, heightAt) {
  const railMat = new THREE.MeshLambertMaterial({ color: 0xc8ccd4 });
  const boxMat = new THREE.MeshLambertMaterial({ color: 0x2f6fd6 });
  const postMat = new THREE.MeshLambertMaterial({ color: 0x55606e });
  const up = new THREE.Vector3(0, 1, 0);
  const fwd = new THREE.Vector3();
  /** @type {{ x: number, z: number, top: number }[]} */
  const posts = [];
  for (const r of rails) {
    const len = Math.hypot(r.s1 - r.s0, r.y1 - r.y0);
    const thick = r.kind === 'box' ? 0.25 : 0.08;
    const geo = new THREE.BoxGeometry(r.halfWidth * 2, thick, len);
    const mesh = new THREE.Mesh(geo, r.kind === 'box' ? boxMat : railMat);
    const d = railDir(r);
    fwd.set(d.x, d.y, d.z);
    mesh.position.set(r.x, (r.y0 + r.y1) / 2 - thick / 2, -(r.s0 + r.s1) / 2);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), fwd);
    group.add(mesh);
    if (r.kind === 'box') {
      // A light top strip so the box reads from above.
      const top = new THREE.Mesh(new THREE.BoxGeometry(r.halfWidth * 1.7, 0.02, len * 0.98), railMat);
      top.position.copy(mesh.position).addScaledVector(up, thick / 2 + 0.005);
      top.quaternion.copy(mesh.quaternion);
      group.add(top);
    }
    const n = Math.max(2, Math.ceil((r.s1 - r.s0) / 4) + 1);
    for (let i = 0; i < n; i++) {
      const s = r.s0 + ((r.s1 - r.s0) * i) / (n - 1);
      const top = r.y0 + (r.y1 - r.y0) * ((s - r.s0) / (r.s1 - r.s0)) - thick;
      posts.push({ x: r.x, z: -s, top });
    }
  }
  if (!posts.length) return;
  const postGeo = new THREE.CylinderGeometry(0.05, 0.05, 1, 6);
  const inst = new THREE.InstancedMesh(postGeo, postMat, posts.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const sc = new THREE.Vector3();
  posts.forEach((pp, i) => {
    const ground = heightAt(pp.x, pp.z) - 0.3;
    const h = Math.max(0.05, pp.top - ground);
    p.set(pp.x, ground + h / 2, pp.z);
    sc.set(1, h, 1);
    m.compose(p, q, sc);
    inst.setMatrixAt(i, m);
  });
  group.add(inst);
}

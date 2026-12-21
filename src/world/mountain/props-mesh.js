// Draws the props: snow-capped boulders near the camera and the wooden
// buildings (the lodge, ski school and old cabin), each kind one instanced draw call, all
// casting shadows. Models are simple coloured boxes and stones made here.
import * as THREE from 'three';
import { palette } from '../look/palette.js';
import { box, castsShadow, mergeParts, partsMaterial } from '../look/parts.js';

/** @typedef {import('./props.js').SpotSet} SpotSet */

/** A lumpy, flat-bottomed boulder with a cap of snow, about 2 m across at size 1. */
export function rockGeometry() {
  const stone = new THREE.IcosahedronGeometry(1, 0);
  const a = stone.getAttribute('position');
  for (let i = 0; i < a.count; i++) {
    // Same corner, same push, so the faces stay joined.
    const k = Math.abs(Math.sin(a.getX(i) * 12.9 + a.getY(i) * 78.2 + a.getZ(i) * 37.7)) * 0.35;
    a.setXYZ(i, a.getX(i) * (0.85 + k), Math.max(-0.3, a.getY(i)) * (0.75 + k), a.getZ(i) * (0.85 + k));
  }
  stone.computeVertexNormals();
  return mergeParts([
    { geo: stone, color: palette.rock },
    { geo: new THREE.IcosahedronGeometry(1, 0), at: [0.05, 0.42, 0], scale: [0.78, 0.32, 0.74], color: palette.roofSnow },
  ]);
}

/** A two-storey wooden lodge with a steep snowy roof, front (door) facing +z. */
function lodgeGeometry() {
  const R = Math.PI / 4;
  /** @type {import('../look/parts.js').Part[]} */
  const parts = [
    { geo: box(12.4, 5, 9.4), at: [0, -2, 0], color: palette.concrete },
    { geo: box(12, 6, 9), at: [0, 3, 0], color: palette.wood },
    { geo: box(12.15, 0.3, 9.15), at: [0, 3.1, 0], color: palette.woodDark },
    // Gable ends: a turned box whose top half fills the roof's triangle.
    { geo: box(11.9, 6.36, 6.36), at: [0, 6, 0], rot: [R, 0, 0], color: palette.wood },
    // Roof: dark eaves under a thick layer of snow.
    { geo: box(13.6, 0.35, 7.7), at: [0, 8.4, 2.65], rot: [R, 0, 0], color: palette.woodDark },
    { geo: box(13.6, 0.35, 7.7), at: [0, 8.4, -2.65], rot: [-R, 0, 0], color: palette.woodDark },
    { geo: box(13.4, 0.55, 7.5), at: [0, 8.85, 2.5], rot: [R, 0, 0], color: palette.roofSnow },
    { geo: box(13.4, 0.55, 7.5), at: [0, 8.85, -2.5], rot: [-R, 0, 0], color: palette.roofSnow },
    { geo: box(0.9, 3, 0.9), at: [3.2, 10.8, -1.6], color: palette.rockLight },
    { geo: box(1.7, 2.5, 0.15), at: [0, 1.25, 4.55], color: palette.woodDark },
  ];
  for (const z of [4.55, -4.55]) {
    for (const x of [-4.2, -1.6, 1.6, 4.2]) {
      if (z > 0 && Math.abs(x) < 1) continue;
      parts.push({ geo: box(1.3, 1.5, 0.12), at: [x, 3.6, z], color: palette.window });
    }
  }
  for (const x of [6.05, -6.05]) for (const z of [-2.2, 2.2]) parts.push({ geo: box(0.12, 1.5, 1.3), at: [x, 3.6, z], color: palette.window });
  return mergeParts(parts);
}

/**
 * @param {THREE.Group} group
 * @param {SpotSet} rocks
 * @param {SpotSet} lodges
 * @param {{ radius: number, maxCount: number }} o
 */
export function createPropsMesh(group, rocks, lodges, o) {
  const mat = partsMaterial();
  const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  const yAxis = new THREE.Vector3(0, 1, 0);

  const rockMesh = new THREE.InstancedMesh(rockGeometry(), mat, o.maxCount);
  rockMesh.count = 0;
  rockMesh.frustumCulled = false;
  rockMesh.receiveShadow = true;
  castsShadow(rockMesh);
  group.add(rockMesh);

  const lodgeMesh = new THREE.InstancedMesh(lodgeGeometry(), mat, Math.max(1, lodges.count));
  for (let t = 0; t < lodges.count; t++) {
    const d = lodges.data;
    p.set(d[t * 5], d[t * 5 + 2], d[t * 5 + 1]);
    q.setFromAxisAngle(yAxis, d[t * 5 + 4]);
    s.setScalar(d[t * 5 + 3]);
    lodgeMesh.setMatrixAt(t, m.compose(p, q, s));
  }
  lodgeMesh.count = lodges.count;
  lodgeMesh.receiveShadow = true;
  lodgeMesh.computeBoundingSphere();
  castsShadow(lodgeMesh);
  group.add(lodgeMesh);

  /** @type {number[]} */
  const list = [];
  let lastX = Infinity, lastZ = Infinity;
  return {
    /** Shows the boulders near (x, z). @param {number} x @param {number} z */
    update(x, z) {
      if (Math.hypot(x - lastX, z - lastZ) < 40) return;
      lastX = x; lastZ = z;
      rocks.near(x, z, o.radius, list);
      const d = rocks.data;
      let n = 0;
      for (const t of list) {
        if ((d[t * 5] - x) ** 2 + (d[t * 5 + 1] - z) ** 2 > o.radius * o.radius) continue;
        const size = d[t * 5 + 3];
        p.set(d[t * 5], d[t * 5 + 2] - 0.25 * size, d[t * 5 + 1]);
        q.setFromAxisAngle(yAxis, d[t * 5 + 4]);
        s.set(size, size * 0.8, size * 1.1);
        rockMesh.setMatrixAt(n, m.compose(p, q, s));
        if (++n >= o.maxCount) break;
      }
      rockMesh.count = n;
      rockMesh.instanceMatrix.needsUpdate = true;
    },
    reset() { lastX = Infinity; },
    get rockCount() { return rockMesh.count; },
    get lodgeCount() { return lodges.count; },
  };
}

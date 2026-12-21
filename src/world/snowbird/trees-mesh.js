// Draws the trees near the camera as one instanced mesh of low-poly pines
// (two stacked cones). Only trees within `radius` metres are drawn; farther
// forest shows as a green tint in the snow colours instead. The list is
// refreshed when the camera has moved far enough.
import * as THREE from 'three';

/** @typedef {import('./masks.js').TreeSet} TreeSet */

/** A two-tier pine, centred on its base, 1 unit ≈ 6 m tall at size 1. */
function pineGeometry() {
  const parts = [
    { geo: new THREE.ConeGeometry(1.9, 3.6, 6, 1), y: 2.2, color: new THREE.Color(0x3d5a3a) },
    { geo: new THREE.ConeGeometry(1.3, 3.0, 6, 1), y: 4.3, color: new THREE.Color(0x56713f) },
    { geo: new THREE.CylinderGeometry(0.18, 0.22, 1, 5), y: 0.5, color: new THREE.Color(0x5a4030) },
  ];
  const pos = [], nor = [], col = [];
  for (const p of parts) {
    const g = p.geo.toNonIndexed();
    g.translate(0, p.y, 0);
    const a = g.getAttribute('position'), n = g.getAttribute('normal');
    for (let i = 0; i < a.count; i++) {
      pos.push(a.getX(i), a.getY(i), a.getZ(i));
      nor.push(n.getX(i), n.getY(i), n.getZ(i));
      col.push(p.color.r, p.color.g, p.color.b);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return geo;
}

/**
 * @param {THREE.Group} group
 * @param {TreeSet} trees
 * @param {{ radius: number, maxCount: number, refreshDistance: number }} o
 */
export function createTreesMesh(group, trees, o) {
  const mesh = new THREE.InstancedMesh(pineGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true }), o.maxCount);
  mesh.count = 0;
  mesh.frustumCulled = false; // instances spread far from the mesh's own origin
  group.add(mesh);
  const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  const yAxis = new THREE.Vector3(0, 1, 0);
  /** @type {number[]} */
  const list = [];
  let lastX = Infinity, lastZ = Infinity;
  return {
    mesh,
    /** @param {number} x @param {number} z */
    update(x, z) {
      if (Math.hypot(x - lastX, z - lastZ) < o.refreshDistance) return;
      lastX = x; lastZ = z;
      trees.near(x, z, o.radius, list);
      let n = 0;
      const r2 = o.radius * o.radius;
      for (const t of list) {
        const tx = trees.data[t * 4], tz = trees.data[t * 4 + 1];
        if ((tx - x) ** 2 + (tz - z) ** 2 > r2) continue;
        const size = trees.data[t * 4 + 3];
        p.set(tx, trees.data[t * 4 + 2] - 0.3, tz);
        q.setFromAxisAngle(yAxis, (t * 2.399) % (Math.PI * 2));
        s.set(size, size * (0.9 + ((t * 7) % 5) * 0.05), size);
        m.compose(p, q, s);
        mesh.setMatrixAt(n++, m);
        if (n >= o.maxCount) break;
      }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
    },
    /** Forget the last position so the next update redraws. */
    reset() { lastX = Infinity; },
  };
}

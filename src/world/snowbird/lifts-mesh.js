// Draws the lifts GMA-style: simple stations with snowy roofs at both ends,
// towers, the cable, and gondola cabins gliding round the loop. Stations,
// roofs, towers and cabins are each one instanced draw call; all cables are
// one line mesh.
import * as THREE from 'three';
import { cablePoint } from './lift-line.js';

/** @typedef {import('./lift-line.js').LiftLine} LiftLine */

/**
 * @param {THREE.Group} group
 * @param {LiftLine[]} lifts
 * @param {{ cabinSpacing: number, cabinSpeed: number }} o
 */
export function createLiftsMesh(group, lifts, o) {
  const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  const yAxis = new THREE.Vector3(0, 1, 0);
  const n = lifts.length * 2;
  const station = new THREE.InstancedMesh(new THREE.BoxGeometry(12, 7, 16), new THREE.MeshLambertMaterial({ color: 0x8a5a3c }), n);
  const roof = new THREE.InstancedMesh(new THREE.ConeGeometry(11, 4, 4, 1).rotateY(Math.PI / 4), new THREE.MeshLambertMaterial({ color: 0xf2f4fa }), n);
  lifts.forEach((l, i) => {
    const yaw = Math.atan2(l.top.x - l.bottom.x, l.top.z - l.bottom.z);
    q.setFromAxisAngle(yAxis, yaw);
    [l.bottom, l.top].forEach((st, k) => {
      p.set(st.x, st.y + 3, st.z); s.set(1, 1, 1);
      m.compose(p, q, s); station.setMatrixAt(i * 2 + k, m);
      p.set(st.x, st.y + 8.5, st.z); s.set(1, 1, 1.4);
      m.compose(p, q, s); roof.setMatrixAt(i * 2 + k, m);
    });
  });
  group.add(station, roof);

  const towerCount = lifts.reduce((a, l) => a + l.towers.length, 0);
  if (towerCount) {
    const towers = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.35, 0.5, 1, 6).translate(0, 0.5, 0), new THREE.MeshLambertMaterial({ color: 0x6b7280 }), towerCount);
    let t = 0;
    for (const l of lifts) {
      l.towers.forEach((tw, k) => {
        p.set(tw.x, tw.y - 0.5, tw.z); s.set(1, l.heights[k] + 1, 1); q.identity();
        m.compose(p, q, s); towers.setMatrixAt(t++, m);
      });
    }
    group.add(towers);
  }

  // Cables: up on one side, down on the other, 2.5 m apart.
  const pts = [];
  for (const l of lifts) {
    const dx = l.top.x - l.bottom.x, dz = l.top.z - l.bottom.z;
    const L = Math.hypot(dx, dz) || 1;
    const ox = (-dz / L) * 2.5, oz = (dx / L) * 2.5;
    for (const side of [-1, 1]) {
      for (let i = 0; i + 1 < l.cable.length; i++) {
        const a = l.cable[i], b = l.cable[i + 1];
        pts.push(a.x + ox * side, a.y, a.z + oz * side, b.x + ox * side, b.y, b.z + oz * side);
      }
    }
  }
  const cableGeo = new THREE.BufferGeometry();
  cableGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  group.add(new THREE.LineSegments(cableGeo, new THREE.LineBasicMaterial({ color: 0x2b2f38 })));

  // Cabins: evenly spaced round each loop.
  /** @type {{ lift: LiftLine, d: number, side: number }[]} */
  const cabins = [];
  for (const l of lifts) {
    const count = Math.max(2, Math.floor((l.length * 2) / o.cabinSpacing));
    for (let c = 0; c < count; c++) cabins.push({ lift: l, d: (c / count) * l.length * 2, side: 0 });
  }
  const cabinGeo = new THREE.BoxGeometry(2, 2.2, 2.4);
  cabinGeo.translate(0, -2.2, 0);
  const cabinMesh = new THREE.InstancedMesh(cabinGeo, new THREE.MeshLambertMaterial({ color: 0xd94f3d }), Math.max(1, cabins.length));
  cabinMesh.count = cabins.length;
  cabinMesh.frustumCulled = false;
  group.add(cabinMesh);
  const at = { x: 0, y: 0, z: 0 };

  // Your own cabin while riding: red floor and roof with glass sides, so you
  // can see the skier sitting inside.
  const riderCabin = new THREE.Group();
  const red = new THREE.MeshLambertMaterial({ color: 0xd94f3d });
  const floor = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.25, 2.6), red);
  floor.position.y = -3.35;
  const top = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.35, 2.7), red);
  top.position.y = -0.95;
  const glass = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.2, 2.5), new THREE.MeshLambertMaterial({ color: 0xbfe3ff, transparent: true, opacity: 0.25, depthWrite: false }));
  glass.position.y = -2.15;
  riderCabin.add(floor, top, glass);
  riderCabin.visible = false;
  group.add(riderCabin);

  return {
    /**
     * Shows your cabin hanging from the cable at a point (or hides it).
     * @param {{ x: number, y: number, z: number } | null} at cable point @param {number} [yaw]
     */
    setRider(at, yaw = 0) {
      riderCabin.visible = !!at;
      if (at) { riderCabin.position.set(at.x, at.y, at.z); riderCabin.rotation.y = yaw; }
    },
    /** Moves the cabins along. @param {number} dt */
    update(dt) {
      cabins.forEach((c, i) => {
        const l = c.lift;
        c.d = (c.d + o.cabinSpeed * dt) % (l.length * 2);
        const up = c.d < l.length;
        cablePoint(l, up ? c.d : l.length * 2 - c.d, at);
        const dx = l.top.x - l.bottom.x, dz = l.top.z - l.bottom.z;
        const L = Math.hypot(dx, dz) || 1;
        const side = up ? -1 : 1;
        p.set(at.x + (-dz / L) * 2.5 * side, at.y, at.z + (dx / L) * 2.5 * side);
        q.setFromAxisAngle(yAxis, Math.atan2(dx, dz));
        s.set(1, 1, 1);
        m.compose(p, q, s);
        cabinMesh.setMatrixAt(i, m);
      });
      cabinMesh.instanceMatrix.needsUpdate = true;
    },
  };
}

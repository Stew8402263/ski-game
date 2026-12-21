// Draws the lifts: stations on concrete legs with a wooden deck and a navy
// roof with a yellow trim under thick snow, steel towers with a crossarm,
// the cables, mint-green gondola cabins gliding round each loop, and two big
// red cabins shuttling on the Aerial Tram. Each kind of part is one
// instanced draw call; all cables are one line mesh. Only cable lifts are
// drawn here; carpets and the tunnel are in carpets-mesh.js.
import * as THREE from 'three';
import { cablePoint } from './lift-line.js';
import { palette } from '../look/palette.js';
import { box, castsShadow, mergeParts, partsMaterial } from '../look/parts.js';

/** @typedef {import('./lift-line.js').LiftLine} LiftLine */

/** A station, cable running along z, cable height about 6 m. */
function stationGeometry() {
  /** @type {import('../look/parts.js').Part[]} */
  const parts = [
    { geo: box(11, 12, 15), at: [0, -6, 0], color: palette.concrete },
    { geo: box(12, 0.6, 16), at: [0, 0.3, 0], color: palette.deck },
    { geo: box(2.2, 6.5, 2.2), at: [0, 3.5, 0], color: palette.concrete },
    { geo: box(10, 2, 15), at: [0, 7.4, 0], color: palette.concrete },
    { geo: box(13.2, 0.6, 19.2), at: [0, 8.3, 0], color: palette.stationTrim },
    { geo: box(13, 1.3, 19), at: [0, 9.2, 0], color: palette.stationRoof },
    { geo: box(12.2, 0.5, 18.2), at: [0, 10.05, 0], color: palette.roofSnow },
  ];
  for (const x of [-5.5, 5.5]) for (const z of [-7, 7]) parts.push({ geo: box(0.8, 7.6, 0.8), at: [x, 3.9, z], color: palette.concrete });
  return mergeParts(parts);
}

/** A gondola cabin hanging below its grip (grip at y = 0). */
function cabinGeometry() {
  return mergeParts([
    { geo: box(0.3, 0.25, 0.6), at: [0, 0, 0], color: palette.steel },
    { geo: box(0.12, 1.1, 0.12), at: [0, -0.6, 0], color: palette.steel },
    { geo: box(1.9, 0.3, 2.3), at: [0, -1.3, 0], color: palette.roofSnow },
    { geo: box(2.1, 0.75, 2.5), at: [0, -1.85, 0], color: palette.cabinGlass },
    { geo: box(2.06, 1.05, 2.46), at: [0, -2.75, 0], color: palette.cabin },
  ]);
}

/** A big tram cabin hanging below its carriage. */
function tramGeometry() {
  return mergeParts([
    { geo: box(1, 0.6, 3.4), at: [0, 0, 0], color: palette.steel },
    { geo: box(0.3, 2.4, 0.3), at: [0, -1.5, 0], color: palette.steel },
    { geo: box(4, 0.5, 6.6), at: [0, -2.9, 0], color: palette.concrete },
    { geo: box(4.4, 1.3, 7.4), at: [0, -3.8, 0], color: palette.cabinGlass },
    { geo: box(4.36, 1.9, 7.36), at: [0, -5.4, 0], color: palette.tram },
  ]);
}

/** A tower crossarm with a sheave at each cable (cables 2.5 m either side). */
function crossarmGeometry() {
  return mergeParts([
    { geo: box(6.6, 0.45, 0.5), at: [0, 0.3, 0], color: palette.steel },
    { geo: box(0.5, 0.5, 1.6), at: [2.5, 0.05, 0], color: palette.cable },
    { geo: box(0.5, 0.5, 1.6), at: [-2.5, 0.05, 0], color: palette.cable },
  ]);
}

/**
 * @param {THREE.Group} group
 * @param {LiftLine[]} allLifts
 * @param {{ cabinSpacing: number, cabinSpeed: number }} o
 */
export function createLiftsMesh(group, allLifts, o) {
  const lifts = allLifts.filter((l) => l.style === 'cable');
  const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  const yAxis = new THREE.Vector3(0, 1, 0);
  const mat = partsMaterial();
  const isTram = (/** @type {LiftLine} */ l) => l.kind === 'cable_car';
  const yawOf = (/** @type {LiftLine} */ l) => Math.atan2(l.top.x - l.bottom.x, l.top.z - l.bottom.z);

  const stations = new THREE.InstancedMesh(stationGeometry(), mat, Math.max(1, lifts.length * 2));
  lifts.forEach((l, i) => {
    q.setFromAxisAngle(yAxis, yawOf(l));
    s.setScalar(isTram(l) ? 1.35 : 1);
    [l.bottom, l.top].forEach((st, k) => {
      p.set(st.x, st.y - 0.4, st.z);
      stations.setMatrixAt(i * 2 + k, m.compose(p, q, s));
    });
  });
  stations.count = lifts.length * 2;
  stations.computeBoundingSphere();
  stations.receiveShadow = true;
  castsShadow(stations);
  group.add(stations);

  const towerCount = lifts.reduce((a, l) => a + l.towers.length, 0);
  if (towerCount) {
    const towers = new THREE.InstancedMesh(mergeParts([{ geo: new THREE.CylinderGeometry(0.3, 0.55, 1, 6), at: [0, 0.5, 0], color: palette.steel }]), mat, towerCount);
    const arms = new THREE.InstancedMesh(crossarmGeometry(), mat, towerCount);
    let t = 0;
    for (const l of lifts) {
      const yaw = yawOf(l);
      l.towers.forEach((tw, k) => {
        const h = l.heights[k];
        p.set(tw.x, tw.y - 0.5, tw.z); s.set(1, h + 1, 1); q.identity();
        towers.setMatrixAt(t, m.compose(p, q, s));
        p.set(tw.x, tw.y + h - 0.2, tw.z); s.set(1, 1, 1); q.setFromAxisAngle(yAxis, yaw);
        arms.setMatrixAt(t++, m.compose(p, q, s));
      });
    }
    for (const mesh of [towers, arms]) {
      mesh.computeBoundingSphere();
      castsShadow(mesh);
      group.add(mesh);
    }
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
  group.add(new THREE.LineSegments(cableGeo, new THREE.LineBasicMaterial({ color: palette.cable })));

  // Cabins: evenly spaced round each loop. The tram has just two, so one goes
  // up while the other comes down.
  /** @type {{ lift: LiftLine, d: number, mesh: THREE.InstancedMesh, i: number }[]} */
  const cabins = [];
  const gondolaCount = lifts.filter((l) => !isTram(l)).reduce((a, l) => a + Math.max(2, Math.floor((l.length * 2) / o.cabinSpacing)), 0);
  const gondolas = new THREE.InstancedMesh(cabinGeometry(), mat, Math.max(1, gondolaCount));
  const trams = new THREE.InstancedMesh(tramGeometry(), mat, Math.max(1, lifts.filter(isTram).length * 2));
  let gi = 0, ti = 0;
  for (const l of lifts) {
    const count = isTram(l) ? 2 : Math.max(2, Math.floor((l.length * 2) / o.cabinSpacing));
    for (let c = 0; c < count; c++) {
      const mesh = isTram(l) ? trams : gondolas;
      cabins.push({ lift: l, d: (c / count) * l.length * 2, mesh, i: isTram(l) ? ti++ : gi++ });
    }
  }
  gondolas.count = gi;
  trams.count = ti;
  for (const mesh of [gondolas, trams]) {
    mesh.frustumCulled = false;
    castsShadow(mesh);
    group.add(mesh);
  }
  const at = { x: 0, y: 0, z: 0 };

  // Your own cabin while riding: tinted floor and roof with glass sides, so
  // you can see the skier sitting inside.
  const riderCabin = new THREE.Group();
  const shell = new THREE.MeshLambertMaterial({ color: palette.cabin });
  const floor = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.25, 2.6), shell);
  floor.position.y = -3.35;
  const top = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.35, 2.7), new THREE.MeshLambertMaterial({ color: palette.roofSnow }));
  top.position.y = -0.95;
  const glass = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.2, 2.5), new THREE.MeshLambertMaterial({ color: 0xbfe3ff, transparent: true, opacity: 0.25, depthWrite: false }));
  glass.position.y = -2.15;
  riderCabin.add(floor, top, glass);
  riderCabin.visible = false;
  castsShadow(riderCabin);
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
      for (const c of cabins) {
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
        c.mesh.setMatrixAt(c.i, m.compose(p, q, s));
      }
      gondolas.instanceMatrix.needsUpdate = true;
      trams.instanceMatrix.needsUpdate = true;
    },
  };
}

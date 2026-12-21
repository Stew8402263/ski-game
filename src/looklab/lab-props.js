// Small helpers for placing the lab's props: many copies of one model in a
// single draw call, and laying the old ski track along a smooth curve.
import * as THREE from 'three';

/** @typedef {{ x: number, y: number, z: number, turn: number, scale: number }} Spot */

const m = new THREE.Matrix4();
const q = new THREE.Quaternion();
const p = new THREE.Vector3();
const s = new THREE.Vector3();
const up = new THREE.Vector3(0, 1, 0);

/**
 * One instanced mesh with a copy of `geo` at each spot (turned and scaled),
 * sunk a little so trunks and rocks sit in the snow on the slope.
 * @param {THREE.BufferGeometry} geo @param {THREE.Material} mat @param {Spot[]} spots
 * @param {number} [sink] metres pushed into the snow
 */
export function instances(geo, mat, spots, sink = 0.4) {
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, spots.length));
  spots.forEach((t, i) => {
    q.setFromAxisAngle(up, t.turn);
    m.compose(p.set(t.x, t.y - sink, t.z), q, s.setScalar(t.scale));
    mesh.setMatrixAt(i, m);
  });
  mesh.count = spots.length;
  mesh.computeBoundingSphere();
  return mesh;
}

/**
 * Lays a whole track at once along a smooth curve through `points`, as if a
 * skier had just passed. The track is never updated again, so it never fades.
 * @param {{ update: (at: THREE.Vector3, s: any, frameTime: number, active: boolean) => void }} tracks
 * @param {{ x: number, y: number, z: number }[]} points
 * @param {number} [spacing] metres between pieces (a touch over the tracks' piece length)
 */
export function feedTrack(tracks, points, spacing = 0.31) {
  if (points.length < 2) return;
  const curve = new THREE.CatmullRomCurve3(points.map((pt) => new THREE.Vector3(pt.x, pt.y, pt.z)));
  const n = Math.max(2, Math.ceil(curve.getLength() / spacing));
  const at = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const state = { airborne: false, rail: -1, crashed: false, vx: 0, vz: -1, heading: 0, skid: 0, sideSpeed: 0, brake: 0 };
  for (let i = 0; i <= n; i++) {
    curve.getPointAt(i / n, at);
    curve.getTangentAt(i / n, dir);
    state.vx = dir.x * 10;
    state.vz = dir.z * 10;
    state.heading = Math.atan2(dir.x, -dir.z);
    tracks.update(at, state, 0, true);
  }
}

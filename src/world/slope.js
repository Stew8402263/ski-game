// The test slope: one long, straight, tilted run with marker poles along the
// edges and simple cone "trees" beside it, so you can see your speed.
import * as THREE from 'three';

/**
 * @typedef {object} Slope
 * @property {number} angleRad
 * @property {number} length
 * @property {number} width
 * @property {THREE.Vector3} down unit vector pointing downhill along the slope
 * @property {THREE.Vector3} right unit vector pointing across the slope
 * @property {THREE.Vector3} normal unit vector pointing up out of the snow
 * @property {THREE.Quaternion} tilt turns "flat ground" into "slope"
 * @property {(distance: number, lateral: number, out: THREE.Vector3) => THREE.Vector3} pointAt
 */

/**
 * @param {THREE.Scene} scene
 * @param {typeof import('../config/tuning.js').tuning} tuning
 * @returns {Slope}
 */
export function createSlope(scene, tuning) {
  const s = tuning.slope;
  const w = tuning.world;
  const angleRad = THREE.MathUtils.degToRad(s.angleDeg);
  const down = new THREE.Vector3(0, -Math.sin(angleRad), -Math.cos(angleRad));
  const right = new THREE.Vector3(1, 0, 0);
  const normal = new THREE.Vector3(0, Math.cos(angleRad), -Math.sin(angleRad));
  const tilt = new THREE.Quaternion().setFromAxisAngle(right, -angleRad);

  /** @type {Slope} */
  const slope = {
    angleRad, length: s.length, width: s.width, down, right, normal, tilt,
    pointAt(distance, lateral, out) {
      return out.set(0, 0, 0).addScaledVector(down, distance).addScaledVector(right, lateral);
    },
  };

  scene.background = new THREE.Color(w.skyColor);
  scene.fog = new THREE.Fog(w.skyColor, w.fogNear, w.fogFar);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8fa6bf, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.4);
  sun.position.set(30, 80, 20);
  scene.add(sun);

  const flat = new THREE.Quaternion().setFromAxisAngle(right, -Math.PI / 2);
  const toSlope = tilt.clone().multiply(flat);
  const center = slope.pointAt(s.length / 2, 0, new THREE.Vector3());

  // Wide snowfield so the edge of the world is never visible.
  const field = new THREE.Mesh(
    new THREE.PlaneGeometry(800, s.length + 600),
    new THREE.MeshLambertMaterial({ color: 0xe3ebf3 }),
  );
  field.quaternion.copy(toSlope);
  field.position.copy(center).addScaledVector(normal, -0.05);
  scene.add(field);

  // The groomed run.
  const run = new THREE.Mesh(
    new THREE.PlaneGeometry(s.width, s.length),
    new THREE.MeshLambertMaterial({ color: w.snowColor }),
  );
  run.quaternion.copy(toSlope);
  run.position.copy(center);
  scene.add(run);

  // Marker poles along both edges (one draw call).
  const poleCount = Math.floor(s.length / s.markerSpacing);
  const poles = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.06, 0.06, 1.6, 6),
    new THREE.MeshLambertMaterial({ color: 0xffffff }),
    poleCount * 2,
  );
  const m = new THREE.Matrix4();
  const p = new THREE.Vector3();
  const one = new THREE.Vector3(1, 1, 1);
  const orange = new THREE.Color(0xff7a00);
  const blue = new THREE.Color(0x1e5bd8);
  for (let i = 0; i < poleCount; i++) {
    for (let side = 0; side < 2; side++) {
      const lateral = (side === 0 ? -1 : 1) * (s.width / 2 + 1);
      slope.pointAt(i * s.markerSpacing, lateral, p).y += 0.8;
      m.compose(p, new THREE.Quaternion(), one);
      poles.setMatrixAt(i * 2 + side, m);
      poles.setColorAt(i * 2 + side, i % 2 === 0 ? orange : blue);
    }
  }
  scene.add(poles);

  // Simple cone "trees" scattered beside the run (one draw call).
  const treeCount = 220;
  const trees = new THREE.InstancedMesh(
    new THREE.ConeGeometry(1.6, 6, 7),
    new THREE.MeshLambertMaterial({ color: 0x2f6b45 }),
    treeCount,
  );
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const scale = new THREE.Vector3();
  for (let i = 0; i < treeCount; i++) {
    const sideSign = rand() < 0.5 ? -1 : 1;
    const lateral = sideSign * (s.width / 2 + 6 + rand() * 90);
    const size = 0.7 + rand() * 0.8;
    slope.pointAt(rand() * s.length, lateral, p).y += 3 * size;
    scale.set(size, size, size);
    m.compose(p, new THREE.Quaternion(), scale);
    trees.setMatrixAt(i, m);
  }
  scene.add(trees);

  return slope;
}

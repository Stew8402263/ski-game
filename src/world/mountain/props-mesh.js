// Draws the props: the look lab's dark, snow-capped stones and dead twigs
// (look/rocks.js) near the camera, and the wooden buildings (the lodge, ski
// school and old cabin), each kind one instanced draw call, all casting shadows.
import * as THREE from 'three';
import { palette } from '../look/palette.js';
import { box, castsShadow, mergeParts, partsMaterial } from '../look/parts.js';
import { pineMaterial } from '../../look/pine.js';
import { ROCK_KEYS, rockGeometry, stoneGeometry, twigGeometry } from '../../look/rocks.js';

import { createClearView } from './dressing/clear-view.js';
import { BOULDER, CRAG, OLD_STONE, STONE, STONES } from './dressing/shapes.js';

/** @typedef {import('./props.js').SpotSet} SpotSet */

/** The dressing's little stones are drawn within this many metres. */
const STONE_REACH = 85;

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
      parts.push({ geo: box(1.3, 1.5, 0.12), at: [x, 3.6, z], color: palette.window, glow: 3 });
    }
  }
  for (const x of [6.05, -6.05]) for (const z of [-2.2, 2.2]) parts.push({ geo: box(0.12, 1.5, 1.3), at: [x, 3.6, z], color: palette.window, glow: 3 });
  return mergeParts(parts);
}

/**
 * @param {THREE.Group} group
 * @param {{ rocks: SpotSet, scrub: SpotSet, lodges: SpotSet }} spots
 * @param {typeof import('../../config/tuning.js').tuning} tuning
 */
export function createPropsMesh(group, spots, tuning) {
  const T = tuning.mountain, R = tuning.lookTrees;
  const { lodges } = spots;
  const mat = partsMaterial();
  const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  const yAxis = new THREE.Vector3(0, 1, 0);

  /**
   * One kind of thing shown near the camera.
   * @param {SpotSet} set @param {THREE.Material} material @param {() => THREE.BufferGeometry} model
   * @param {() => number} radius metres @param {number} max most copies
   * @param {[number, number, number]} shape stretch across, up and along
   * @param {number} sink share of its size pushed into the snow
   * @param {number} [kind] only the dressing's stones of this kind
   */
  function scatter(set, material, model, radius, max, shape, sink, kind = -1) {
    const mesh = new THREE.InstancedMesh(model(), material, max);
    mesh.count = 0;
    mesh.frustumCulled = false;
    if (kind >= 0) mesh.userData = { dressing: 'stones', kind }; // for the checks
    castsShadow(mesh);
    group.add(mesh);
    return { set, mesh, model, radius, max, shape, sink, kind };
  }
  const near = [
    scatter(spots.rocks, mat, () => rockGeometry(R), () => T.rockDrawRadius, 1200, [1, 0.8, 1.1], 0.25, spots.rocks.kinds ? OLD_STONE : -1),
    scatter(spots.scrub, pineMaterial(), () => twigGeometry(R), () => T.scrubDrawRadius, 400, [1, 1, 1], 0.08),
  ];
  if (spots.rocks.kinds) {
    for (const [kind, radius, max] of /** @type {[number, () => number, number][]} */ ([
      [BOULDER, () => T.rockDrawRadius, 500], [CRAG, () => T.rockDrawRadius, 400], [STONE, () => STONE_REACH, 400],
    ])) near.push(scatter(spots.rocks, mat, () => stoneGeometry(R, kind, STONES[kind]), radius, max, [1, 1, 1], 0, kind));
  }
  const tilt = new THREE.Quaternion(), up = new THREE.Vector3();
  const keyOf = () => ROCK_KEYS.map((k) => R[k]).join();
  let key = keyOf();

  const lodgeMesh = new THREE.InstancedMesh(lodgeGeometry(), mat, Math.max(1, lodges.count));
  for (let t = 0; t < lodges.count; t++) {
    const d = lodges.data;
    p.set(d[t * 5], d[t * 5 + 2], d[t * 5 + 1]);
    q.setFromAxisAngle(yAxis, d[t * 5 + 4]);
    s.setScalar(d[t * 5 + 3]);
    lodgeMesh.setMatrixAt(t, m.compose(p, q, s));
  }
  lodgeMesh.count = lodges.count;
  lodgeMesh.computeBoundingSphere();
  castsShadow(lodgeMesh);
  group.add(lodgeMesh);

  /** @type {number[]} */
  const list = [];
  let lastX = Infinity, lastZ = Infinity;
  const view = createClearView(T);
  const solid = near.filter((n) => n.kind === BOULDER || n.kind === CRAG).map((n) => ({ mesh: n.mesh, wide: STONES[n.kind].wide }));
  return {
    /** Hides rocks between the camera and the skier. @param {THREE.Vector3} eye @param {THREE.Vector3} skier */
    clearView(eye, skier) { if (solid.length) view.update(solid, eye, skier); },
    /** Shows the stones and twigs near (x, z). @param {number} x @param {number} z */
    update(x, z) {
      const k = keyOf();
      if (k !== key) {
        key = k;
        for (const n of near) { n.mesh.geometry.dispose(); n.mesh.geometry = n.model(); }
      }
      if (Math.hypot(x - lastX, z - lastZ) < 25) return;
      lastX = x; lastZ = z;
      view.forget();
      for (const { set, mesh, radius, max, shape, sink, kind } of near) {
        const r = radius(), d = set.data;
        set.near(x, z, r, list);
        let n = 0;
        for (const t of list) {
          if (kind >= 0 && set.kinds?.[t] !== kind) continue;
          if ((d[t * 5] - x) ** 2 + (d[t * 5 + 1] - z) ** 2 > r * r) continue;
          const size = d[t * 5 + 3];
          p.set(d[t * 5], d[t * 5 + 2] - sink * size, d[t * 5 + 1]);
          q.setFromAxisAngle(yAxis, d[t * 5 + 4]);
          if (kind > OLD_STONE && set.tilts) q.premultiply(tilt.setFromUnitVectors(yAxis, up.fromArray(set.tilts, t * 3)));
          s.set(size * shape[0], size * shape[1], size * shape[2]);
          mesh.setMatrixAt(n, m.compose(p, q, s));
          if (++n >= max) break;
        }
        mesh.count = n;
        mesh.instanceMatrix.needsUpdate = true;
      }
    },
    reset() { lastX = Infinity; },
    get rockCount() { return near.reduce((a, k) => a + (k.set === spots.rocks ? k.mesh.count : 0), 0); },
  };
}

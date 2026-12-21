// Draws the trees near the camera: the look lab's slender pines
// (look/pine.js) in full close by, a simpler version a little further off and
// a very simple one for the far forest, one instanced draw call each. The two
// nearer kinds also cast the long blue shadows. Beyond `radius` metres forest
// shows as a green tint in the snow colours instead.
import * as THREE from 'three';
import { castsShadow } from '../look/parts.js';
import { PINE_KEYS, pineGeometry, pineMaterial } from '../../look/pine.js';
import { treeHeight } from './masks.js';

/** @typedef {import('./masks.js').TreeSet} TreeSet */

/** Metres the camera moves before the trees are sorted into near and far again. */
const REFRESH = 12;

/**
 * Where each tree stands, as one matrix (16 numbers) and one tint (3) per tree.
 * @param {TreeSet} trees @param {typeof import('../../config/tuning.js').tuning.mountain} T
 */
function placeAll(trees, T) {
  const matrices = new Float32Array(trees.count * 16), tints = new Float32Array(trees.count * 3);
  const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0), e = new THREE.Euler();
  for (let t = 0; t < trees.count; t++) {
    const h = treeHeight(trees.data[t * 4 + 3], T);
    p.set(trees.data[t * 4], trees.data[t * 4 + 2] - 0.3, trees.data[t * 4 + 1]);
    // Turned any way, leaning a little, some slimmer and some bushier.
    const a = (t * 0.618) % 1, b = (t * 0.37) % 1, c = (t * 0.755) % 1;
    q.setFromAxisAngle(up, (t * 2.399) % (Math.PI * 2));
    q.premultiply(new THREE.Quaternion().setFromEuler(e.set((a - 0.5) * 0.09, 0, (b - 0.5) * 0.09)));
    // Small trees are bushy saplings, tall ones slender.
    const wide = (0.85 + 0.35 * c) * (1 + 0.5 * Math.max(0, 1 - h / 8));
    s.set(h * wide, h, h * wide);
    m.compose(p, q, s).toArray(matrices, t * 16);
    tints.set([0.85 + a * 0.3, 0.9 + b * 0.2, 0.85 + a * 0.15], t * 3);
  }
  return { matrices, tints };
}

/**
 * @param {THREE.Group} group
 * @param {TreeSet} trees
 * @param {typeof import('../../config/tuning.js').tuning} tuning
 */
export function createTreesMesh(group, trees, tuning) {
  const T = tuning.mountain, P = tuning.lookTrees;
  const mat = pineMaterial();
  const { matrices, tints } = placeAll(trees, T);
  /** Nearest first. */
  const kinds = [
    { reach: () => T.treeNearRadius, max: 600 },
    { reach: () => T.treeDetailRadius, max: 1500 },
    { reach: () => T.treeDrawRadius, max: T.treeMaxDrawn },
  ].map((k, detail) => {
    const mesh = new THREE.InstancedMesh(new THREE.BufferGeometry(), mat, k.max);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(k.max * 3), 3);
    mesh.count = 0;
    mesh.frustumCulled = false; // copies spread far from the mesh's own origin
    if (detail < 2) castsShadow(mesh);
    group.add(mesh);
    return { ...k, mesh, detail: /** @type {0 | 1 | 2} */ (detail) };
  });

  let key = '';
  /** (Re)builds the models when a "Trees & rocks" setting has changed. */
  function buildModels() {
    const k = PINE_KEYS.map((n) => P[n]).join();
    if (k === key) return;
    key = k;
    for (const kind of kinds) {
      kind.mesh.geometry.dispose();
      kind.mesh.geometry = pineGeometry(P, 3, kind.detail);
    }
  }
  buildModels();

  /** @type {number[]} */
  const list = [];
  let lastX = Infinity, lastZ = Infinity;

  /** Sorts the trees around (x, z) into the three kinds. @param {number} x @param {number} z */
  function fill(x, z) {
    trees.near(x, z, T.treeDrawRadius, list);
    const r2 = kinds.map((k) => k.reach() ** 2), n = [0, 0, 0];
    for (const t of list) {
      const d2 = (trees.data[t * 4] - x) ** 2 + (trees.data[t * 4 + 1] - z) ** 2;
      const k = d2 <= r2[0] ? 0 : d2 <= r2[1] ? 1 : d2 <= r2[2] ? 2 : -1;
      if (k < 0 || n[k] >= kinds[k].max) continue;
      const { mesh } = kinds[k], i = n[k]++;
      for (let c = 0; c < 16; c++) mesh.instanceMatrix.array[i * 16 + c] = matrices[t * 16 + c];
      const colors = /** @type {THREE.InstancedBufferAttribute} */ (mesh.instanceColor);
      for (let c = 0; c < 3; c++) colors.array[i * 3 + c] = tints[t * 3 + c];
    }
    kinds.forEach(({ mesh }, k) => {
      mesh.count = n[k];
      for (const a of [mesh.instanceMatrix, /** @type {THREE.InstancedBufferAttribute} */ (mesh.instanceColor)]) {
        a.clearUpdateRanges();
        a.addUpdateRange(0, n[k] * a.itemSize); // only the copies in use
        a.needsUpdate = true;
      }
    });
  }

  return {
    /** How many trees are drawn now. */
    get drawn() { return kinds.reduce((a, k) => a + k.mesh.count, 0); },
    /** Trees drawn at each level of detail, nearest first (for the performance notes). */
    get perDetail() { return kinds.map((k) => k.mesh.count); },
    /** @param {number} x @param {number} z the view's centre */
    update(x, z) {
      buildModels();
      if (Math.hypot(x - lastX, z - lastZ) < REFRESH) return;
      lastX = x; lastZ = z;
      fill(x, z);
    },
    /** Forget the last position so the next update redraws. */
    reset() { lastX = Infinity; },
  };
}

// Draws the trees near the camera: the look lab's slender pines
// (look/pine.js) in full close by, a simpler version a little further off and
// a very simple one for the far forest, one instanced draw call each. The two
// nearer kinds also cast the long blue shadows. Beyond `radius` metres forest
// shows as a green tint in the snow colours instead.
import * as THREE from 'three';
import { castsShadow } from '../look/parts.js';
import { PINE_KEYS, pineGeometry, pineMaterial, snagGeometry } from '../../look/pine.js';
import { PINE, SNAG, SNOWY } from './dressing/shapes.js';
import { treeHeight } from './masks.js';

/** @typedef {import('./masks.js').TreeSet} TreeSet */

/** Metres the camera moves before the trees are sorted into near and far again. */
const REFRESH = 12;
/** With the saved dressing: trees further than this many metres are the simplest of all. */
const FAR = 185;
/** And far trees stand this much deeper for each metre past the medium ones, up to a most (m), as the far snow is only roughly drawn. */
const SINK = { each: 0.005, most: 0.9 };
/** In thick forest, the two nearer levels of detail reach less far, so at most about this many trees have them. */
const MOST = [95, 420];

/**
 * Whether a far tree is drawn when the quality level draws fewer of them:
 * all of them up to `from` metres from the camera, then fewer and fewer until
 * `over` metres further on only `share` of them are left. It's always the same
 * trees that go first, so none comes and goes as you ski about, except once,
 * far away, as you near it.
 * @param {number} t the tree's number @param {number} d metres from the camera
 * @param {number} share 0 to 1 @param {number} from @param {number} over
 */
export function drawsFar(t, d, share, from, over) {
  if (share >= 1 || d <= from) return true;
  return (t * 0.6180339887) % 1 < 1 - (1 - share) * Math.min(1, (d - from) / Math.max(1, over));
}

/**
 * Where each tree stands, as one matrix (16 numbers) and one tint (3) per tree.
 * @param {TreeSet} trees @param {typeof import('../../config/tuning.js').tuning.mountain} T
 */
function placeAll(trees, T) {
  const matrices = new Float32Array(trees.count * 16), tints = new Float32Array(trees.count * 3);
  const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0), e = new THREE.Euler(), L = trees.looks;
  for (let n = 0; n < trees.count; n++) {
    if (L && L[n * 5] < 0) { placeNew(n); continue; }
    // The number it had without a dressing, so it looks the same with one.
    const t = L ? L[n * 5] : n;
    const h = treeHeight(trees.data[n * 4 + 3], T);
    p.set(trees.data[n * 4], trees.data[n * 4 + 2] - 0.3, trees.data[n * 4 + 1]);
    // Turned any way, leaning a little, some slimmer and some bushier.
    const a = (t * 0.618) % 1, b = (t * 0.37) % 1, c = (t * 0.755) % 1;
    q.setFromAxisAngle(up, (t * 2.399) % (Math.PI * 2));
    q.premultiply(new THREE.Quaternion().setFromEuler(e.set((a - 0.5) * 0.09, 0, (b - 0.5) * 0.09)));
    // Small trees are bushy saplings, tall ones slender.
    const wide = (0.85 + 0.35 * c) * (1 + 0.5 * Math.max(0, 1 - h / 8));
    s.set(h * wide, h, h * wide);
    m.compose(p, q, s).toArray(matrices, n * 16);
    tints.set([0.85 + a * 0.3, 0.9 + b * 0.2, 0.85 + a * 0.15], n * 3);
  }
  return { matrices, tints };

  /** One of the dressing's trees, with the look saved for it. @param {number} n */
  function placeNew(n) {
    const [, yaw, lean, slim, kind] = /** @type {Float32Array} */ (L).subarray(n * 5, n * 5 + 5), h = treeHeight(trees.data[n * 4 + 3], T);
    p.set(trees.data[n * 4], trees.data[n * 4 + 2] - 0.3, trees.data[n * 4 + 1]);
    const a = (yaw * 7.13) % 1, b = (yaw * 3.77) % 1, over = lean * (kind === SNAG ? 0.2 : 0.09);
    q.setFromAxisAngle(up, yaw);
    q.premultiply(new THREE.Quaternion().setFromEuler(e.set(Math.cos(yaw * 5) * over, 0, Math.sin(yaw * 5) * over)));
    const wide = slim * (1 + 0.5 * Math.max(0, 1 - h / 8));
    s.set(h * wide, h, h * wide);
    m.compose(p, q, s).toArray(matrices, n * 16);
    tints.set(kind === PINE ? [0.82 + a * 0.36, 0.88 + b * 0.22, 0.8 + a * 0.2] : [0.92 + a * 0.12, 0.93 + a * 0.1, 0.95 + a * 0.08], n * 3);
  }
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
  const L = trees.looks;
  /**
   * One kind of tree at one level of detail.
   * @param {number} look which kind (dressing/shapes.js) @param {number} level 0 = nearest @param {() => number} reach metres @param {number} max
   * @param {(P: typeof tuning.lookTrees) => THREE.BufferGeometry} model
   */
  function layer(look, level, reach, max, model) {
    const mesh = new THREE.InstancedMesh(new THREE.BufferGeometry(), mat, max);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
    mesh.count = 0;
    mesh.frustumCulled = false; // copies spread far from the mesh's own origin
    mesh.userData.dressing = 'trees'; // for the checks
    if (level < 2) castsShadow(mesh);
    group.add(mesh);
    return { look, level, reach, max, mesh, model };
  }
  const near = () => T.treeNearRadius, detail = () => T.treeDetailRadius, all = () => T.treeDrawRadius;
  /** Nearest first. */
  const kinds = [
    layer(PINE, 0, near, 600, (k) => pineGeometry(k, 3, 0)),
    layer(PINE, 1, detail, 1500, (k) => pineGeometry(k, 3, 1)),
    layer(PINE, 2, L ? () => Math.min(FAR, all()) : all, T.treeMaxDrawn, (k) => pineGeometry(k, 3, 2)),
  ];
  if (L) {
    kinds.push(
      layer(PINE, 3, all, T.treeMaxDrawn, (k) => pineGeometry(k, 3, 3)),
      layer(SNOWY, 0, near, 200, (k) => pineGeometry(k, 3, 0, true)),
      layer(SNOWY, 1, detail, 500, (k) => pineGeometry(k, 3, 1, true)),
      layer(SNOWY, 2, () => Math.min(FAR, all()), 800, (k) => pineGeometry(k, 3, 2, true)),
      layer(SNOWY, 3, all, 1500, (k) => pineGeometry(k, 3, 3, true)),
      layer(SNAG, 0, near, 60, () => snagGeometry(0)),
      layer(SNAG, 1, detail, 150, () => snagGeometry(1)),
      layer(SNAG, 2, all, 400, () => snagGeometry(1)),
    );
  }
  /** The layers of each kind of tree, nearest first. */
  const byLook = [PINE, SNOWY, SNAG].map((look) => kinds.map((k, i) => ({ ...k, i })).filter((k) => k.look === look));

  let key = '';
  /** (Re)builds the models when a "Trees & rocks" setting has changed. */
  function buildModels() {
    const k = PINE_KEYS.map((n) => P[n]).join();
    if (k === key) return;
    key = k;
    for (const kind of kinds) {
      kind.mesh.geometry.dispose();
      kind.mesh.geometry = kind.model(P);
    }
  }
  buildModels();

  /** @type {number[]} */
  const list = [];
  let lastX = Infinity, lastZ = Infinity, farShare = 1;

  /** Sorts the trees around (x, z) into the three kinds. @param {number} x @param {number} z */
  function fill(x, z) {
    trees.near(x, z, T.treeDrawRadius, list);
    const n = kinds.map(() => 0), r2 = kinds.map((k) => k.reach() ** 2), from = T.treeDetailRadius;
    if (L) {
      for (const [level, most] of MOST.entries()) {
        const r = level ? T.treeDetailRadius : T.treeNearRadius;
        let c = 0;
        for (const t of list) if ((trees.data[t * 4] - x) ** 2 + (trees.data[t * 4 + 1] - z) ** 2 < r * r) c++;
        if (c > most) kinds.forEach((k, i) => { if (k.level === level) r2[i] *= most / c; });
      }
    }
    for (const t of list) {
      const d2 = (trees.data[t * 4] - x) ** 2 + (trees.data[t * 4 + 1] - z) ** 2;
      if (farShare < 1 && !drawsFar(t, Math.sqrt(d2), farShare, tuning.quality.treesFrom, tuning.quality.treesOver)) continue;
      const layerAt = byLook[L ? L[t * 5 + 4] : PINE].find((q) => d2 <= r2[q.i]);
      if (!layerAt || n[layerAt.i] >= layerAt.max) continue;
      const { mesh } = layerAt, i = n[layerAt.i]++;
      for (let c = 0; c < 16; c++) mesh.instanceMatrix.array[i * 16 + c] = matrices[t * 16 + c];
      if (L && layerAt.level > 1) mesh.instanceMatrix.array[i * 16 + 13] -= Math.min(SINK.most, (Math.sqrt(d2) - from) * SINK.each);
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
    get perDetail() { return [0, 1, 2, 3].map((d) => kinds.reduce((a, k) => a + (k.level === d ? k.mesh.count : 0), 0)); },
    /** @param {number} x @param {number} z the view's centre */
    update(x, z) {
      buildModels();
      if (Math.hypot(x - lastX, z - lastZ) < REFRESH) return;
      lastX = x; lastZ = z;
      fill(x, z);
    },
    /** Draws only this share of the trees far away (the quality level). Collisions still use every tree. @param {number} share */
    setFar(share) {
      if (share === farShare) return;
      farShare = share;
      lastX = Infinity;
    },
    /** Forget the last position so the next update redraws. */
    reset() { lastX = Infinity; },
  };
}

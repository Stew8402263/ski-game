// The test slope: one long run with gentle, medium and steep sections, a flat
// area, rollers and a mogul field, with banks at the edges, marker poles and
// pines, three kickers (small, medium, large) with orange poles
// at each lip, and the park line of rails and boxes. Rebuilds itself when the slope numbers change in the panel.
import * as THREE from 'three';
import { createTerrainShape } from './terrain-shape.js';
import { kickerHeight } from './kickers.js';
import { parkFeatures } from './park.js';
import { buildParkMeshes } from './park-mesh.js';
import { asTint } from './look/palette.js';
import { castsShadow } from './look/parts.js';
import { pineGeometry, pineMaterial } from '../look/pine.js';

/**
 * What the skier and cameras need from any world (the test slope or the mountain).
 * @typedef {object} WorldShape
 * @property {(x: number, z: number) => number} heightAt
 * @property {(x: number, z: number, out: {x: number, y: number, z: number}) => {x: number, y: number, z: number}} normalAt
 * @property {(x: number, z: number) => number} [powderAt] 0 = groomed .. 1 = deep powder (missing = all groomed)
 * @property {import('./kickers.js').Kicker[]} [kickers]
 * @property {import('./park.js').RailFeature[]} [rails]
 * @property {import('../motion/state.js').Tree[]} [trees] a fixed list of trees (test slope)
 * @property {(x: number, z: number, r: number) => import('../motion/state.js').Tree[]} [treesNear] trees near a point (the mountain)
 */

/**
 * @typedef {object} Slope
 * @property {'slope'} kind
 * @property {import('./terrain-shape.js').TerrainShape} shape the current shape (replaced on rebuild)
 * @property {() => void} rebuild re-reads tuning.slope and rebuilds the meshes
 * @property {{ x: number, z: number, heading: number }} start where a run starts
 * @property {(s: import('../motion/state.js').SkierState) => boolean} keepInside keeps the skier on the snow; true = back to the top
 * @property {(camera: THREE.PerspectiveCamera, dt: number) => void} update
 * @property {(x: number, z: number) => void} prepare
 */

/**
 * Row distances down the run: fine where there are bumps, coarse elsewhere.
 * @param {import('./terrain-shape.js').TerrainShape} shape
 * @param {number} pad
 */
function rowDistances(shape, pad) {
  const fine = 1.25, coarse = 2.5, kicker = 0.5;
  /** @param {number} s */
  const bumpy = (s) => s > shape.bumpy.start - 5 && s < shape.bumpy.end + 5;
  /** @param {number} s */
  const onKicker = (s) => shape.kickers.some((k) => s > k.lip - k.length - 2 && s < k.lip + k.back + 2);
  const rows = [];
  for (let s = -pad; s <= shape.length + pad; s += onKicker(s) ? kicker : bumpy(s) ? fine : coarse) rows.push(s);
  // Put a row exactly on each lip, so the edge stays sharp.
  for (const k of shape.kickers) rows.push(k.lip);
  return rows.sort((a, b) => a - b);
}

/**
 * Column positions across the run: fine on the run, coarse on the banks.
 * @param {import('./terrain-shape.js').TerrainShape} shape
 */
function columnPositions(shape) {
  const half = shape.width / 2;
  const cols = [];
  for (let x = -shape.halfExtent; x < -half; x += 4) cols.push(x);
  for (let x = -half; x < half; x += 1.75) cols.push(x);
  for (let x = half; x <= shape.halfExtent; x += 4) cols.push(x);
  // Columns on each kicker's side edges, so its walls are crisp.
  for (const k of shape.kickers) {
    for (const edge of [-1, 1]) {
      for (const d of [0, 0.75, 1.5]) cols.push(k.x + edge * (k.halfWidth - d));
    }
  }
  return [...new Set(cols)].sort((a, b) => a - b);
}

/**
 * @param {THREE.Scene} scene
 * @param {typeof import('../config/tuning.js').tuning} tuning
 * @param {THREE.Material} snowMat the matched look's terrain snow (look/snow.js)
 * @returns {Slope}
 */
export function createSlope(scene, tuning, snowMat) {
  const w = tuning.world;
  // (Sky, haze and the sun come from look/world-look.js.)

  const group = new THREE.Group();
  scene.add(group);
  const poleMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const treeMat = pineMaterial();
  const poleGeo = new THREE.CylinderGeometry(0.06, 0.06, 1.6, 6);
  const treeGeo = pineGeometry(tuning.lookTrees, 3, 1); // the simpler pine: these are always all drawn

  /** @type {Slope} */
  const slope = {
    kind: 'slope',
    shape: createTerrainShape(tuning.slope, tuning.jumps),
    rebuild,
    start: { x: 0, z: -5, heading: 0 },
    keepInside(s) {
      const d = -s.z;
      if (d > slope.shape.length - 8 || d < -40) return true;
      // Never wander off the edge of the snow.
      const limit = slope.shape.halfExtent - 4;
      if (Math.abs(s.x) > limit) {
        s.x = Math.sign(s.x) * limit;
        s.vx = 0;
      }
      return false;
    },
    update() {},
    prepare() {},
  };

  function build() {
    const shape = slope.shape;
    shape.rails = parkFeatures(shape.heightAt, tuning.park);
    buildParkMeshes(group, shape.rails, shape.heightAt);
    const s = tuning.slope;
    const rows = rowDistances(shape, 60);
    const cols = columnPositions(shape);
    const nr = rows.length, nc = cols.length;
    const pos = new Float32Array(nr * nc * 3);
    const col = new Float32Array(nr * nc * 3);
    const run = asTint(new THREE.Color(w.snowColor));
    const bank = asTint(new THREE.Color(w.bankColor));
    const kick = asTint(new THREE.Color(w.kickerColor));
    const c = new THREE.Color();
    for (let i = 0; i < nr; i++) {
      for (let j = 0; j < nc; j++) {
        const k = (i * nc + j) * 3;
        const x = cols[j], z = -rows[i];
        pos[k] = x; pos[k + 1] = shape.heightAt(x, z); pos[k + 2] = z;
        const edge = Math.min(1, Math.max(0, (Math.abs(x) - s.width / 2 + 2) / 6));
        c.copy(run).lerp(bank, edge);
        // Kickers: tinted a little bluer the higher they rise, so they read from above.
        let rise = 0;
        for (const kk of shape.kickers) rise = Math.max(rise, kickerHeight(kk, x, rows[i]) / kk.height);
        if (rise > 0) c.lerp(kick, Math.min(1, rise));
        col[k] = c.r; col[k + 1] = c.g; col[k + 2] = c.b;
      }
    }
    const index = [];
    for (let i = 0; i < nr - 1; i++) {
      for (let j = 0; j < nc - 1; j++) {
        const a = i * nc + j, b = a + 1, d = a + nc, e = d + 1;
        index.push(a, b, d, b, e, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setIndex(index);
    geo.computeVertexNormals();
    const ground = new THREE.Mesh(geo, snowMat);
    ground.receiveShadow = true;
    group.add(ground);

    // Marker poles along both edges of the run (one draw call).
    const poleCount = Math.max(1, Math.floor(shape.length / s.markerSpacing));
    const lipPoles = shape.kickers.length * 2;
    const poles = new THREE.InstancedMesh(poleGeo, poleMat, poleCount * 2 + lipPoles);
    const m = new THREE.Matrix4();
    const p = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const one = new THREE.Vector3(1, 1, 1);
    const orange = new THREE.Color(0xff7a00);
    const blue = new THREE.Color(0x1e5bd8);
    for (let i = 0; i < poleCount; i++) {
      for (let side = 0; side < 2; side++) {
        const x = (side === 0 ? -1 : 1) * (s.width / 2 + 1);
        const z = -i * s.markerSpacing;
        p.set(x, shape.heightAt(x, z) + 0.8, z);
        m.compose(p, q, one);
        poles.setMatrixAt(i * 2 + side, m);
        poles.setColorAt(i * 2 + side, i % 2 === 0 ? orange : blue);
      }
    }
    // Orange poles at both ends of each kicker's lip.
    shape.kickers.forEach((k, i) => {
      for (let side = 0; side < 2; side++) {
        const x = k.x + (side === 0 ? -1 : 1) * (k.halfWidth + 0.6);
        const z = -k.lip;
        p.set(x, shape.heightAt(x, z) + 0.8, z);
        m.compose(p, q, one);
        poles.setMatrixAt(poleCount * 2 + i * 2 + side, m);
        poles.setColorAt(poleCount * 2 + i * 2 + side, orange);
      }
    });
    group.add(poles);

    // Pines on the banks (one draw call).
    const treeCount = 260;
    // Two small trees beside the large kicker's landing, for spin taps.
    const tapTrees = shape.kickers.filter((k) => k.name === 'large').flatMap((k) => [-1, 1].map((side) => ({
      x: k.x + side * (k.halfWidth + 3), s: k.lip + k.back + 14, size: 0.45,
    })));
    const trees = new THREE.InstancedMesh(treeGeo, treeMat, treeCount + tapTrees.length);
    /** @type {import('../motion/state.js').Tree[]} */
    const list = [];
    /** @param {number} x @param {number} z @param {number} size */
    const place = (x, z, size) => {
      const ground = shape.heightAt(x, z);
      list.push({ x, z, top: ground + 6 * size - 0.3, height: 6 * size, radius: 0.5 * size });
      p.set(x, ground - 0.3, z);
      scale.setScalar(size * 6); // the model is 1 m tall
      m.compose(p, q, scale);
    };
    let seed = 7;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const scale = new THREE.Vector3();
    const room = shape.halfExtent - s.width / 2 - 8;
    for (let i = 0; i < treeCount; i++) {
      const x = (rand() < 0.5 ? -1 : 1) * (s.width / 2 + 6 + rand() * room);
      const z = -(rand() * (shape.length + 40) - 20);
      const size = 0.7 + rand() * 0.8;
      place(x, z, size);
      trees.setMatrixAt(i, m);
    }
    tapTrees.forEach((t, i) => {
      place(t.x, -t.s, t.size);
      trees.setMatrixAt(treeCount + i, m);
    });
    shape.trees = list;
    castsShadow(trees);
    group.add(trees);
  }

  function rebuild() {
    for (const child of [...group.children]) {
      group.remove(child);
      if (child instanceof THREE.Mesh && !(child instanceof THREE.InstancedMesh)) child.geometry.dispose();
      // (Shared materials are kept; park meshes make their own each build, which is fine for rare rebuilds.)
      if (child instanceof THREE.InstancedMesh) child.dispose();
    }
    slope.shape = createTerrainShape(tuning.slope, tuning.jumps);
    build();
  }

  build();
  return slope;
}

// Draws the trees near the camera as one instanced mesh of low-poly pines:
// a trunk and four tiers of spiky, drooping branches, flat-shaded in dark
// green with olive tips, each tree a slightly different shade. Only trees
// within `radius` metres are drawn; farther forest shows as a green tint in
// the snow colours instead. A second, invisible copy of the nearest trees
// casts the long blue shadows across the snow.
import * as THREE from 'three';
import { palette } from '../look/palette.js';
import { castsShadow, mergeParts, partsMaterial } from '../look/parts.js';

/** @typedef {import('./masks.js').TreeSet} TreeSet */

/**
 * One tier of branches: a star-shaped skirt (spikes out and down, notches in
 * and up), so the tree reads as layers of drooping boughs. Open underneath:
 * the camera looks down on it.
 * @param {number} r outer radius @param {number} h tier height @param {number} spikes
 * @param {number} twist rotation so tiers don't line up
 */
function tierGeometry(r, h, spikes, twist) {
  const pos = [];
  const ring = [];
  for (let k = 0; k < spikes * 2; k++) {
    const a = twist + (k / (spikes * 2)) * Math.PI * 2;
    const out = k % 2 === 0;
    const rr = out ? r : r * 0.52;
    ring.push([Math.cos(a) * rr, out ? -0.12 * h : 0.1 * h, Math.sin(a) * rr]);
  }
  const top = [0, h, 0];
  for (let k = 0; k < ring.length; k++) {
    const a = ring[k], b = ring[(k + 1) % ring.length];
    pos.push(...top, ...b, ...a);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return geo;
}

/** A cheap far-away pine: two plain tiers, about a third of the triangles. */
function farPineGeometry() {
  return mergeParts([
    { geo: tierGeometry(1.5, 3.0, 5, 0), at: [0, 0.8, 0], color: palette.pineDark },
    { geo: tierGeometry(0.9, 2.6, 5, 0.6), at: [0, 2.9, 0], color: palette.pineMid },
  ]);
}

/** A pine centred on its base, about 6 m tall at size 1. */
export function pineGeometry() {
  const tiers = [
    { r: 1.6, h: 2.0, y: 0.8, c: palette.pineDark },
    { r: 1.3, h: 1.9, y: 1.9, c: palette.pineMid },
    { r: 0.95, h: 1.8, y: 3.0, c: palette.pineDark },
    { r: 0.6, h: 1.7, y: 4.1, c: palette.pineOlive },
  ];
  return mergeParts([
    { geo: new THREE.CylinderGeometry(0.12, 0.2, 1.4, 5, 1, true), at: [0, 0.7, 0], color: palette.trunk },
    ...tiers.map((t, i) => ({ geo: tierGeometry(t.r, t.h, 6, i * 0.5), at: /** @type {[number, number, number]} */ ([0, t.y, 0]), color: t.c })),
  ]);
}

/**
 * @param {THREE.Group} group
 * @param {TreeSet} trees
 * @param {{ radius: number, detailRadius: number, maxCount: number, refreshDistance: number, shadowRadius: () => number }} o
 */
export function createTreesMesh(group, trees, o) {
  const geo = pineGeometry();
  const mat = partsMaterial();
  // Full-detail trees close by, simpler ones farther away.
  const mesh = new THREE.InstancedMesh(geo, mat, o.maxCount);
  const far = new THREE.InstancedMesh(farPineGeometry(), mat, o.maxCount);
  for (const im of [mesh, far]) {
    im.count = 0;
    im.frustumCulled = false; // instances spread far from the mesh's own origin
    group.add(im);
  }
  // Shadow casters: the nearest trees again, drawn only into the sun's shadow.
  const shadowMax = 1500;
  const shadows = new THREE.InstancedMesh(geo, mat, shadowMax);
  shadows.count = 0;
  shadows.frustumCulled = false;
  castsShadow(shadows, false);
  group.add(shadows);

  const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  const yAxis = new THREE.Vector3(0, 1, 0);
  const tint = new THREE.Color();
  /** @type {number[]} */
  const list = [];
  let lastX = Infinity, lastZ = Infinity, lastSX = Infinity, lastSZ = Infinity;

  /** @param {number} t tree index */
  function place(t) {
    const size = trees.data[t * 4 + 3];
    p.set(trees.data[t * 4], trees.data[t * 4 + 2] - 0.3, trees.data[t * 4 + 1]);
    q.setFromAxisAngle(yAxis, (t * 2.399) % (Math.PI * 2));
    s.set(size, size * (0.9 + ((t * 7) % 5) * 0.06), size);
    return m.compose(p, q, s);
  }

  /**
   * Fills `target` with the trees within r of (x, z) (and farther than
   * `inner`); with `outer`, the trees between inner and r go there instead.
   * @param {THREE.InstancedMesh} target @param {number} x @param {number} z @param {number} r @param {number} max
   * @param {{ inner: number, outer: THREE.InstancedMesh } | null} split
   */
  function fill(target, x, z, r, max, split = null) {
    trees.near(x, z, r, list);
    let n = 0, nf = 0;
    const r2 = r * r, in2 = split ? split.inner * split.inner : Infinity;
    for (const t of list) {
      const tx = trees.data[t * 4], tz = trees.data[t * 4 + 1];
      const d2 = (tx - x) ** 2 + (tz - z) ** 2;
      if (d2 > r2) continue;
      const into = split && d2 > in2 ? split.outer : target;
      const i = into === target ? n : nf;
      if (i >= max) continue;
      into.setMatrixAt(i, place(t));
      if (split) {
        // Each tree a touch lighter, darker or more olive than the next.
        const v = ((t * 0.618) % 1);
        tint.setRGB(0.85 + v * 0.3, 0.9 + ((t * 0.37) % 1) * 0.2, 0.85 + v * 0.15);
        into.setColorAt(i, tint);
      }
      if (into === target) n++; else nf++;
    }
    for (const [im, c] of /** @type {[THREE.InstancedMesh, number][]} */ ([[target, n], ...(split ? [[split.outer, nf]] : [])])) {
      im.count = c;
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
    }
  }

  return {
    /** How many trees are drawn now. */
    get drawn() { return mesh.count + far.count; },
    /** @param {number} x @param {number} z the view's centre */
    update(x, z) {
      if (Math.hypot(x - lastX, z - lastZ) >= o.refreshDistance) {
        lastX = x; lastZ = z;
        fill(mesh, x, z, o.radius, o.maxCount, { inner: o.detailRadius, outer: far });
      }
      if (Math.hypot(x - lastSX, z - lastSZ) >= 12) {
        lastSX = x; lastSZ = z;
        fill(shadows, x, z, o.shadowRadius(), shadowMax);
      }
    },
    /** Forget the last position so the next update redraws. */
    reset() { lastX = Infinity; lastSX = Infinity; },
  };
}

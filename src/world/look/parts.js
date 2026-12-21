// Builds low-poly models out of simple coloured parts (boxes, cones,
// cylinders), merged into one geometry with a colour per vertex, so a whole
// model draws in one call. Flat shading comes from the material.
import * as THREE from 'three';

/**
 * @typedef {object} Part
 * @property {THREE.BufferGeometry} geo
 * @property {number | THREE.Color} color
 * @property {[number, number, number]} [at] position
 * @property {[number, number, number]} [rot] rotation in radians (x, y, z)
 * @property {[number, number, number]} [scale]
 * @property {number} [glow] times brighter than its colour (lit windows, which must show in the shade)
 */

const m = new THREE.Matrix4();
const q = new THREE.Quaternion();
const e = new THREE.Euler();
const p = new THREE.Vector3();
const s = new THREE.Vector3();
const c = new THREE.Color();

/**
 * Merges parts into one non-indexed geometry with position, normal and colour.
 * @param {Part[]} parts
 * @returns {THREE.BufferGeometry}
 */
export function mergeParts(parts) {
  /** @type {number[]} */
  const pos = [], nor = [], col = [];
  for (const part of parts) {
    const g = part.geo.index ? part.geo.toNonIndexed() : part.geo.clone();
    p.set(...(part.at || [0, 0, 0]));
    q.setFromEuler(e.set(...(part.rot || [0, 0, 0])));
    s.set(...(part.scale || [1, 1, 1]));
    g.applyMatrix4(m.compose(p, q, s));
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    c.set(part.color).multiplyScalar(part.glow || 1);
    const a = g.getAttribute('position'), n = g.getAttribute('normal');
    for (let i = 0; i < a.count; i++) {
      pos.push(a.getX(i), a.getY(i), a.getZ(i));
      nor.push(n.getX(i), n.getY(i), n.getZ(i));
      col.push(c.r, c.g, c.b);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeBoundingSphere();
  return geo;
}

/** Flat-shaded material that uses the merged vertex colours. */
export function partsMaterial() {
  return new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
}

/**
 * Marks an object (and its children) as casting the sun's shadow. Shadow
 * casters live on layer 1, which is what the sun's shadow camera renders.
 * @param {THREE.Object3D} obj
 * @param {boolean} [alsoVisible] false: casts a shadow but is never drawn itself
 */
export function castsShadow(obj, alsoVisible = true) {
  obj.traverse((o) => {
    o.castShadow = true;
    if (alsoVisible) o.layers.enable(1);
    else o.layers.set(1);
  });
}

/** Shorthand part makers. */
export const box = (/** @type {number} */ w, /** @type {number} */ h, /** @type {number} */ d) => new THREE.BoxGeometry(w, h, d);
export const cyl = (/** @type {number} */ rt, /** @type {number} */ rb, /** @type {number} */ h, seg = 6) => new THREE.CylinderGeometry(rt, rb, h, seg, 1);
export const cone = (/** @type {number} */ r, /** @type {number} */ h, seg = 6) => new THREE.ConeGeometry(r, h, seg, 1);
export const ball = (/** @type {number} */ r, w = 6, h = 4) => new THREE.SphereGeometry(r, w, h);

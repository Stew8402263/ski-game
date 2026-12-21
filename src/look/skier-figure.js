// The skier for the matched look: our own character (teal quilted jacket,
// orange bobble hat, navy trousers), with rounded, smoothly shaded shapes, a
// low crouch and arms held out with the poles trailing. Three meshes (body,
// head, skis) like today's skier, so createSkier() can animate it.
import * as THREE from 'three';
import { cyl, box, mergeParts } from '../world/look/parts.js';
import { createSkier } from '../skier/skier.js';

/**
 * @typedef {object} FigureSettings
 * @property {number} jacket @property {number} hat @property {number} pants
 * @property {number} gloves @property {number} skis colours
 * @property {number} crouchDeg how far the back tips forward, degrees
 * @property {number} armsOut how far the arms are held out (0..1)
 * @property {number} size overall size (1 = today's skier)
 */

/** The settings that shape the figure, in a fixed order (to spot changes). */
export const FIGURE_KEYS = /** @type {(keyof FigureSettings)[]} */ (['jacket', 'hat', 'pants', 'gloves', 'skis', 'crouchDeg', 'armsOut', 'size']);

const HIP = 0.72; // hip height, metres
const BACK = 0.62; // hip to neck

/** Outline of a quilted jacket: puffy rings, wider at the hem. Radius at height 0..1. */
function jacketShape() {
  /** @type {THREE.Vector2[]} */
  const line = [new THREE.Vector2(0.001, -0.04)];
  const steps = 16;
  for (let i = 0; i <= steps; i++) {
    const f = i / steps;
    const puff = 0.014 * Math.abs(Math.sin(f * Math.PI * 4));
    line.push(new THREE.Vector2(0.255 - 0.02 * f - 0.13 * f ** 4 + puff, f * BACK));
  }
  line.push(new THREE.Vector2(0.001, BACK + 0.05));
  return new THREE.LatheGeometry(line, 14);
}

/**
 * A rounded limb between two points.
 * @param {THREE.Vector3} a @param {THREE.Vector3} b @param {number} r radius
 * @param {number} color
 * @returns {import('../world/look/parts.js').Part}
 */
function limb(a, b, r, color) {
  const d = b.clone().sub(a), len = d.length();
  const geo = new THREE.CapsuleGeometry(r, len, 3, 8);
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  const mid = a.clone().add(b).multiplyScalar(0.5);
  return { geo, at: [mid.x, mid.y, mid.z], color };
}

/** @param {FigureSettings} F */
export function figureGeometry(F) {
  const v = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ z) => new THREE.Vector3(x, y, z);
  const tip = THREE.MathUtils.degToRad(F.crouchDeg);
  const hip = v(0, HIP, 0.16);
  // A point on the tipped-forward back: `up` metres from the hip, `x` to the side.
  const back = (/** @type {number} */ x, /** @type {number} */ up) => v(x, hip.y + Math.cos(tip) * up, hip.z - Math.sin(tip) * up);
  /** @type {import('../world/look/parts.js').Part[]} */
  const parts = [
    { geo: jacketShape(), at: [hip.x, hip.y, hip.z], rot: [-tip, 0, 0], scale: [1, 1, 0.78], color: F.jacket },
  ];
  for (const s of [-1, 1]) {
    const knee = v(s * 0.17, 0.42, -0.16), ankle = v(s * 0.15, 0.16, 0.02);
    const shoulder = back(s * 0.2, BACK * 0.84);
    const elbow = shoulder.clone().add(v(s * (0.1 + 0.18 * F.armsOut), -0.16, 0.12));
    const hand = elbow.clone().add(v(s * (0.02 + 0.14 * F.armsOut), -0.12, 0.2));
    const poleEnd = v(hand.x + s * 0.06, 0.08, hand.z + 0.72);
    parts.push(
      limb(v(s * 0.12, HIP, 0.16), knee, 0.1, F.pants),
      limb(knee, ankle, 0.085, F.pants),
      { geo: box(0.13, 0.15, 0.3), at: [s * 0.15, 0.11, -0.02], color: 0x2b2f3a },
      limb(shoulder, elbow, 0.082, F.jacket),
      limb(elbow, hand, 0.07, F.jacket),
      limb(hand, hand.clone().add(v(0, -0.02, 0.04)), 0.07, F.gloves),
      limb(hand, poleEnd, 0.012, 0x3a3f4c),
      { geo: cyl(0.05, 0.05, 0.02, 6), at: [poleEnd.x, poleEnd.y, poleEnd.z], color: F.gloves },
    );
  }
  const body = mergeParts(parts);

  const ball = (/** @type {number} */ r) => new THREE.SphereGeometry(r, 12, 8);
  const head = mergeParts([
    { geo: new THREE.TorusGeometry(0.11, 0.05, 6, 12), at: [0, -0.13, 0.04], rot: [Math.PI / 2 - tip * 0.6, 0, 0], color: F.gloves },
    { geo: ball(0.145), color: 0xd9a583 },
    { geo: ball(0.17), at: [0, 0.05, 0.03], rot: [-0.2, 0, 0], scale: [1, 0.86, 1], color: F.hat },
    { geo: new THREE.TorusGeometry(0.15, 0.032, 6, 14), at: [0, 0.03, 0.02], rot: [Math.PI / 2 - 0.2, 0, 0], color: 0xe8dcd0 },
    { geo: ball(0.065), at: [0, 0.22, 0], color: 0xe8dcd0 },
    { geo: box(0.24, 0.08, 0.08), at: [0, -0.02, -0.12], color: 0x2b2f3a },
  ]);

  /** @type {import('../world/look/parts.js').Part[]} */
  const skiParts = [];
  for (const x of [-0.15, 0.15]) {
    skiParts.push(
      { geo: box(0.1, 0.035, 1.5), at: [x, 0.02, -0.08], color: F.skis },
      { geo: box(0.1, 0.03, 0.22), at: [x, 0.06, -0.92], rot: [0.4, 0, 0], color: F.skis },
    );
  }
  const neck = back(0, BACK + 0.17);
  return { body, head, skis: mergeParts(skiParts), headAt: neck };
}

/**
 * The figure as meshes createSkier() can animate, rebuilt when its settings change.
 * @param {FigureSettings} F
 */
export function createFigure(F) {
  // "Transparent" only so it's drawn after the ski tracks: skis cover their own grooves.
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true });
  let g = figureGeometry(F);
  const body = new THREE.Mesh(g.body, mat), head = new THREE.Mesh(g.head, mat), skis = new THREE.Mesh(g.skis, mat);
  const keyOf = () => FIGURE_KEYS.map((k) => F[k]).join();
  let key = '';
  return {
    model: { body, head, skis, headAt: g.headAt },
    /** @param {THREE.Object3D} skierMesh the whole skier (scaled to size) */
    update(skierMesh) {
      const k = keyOf();
      if (k === key) return;
      key = k;
      g = figureGeometry(F);
      for (const [mesh, geo] of /** @type {const} */ ([[body, g.body], [head, g.head], [skis, g.skis]])) {
        mesh.geometry.dispose();
        mesh.geometry = geo;
      }
      head.parent?.position.copy(g.headAt);
      skierMesh.scale.setScalar(F.size);
    },
  };
}

/**
 * A skier with this figure, leaning into turns by the matched look's numbers.
 * @param {THREE.Scene} scene
 * @param {Parameters<typeof createSkier>[1]} world
 * @param {typeof import('../config/tuning.js').tuning} tuning
 */
export function createLookSkier(scene, world, tuning) {
  const F = tuning.lookSkier;
  const figure = createFigure(F);
  // The other skier settings are still read live from tuning.skier.
  const skierTuning = { ...tuning, skier: Object.create(tuning.skier, {
    maxLeanDeg: { get: () => F.maxLeanDeg }, leanFactor: { get: () => F.leanFactor },
  }) };
  const skier = createSkier(scene, world, skierTuning, figure.model);
  return {
    skier,
    /** Each frame: rebuilds the figure if a slider moved. */
    updateFigure() { figure.update(skier.mesh); },
  };
}

// The skier for the matched look: our own character (teal quilted jacket,
// orange bobble hat, navy trousers), with rounded, smoothly shaded shapes, a
// low crouch and arms held out with the poles trailing. Three meshes (body,
// head, skis), so createSkier() can animate it; the body bends at the hips,
// knees, shoulders and elbows with a handful of simple bones, still in one
// draw call. While the light comes from the sky (ibl/), the box goggles become
// a curved, mirrored visor and the colours glow a little more against the snow.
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

/**
 * The body's bones. Each part of the body follows exactly one of them. "0" is
 * the skier's left, "1" their right.
 */
export const BONES = /** @type {const} */ (['torso', 'arm0', 'arm1', 'fore0', 'fore1', 'thigh0', 'thigh1', 'shin0', 'shin1', 'feet']);
/** @typedef {typeof BONES[number]} BoneName */

/** Where the joints are when standing still, metres. @typedef {{ hip: THREE.Vector3, neck: THREE.Vector3, shoulder: THREE.Vector3[], elbow: THREE.Vector3[], legTop: THREE.Vector3[], knee: THREE.Vector3[], ankle: THREE.Vector3[] }} Joints */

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

/** Radians each way from straight ahead that the visor wraps round, and its top and bottom (radians from the head's top). */
const VISOR = { round: 1.2, top: 1.5, bottom: 2.02 };

/** A curved piece of the visor, facing forwards (-z). @param {number} r radius @param {number} grow how much further its edges go, radians */
const visorPart = (r, grow) => new THREE.SphereGeometry(r, 14, 4, Math.PI * 1.5 - VISOR.round - grow, 2 * (VISOR.round + grow),
  VISOR.top - grow, VISOR.bottom - VISOR.top + 2 * grow);

/**
 * @param {FigureSettings} F
 * @param {boolean} [visor] a mirrored visor instead of the plain goggles; its lens is marked by the `lens` attribute
 */
export function figureGeometry(F, visor = false) {
  const v = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ z) => new THREE.Vector3(x, y, z);
  const tip = THREE.MathUtils.degToRad(F.crouchDeg);
  const hip = v(0, HIP, 0.16);
  // A point on the tipped-forward back: `up` metres from the hip, `x` to the side.
  const back = (/** @type {number} */ x, /** @type {number} */ up) => v(x, hip.y + Math.cos(tip) * up, hip.z - Math.sin(tip) * up);
  /** @type {import('../world/look/parts.js').Part[]} */
  const parts = [
    { geo: jacketShape(), at: [hip.x, hip.y, hip.z], rot: [-tip, 0, 0], scale: [1, 1, 0.78], color: F.jacket },
  ];
  /** The bone each part follows. @type {BoneName[]} */
  const follows = ['torso'];
  /** @type {Joints} */
  const joints = { hip, neck: back(0, BACK + 0.17), shoulder: [], elbow: [], legTop: [], knee: [], ankle: [] };
  for (const s of [-1, 1]) {
    const knee = v(s * 0.17, 0.42, -0.16), ankle = v(s * 0.15, 0.16, 0.02);
    const shoulder = back(s * 0.2, BACK * 0.84);
    const elbow = shoulder.clone().add(v(s * (0.1 + 0.18 * F.armsOut), -0.16, 0.12));
    const hand = elbow.clone().add(v(s * (0.02 + 0.14 * F.armsOut), -0.12, 0.2));
    const poleEnd = v(hand.x + s * 0.06, 0.08, hand.z + 0.72);
    const n = s < 0 ? 0 : 1, legTop = v(s * 0.12, HIP, 0.16);
    joints.shoulder.push(shoulder); joints.elbow.push(elbow);
    joints.legTop.push(legTop); joints.knee.push(knee); joints.ankle.push(ankle);
    follows.push(`thigh${n}`, `shin${n}`, 'feet', `arm${n}`, `fore${n}`, `fore${n}`, `fore${n}`, `fore${n}`);
    parts.push(
      limb(legTop, knee, 0.1, F.pants),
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
  boneWeights(body, parts, follows);

  const ball = (/** @type {number} */ r) => new THREE.SphereGeometry(r, 12, 8);
  /** @type {import('../world/look/parts.js').Part[]} */
  const goggles = visor
    ? [{ geo: visorPart(0.166, 0.08), color: 0x2b2f3a }, { geo: visorPart(0.176, 0), color: 0x2b2f3a }]
    : [{ geo: box(0.24, 0.08, 0.08), at: [0, -0.02, -0.12], color: 0x2b2f3a }];
  const head = mergeParts([
    { geo: new THREE.TorusGeometry(0.11, 0.05, 6, 12), at: [0, -0.13, 0.04], rot: [Math.PI / 2 - tip * 0.6, 0, 0], color: F.gloves },
    { geo: ball(0.145), color: 0xd9a583 },
    { geo: ball(0.17), at: [0, 0.05, 0.03], rot: [-0.2, 0, 0], scale: [1, 0.86, 1], color: F.hat },
    { geo: new THREE.TorusGeometry(0.15, 0.032, 6, 14), at: [0, 0.03, 0.02], rot: [Math.PI / 2 - 0.2, 0, 0], color: 0xe8dcd0 },
    { geo: ball(0.065), at: [0, 0.22, 0], color: 0xe8dcd0 },
    ...goggles,
  ]);
  if (visor) {
    const all = head.getAttribute('position').count, lens = goggles[1].geo.index?.count ?? 0; // the lens comes last
    head.setAttribute('lens', new THREE.Float32BufferAttribute(new Float32Array(all).fill(1, all - lens), 1));
  }

  /** @type {import('../world/look/parts.js').Part[]} */
  const skiParts = [];
  for (const x of [-0.15, 0.15]) {
    skiParts.push(
      { geo: box(0.1, 0.035, 1.5), at: [x, 0.02, -0.08], color: F.skis },
      { geo: box(0.1, 0.03, 0.22), at: [x, 0.06, -0.92], rot: [0.4, 0, 0], color: F.skis },
    );
  }
  // One ski on its own, for when they come off in a crash.
  const loose = mergeParts(skiParts.slice(0, 2).map((p) => ({ ...p, at: /** @type {[number, number, number]} */ ([0, p.at?.[1] ?? 0, p.at?.[2] ?? 0]) })));
  return { body, head, skis: mergeParts(skiParts), loose, headAt: joints.neck, joints };
}

/**
 * Ties every corner of the merged body to its part's bone.
 * @param {THREE.BufferGeometry} geo @param {import('../world/look/parts.js').Part[]} parts @param {BoneName[]} follows
 */
function boneWeights(geo, parts, follows) {
  const n = geo.getAttribute('position').count, index = new Uint8Array(n * 4), weight = new Float32Array(n * 4);
  let k = 0;
  parts.forEach((part, i) => {
    const count = part.geo.index ? part.geo.index.count : part.geo.getAttribute('position').count; // as mergeParts lays them out
    for (let c = 0; c < count; c++, k++) { index[k * 4] = BONES.indexOf(follows[i]); weight[k * 4] = 1; }
  });
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4));
}

/** The bones, standing as the figure was built: arms hang from the torso, the rest is free. @param {Joints} j */
function makeBones(j) {
  const bones = /** @type {Record<BoneName, THREE.Bone>} */ ({});
  for (const name of BONES) bones[name] = new THREE.Bone();
  for (const n of /** @type {const} */ ([0, 1])) {
    bones.torso.add(bones[`arm${n}`]);
    bones[`arm${n}`].add(bones[`fore${n}`]);
  }
  restBones(bones, j);
  return bones;
}

/** Puts every bone back to standing. @param {Record<BoneName, THREE.Bone>} bones @param {Joints} j */
function restBones(bones, j) {
  for (const name of BONES) bones[name].quaternion.identity();
  bones.torso.position.copy(j.hip);
  bones.feet.position.set(0, 0, 0);
  for (const n of /** @type {const} */ ([0, 1])) {
    bones[`arm${n}`].position.copy(j.shoulder[n]).sub(j.hip);
    bones[`fore${n}`].position.copy(j.elbow[n]).sub(j.shoulder[n]);
    bones[`thigh${n}`].position.copy(j.legTop[n]);
    bones[`shin${n}`].position.copy(j.knee[n]);
  }
}

/**
 * Lets a skier material use the light from the sky, once `adopt` in
 * world-look.js hands it over: a little more soft light and, on the head,
 * the visor's reflection. Without it the material stays as three.js made it.
 * @param {THREE.MeshLambertMaterial} mat @param {boolean} head
 * @param {(ibl: import('./ibl/index.js').Ibl) => void} [got]
 */
function skyLit(mat, head, got) {
  mat.userData.useIbl = (/** @type {import('./ibl/index.js').Ibl} */ ibl) => {
    delete mat.userData.useIbl;
    got?.(ibl);
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, ibl.uniforms);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${ibl.glsl}\nuniform float uIblSkier;`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          if (uIblOn > 0.5) reflectedLight.indirectDiffuse *= uIblSkier;`);
      if (!head) return;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float lens; varying float vLens;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLens = lens;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          varying float vLens; uniform vec3 uIblSun, uIblSunLight, uIblGoggles, uIblLens;`)
        .replace('#include <opaque_fragment>', `if (uIblOn > 0.5 && vLens > 0.5) {
            vec3 toEye = normalize(vViewPosition);
            vec3 back = (vec4(reflect(-toEye, normal), 0.0) * viewMatrix).xyz;
            float edge = 1.0 - clamp(dot(normal, toEye), 0.0, 1.0);
            float shine = mix(uIblGoggles.x, 1.0, edge * edge * edge * edge * edge);
            outgoingLight = mix(outgoingLight, iblReflect(back, uIblGoggles.y) * mix(uIblLens, vec3(1.0), edge), shine);
            outgoingLight += uIblSunLight * uIblGoggles.z * pow(max(dot(back, uIblSun), 0.0), 220.0);
          }
          #include <opaque_fragment>`);
    };
    mat.customProgramCacheKey = () => (head ? 'look-skier-head' : 'look-skier');
    mat.needsUpdate = true;
  };
}

/**
 * The figure as meshes createSkier() can animate, rebuilt when its settings change.
 * @param {FigureSettings} F
 */
export function createFigure(F) {
  // "Transparent" only so it's drawn after the ski tracks: skis cover their own grooves.
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true });
  const headMat = mat.clone(), skiMat = mat.clone(); // their own: the head for the visor, the skis as they don't bend
  /** @type {import('./ibl/index.js').Ibl | null} */ let ibl = null;
  skyLit(mat, false);
  skyLit(skiMat, false);
  skyLit(headMat, true, (got) => { ibl = got; });
  let g = figureGeometry(F);
  const bones = makeBones(g.joints);
  const body = new THREE.SkinnedMesh(g.body, mat), head = new THREE.Mesh(g.head, headMat), skis = new THREE.Mesh(g.skis, skiMat);
  for (const name of BONES) if (!bones[name].parent) body.add(bones[name]);
  body.updateMatrixWorld(true);
  body.bind(new THREE.Skeleton(BONES.map((name) => bones[name])));
  body.frustumCulled = false; // it's always in the picture, and working out where a bending body ends takes longer
  body.customDepthMaterial = new THREE.MeshDepthMaterial(); // its own, so three.js doesn't swap shaders for its shadow
  const loose = new THREE.InstancedMesh(g.loose, skiMat.clone(), 2);
  skyLit(/** @type {THREE.MeshLambertMaterial} */ (loose.material), false);
  loose.frustumCulled = false;
  loose.visible = false;
  // The bones' little texture goes with the body's shape (three.js makes a new one when it's needed).
  const freeBones = () => body.geometry.addEventListener('dispose', () => body.skeleton.dispose());
  freeBones();
  const visor = () => ibl !== null && ibl.uniforms.uIblOn.value > 0.5;
  const keyOf = () => FIGURE_KEYS.map((k) => F[k]).join() + (visor() ? '|visor' : '');
  let key = '';
  return {
    model: { body, head, skis, loose, bones, joints: g.joints, headAt: g.headAt },
    /** @param {THREE.Object3D} skierMesh the whole skier (scaled to size) */
    update(skierMesh) {
      const k = keyOf();
      if (k === key) return;
      key = k;
      g = figureGeometry(F, visor());
      for (const [mesh, geo] of /** @type {[THREE.Mesh, THREE.BufferGeometry][]} */ ([[body, g.body], [head, g.head], [skis, g.skis], [loose, g.loose]])) {
        mesh.geometry.dispose();
        mesh.geometry = geo;
      }
      // The joints moved: tie the bones to the new figure (createSkier reads the same `joints`).
      for (const k of /** @type {(keyof Joints)[]} */ (Object.keys(g.joints))) this.model.joints[k] = /** @type {any} */ (g.joints[k]);
      this.model.headAt.copy(g.headAt);
      restBones(bones, g.joints);
      body.updateMatrixWorld(true);
      body.skeleton.calculateInverses();
      body.bind(body.skeleton, body.matrixWorld);
      freeBones();
      skierMesh.scale.setScalar(F.size);
    },
  };
}

/**
 * A skier with this figure.
 * @param {THREE.Scene} scene
 * @param {Parameters<typeof createSkier>[1]} world
 * @param {typeof import('../config/tuning.js').tuning} tuning
 */
export function createLookSkier(scene, world, tuning) {
  const F = tuning.lookSkier;
  const figure = createFigure(F);
  const skier = createSkier(scene, world, tuning, figure.model);
  return {
    skier,
    /** Each frame: rebuilds the figure if a slider moved. */
    updateFigure() { figure.update(skier.mesh); },
  };
}

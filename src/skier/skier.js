// The skier: physics state plus a simple model (capsule body and two skis)
// that leans into turns, twists the skis when braking, flies off jumps,
// wobbles after a Sketchy landing, tumbles in a crash and tips over after an
// edge catch. Drawing blends between the last two physics steps.
import * as THREE from 'three';
import { createSkierState, stepSkier, noInput } from './physics.js';

/** @typedef {typeof import('../config/tuning.js').tuning} Tuning */

const START_DISTANCE = 5;

/**
 * @param {THREE.Scene} scene
 * @param {import('../world/slope.js').Slope} slope
 * @param {Tuning} tuning
 */
export function createSkier(scene, slope, tuning) {
  const t = tuning.skier;
  const mesh = new THREE.Group();
  const tumble = new THREE.Group(); // cartwheels in a crash
  mesh.add(tumble);
  const lean = new THREE.Group(); // tilts the body and skis into turns
  tumble.add(lean);
  const body = new THREE.Mesh(
    new THREE.CapsuleGeometry(t.radius, t.bodyLength, 4, 12),
    new THREE.MeshLambertMaterial({ color: 0xe53935 }),
  );
  body.position.y = t.bodyLength / 2 + t.radius + 0.05;
  lean.add(body);
  const skis = new THREE.Group();
  const skiGeo = new THREE.BoxGeometry(0.11, 0.04, 1.7);
  const skiMat = new THREE.MeshLambertMaterial({ color: 0x1e3a5f });
  for (const x of [-0.14, 0.14]) {
    const ski = new THREE.Mesh(skiGeo, skiMat);
    ski.position.set(x, 0.03, -0.1);
    skis.add(ski);
  }
  lean.add(skis);
  scene.add(mesh);
  // A soft round shadow on the snow under the skier, so you can see how high you fly.
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: 0x24345a, transparent: true, opacity: t.shadowOpacity, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }),
  );
  scene.add(shadow);
  const shadowUp = new THREE.Vector3(0, 1, 0);
  const shadowN = { x: 0, y: 1, z: 0 };

  const input = noInput();
  let state = createSkierState(slope.shape, 0, -START_DISTANCE, tuning.speed.restartSpeed);
  const prev = { x: state.x, y: state.y, z: state.z, heading: state.heading, ux: 0, uy: 1, uz: 0 };
  let leanAngle = 0;
  let fallTilt = 0;
  let spin = 0;
  let clock = 0;

  function backToTop() {
    state = createSkierState(slope.shape, 0, -START_DISTANCE, tuning.speed.restartSpeed);
    settle();
  }

  function savePrev() {
    prev.x = state.x; prev.y = state.y; prev.z = state.z; prev.heading = state.heading;
    prev.ux = state.ux; prev.uy = state.uy; prev.uz = state.uz;
  }

  /** No blending from the old spot, and no leftover lean or tumble. */
  function settle() {
    savePrev();
    leanAngle = 0;
    fallTilt = state.fallTimer > 0 ? Math.PI / 2 : 0;
    spin = 0;
  }

  /**
   * Shows the skier exactly as a saved snapshot (Rewind). Physics carries on from here.
   * @param {import('./physics.js').SkierState} snap
   * @param {boolean} [jump] true to cut straight there; false glides from the last pose
   */
  function restore(snap, jump = false) {
    savePrev();
    Object.assign(state, snap);
    state.landed = null;
    state.edgeCaught = false;
    if (jump) settle();
  }

  /**
   * One physics step with the given controls.
   * @param {number} dt
   * @param {import('./physics.js').SkierInput} controls
   */
  function step(dt, controls) {
    savePrev();
    Object.assign(input, controls);
    stepSkier(state, input, slope.shape, tuning, dt);
    const s = -state.z;
    if (s > slope.shape.length - 8 || s < -40) backToTop();
    // Never wander off the edge of the snow.
    const limit = slope.shape.halfExtent - 4;
    if (Math.abs(state.x) > limit) {
      state.x = Math.sign(state.x) * limit;
      state.vx = 0;
    }
  }

  const up = new THREE.Vector3();
  const fwd = new THREE.Vector3();
  const side = new THREE.Vector3();
  const basis = new THREE.Matrix4();
  const n = { x: 0, y: 1, z: 0 };

  /**
   * Places the model between the last two physics steps.
   * @param {number} alpha 0..1
   * @param {number} frameTime seconds
   */
  function render(alpha, frameTime) {
    const x = prev.x + (state.x - prev.x) * alpha;
    const z = prev.z + (state.z - prev.z) * alpha;
    let dh = state.heading - prev.heading;
    dh = Math.atan2(Math.sin(dh), Math.cos(dh));
    const heading = prev.heading + dh * alpha;
    mesh.position.set(x, prev.y + (state.y - prev.y) * alpha, z);

    // Stand on the snow (or fly tilted like it), facing along the skis.
    if (state.airborne || prev.uy !== state.uy) {
      up.set(prev.ux + (state.ux - prev.ux) * alpha, prev.uy + (state.uy - prev.uy) * alpha,
        prev.uz + (state.uz - prev.uz) * alpha).normalize();
    } else {
      slope.shape.normalAt(x, z, n);
      up.set(n.x, n.y, n.z);
    }
    fwd.set(Math.sin(heading), 0, -Math.cos(heading));
    fwd.addScaledVector(up, -fwd.dot(up)).normalize();
    side.crossVectors(fwd, up).normalize();
    // Three.js models face -z; columns are the model's x, y, z axes.
    basis.makeBasis(side, up, fwd.clone().negate());
    mesh.quaternion.setFromRotationMatrix(basis);

    // Lean into turns (by sideways pull = speed × turn rate) and tip over when fallen.
    const k = 1 - Math.exp(-t.leanRate * frameTime);
    const maxLean = THREE.MathUtils.degToRad(t.maxLeanDeg);
    const wantLean = THREE.MathUtils.clamp(-state.turnRate * state.speed * t.leanFactor, -maxLean, maxLean);
    leanAngle += (wantLean - leanAngle) * k;
    fallTilt += ((state.fallTimer > 0 ? Math.PI / 2 : 0) - fallTilt) * k;
    // Sketchy landing: rock side to side, fading out.
    clock += frameTime;
    let wobble = 0;
    if (state.wobble > 0 && tuning.landing.wobbleTime > 0) {
      wobble = THREE.MathUtils.degToRad(t.wobbleDeg) * (state.wobble / tuning.landing.wobbleTime) *
        Math.sin(clock * t.wobbleRate * Math.PI * 2);
    }
    lean.rotation.z = leanAngle + fallTilt + wobble;
    // Crash: cartwheel forward with the speed, then settle back to a whole turn.
    if (state.crashed && state.fallTimer > 0 && state.speed > 1) {
      spin += state.speed * t.tumbleSpin * Math.PI * 2 * frameTime;
    } else {
      const rest = Math.round(spin / (Math.PI * 2)) * Math.PI * 2;
      spin += (rest - spin) * k;
      if (Math.abs(rest - spin) < 1e-3) spin = 0;
    }
    tumble.position.y = Math.abs(Math.sin(spin / 2)) * t.bodyLength * 0.5;
    tumble.rotation.x = -spin;

    // Shadow: on the snow below, fading and shrinking the higher you fly.
    const ground = slope.shape.heightAt(x, z);
    const height = Math.max(0, mesh.position.y - ground);
    const fade = 1 / (1 + height * t.shadowFade);
    slope.shape.normalAt(x, z, shadowN);
    shadow.position.set(x, ground + 0.02, z);
    shadow.quaternion.setFromUnitVectors(shadowUp, up.set(shadowN.x, shadowN.y, shadowN.z));
    shadow.scale.setScalar(t.shadowSize * (0.6 + 0.4 * fade));
    /** @type {THREE.MeshBasicMaterial} */ (shadow.material).opacity = t.shadowOpacity * fade;
    skis.rotation.y = -state.brake * THREE.MathUtils.degToRad(t.brakeTwistDeg) * Math.sign(state.turnRate || 1);
  }

  return {
    get state() { return state; },
    mesh,
    step,
    render,
    backToTop,
    restore,
  };
}

// The skier: physics state plus a simple model (capsule body and two skis)
// that leans into turns, twists the skis when braking, and tips over after
// an edge catch. Drawing blends between the last two physics steps.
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
  const lean = new THREE.Group(); // tilts the body and skis into turns
  mesh.add(lean);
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

  const input = noInput();
  let state = createSkierState(slope.shape, 0, -START_DISTANCE, tuning.speed.restartSpeed);
  const prev = { x: state.x, y: state.y, z: state.z, heading: state.heading };
  let leanAngle = 0;
  let fallTilt = 0;

  function backToTop() {
    state = createSkierState(slope.shape, 0, -START_DISTANCE, tuning.speed.restartSpeed);
    savePrev();
  }

  function savePrev() {
    prev.x = state.x; prev.y = state.y; prev.z = state.z; prev.heading = state.heading;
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
    mesh.position.set(x, slope.shape.heightAt(x, z), z);

    // Stand on the snow, facing along the skis.
    slope.shape.normalAt(x, z, n);
    up.set(n.x, n.y, n.z);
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
    lean.rotation.z = leanAngle + fallTilt;
    skis.rotation.y = -state.brake * THREE.MathUtils.degToRad(t.brakeTwistDeg) * Math.sign(state.turnRate || 1);
  }

  return {
    get state() { return state; },
    mesh,
    step,
    render,
    backToTop,
  };
}

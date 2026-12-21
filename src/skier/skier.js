// The skier: physics state plus a simple model (capsule body and two skis)
// that leans into turns, twists the skis when braking, flies off jumps,
// wobbles after a Sketchy landing, tumbles in a crash and tips over after an
// edge catch. Drawing blends between the last two physics steps.
import * as THREE from 'three';
import { createSkierState, stepSkier, noInput } from './physics.js';

/** @typedef {typeof import('../config/tuning.js').tuning} Tuning */


/** @param {number} v 0..1 */
const smoothstep = (v) => v * v * (3 - 2 * v);

/**
 * @param {THREE.Scene} scene
 * @param {{ shape: import('../world/slope.js').WorldShape, start: { x: number, z: number, heading: number }, keepInside: (s: import('./physics.js').SkierState) => boolean }} slope
 *   the world (test slope or Snowbird)
 * @param {Tuning} tuning
 */
export function createSkier(scene, slope, tuning) {
  const t = tuning.skier;
  const mesh = new THREE.Group();
  const turn = new THREE.Group(); // swings round when switching back to forwards
  mesh.add(turn);
  const tumble = new THREE.Group(); // cartwheels in a crash
  turn.add(tumble);
  const lean = new THREE.Group(); // tilts the body and skis into turns
  tumble.add(lean);
  const body = new THREE.Mesh(
    new THREE.CapsuleGeometry(t.radius, t.bodyLength, 4, 12),
    new THREE.MeshLambertMaterial({ color: 0xe53935 }),
  );
  body.position.y = t.bodyLength / 2 + t.radius + 0.05;
  lean.add(body);
  // Head with goggles, so you can see which way the skier faces (and looks
  // over their shoulder riding switch).
  const head = new THREE.Group();
  head.position.y = t.bodyLength + t.radius * 2 + 0.12;
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 8), new THREE.MeshLambertMaterial({ color: 0x1d3557 }));
  head.add(skull);
  const goggles = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.08), new THREE.MeshLambertMaterial({ color: 0xffb703 }));
  goggles.position.set(0, 0.02, -0.15);
  head.add(goggles);
  lean.add(head);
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
  let state = startState();
  function startState() {
    const st = createSkierState(slope.shape, slope.start.x, slope.start.z, tuning.speed.restartSpeed);
    st.heading = slope.start.heading;
    return st;
  }
  const prev = { x: state.x, y: state.y, z: state.z, heading: state.heading, ux: 0, uy: 1, uz: 0, airborne: false };
  const prevQ = new THREE.Quaternion();
  const nowQ = new THREE.Quaternion();
  let headTurn = 0;
  let shiftyAngle = 0;
  let pressTilt = 0;
  let leanAngle = 0;
  let fallTilt = 0;
  let spin = 0;
  let clock = 0;

  function backToTop() {
    state = startState();
    settle();
  }

  function savePrev() {
    prev.x = state.x; prev.y = state.y; prev.z = state.z; prev.heading = state.heading;
    prev.ux = state.ux; prev.uy = state.uy; prev.uz = state.uz;
    prev.airborne = state.airborne;
    prevQ.set(state.qx, state.qy, state.qz, state.qw);
  }

  /** No blending from the old spot, and no leftover lean or tumble. */
  function settle() {
    savePrev();
    leanAngle = 0;
    fallTilt = state.fallTimer > 0 ? Math.PI / 2 : 0;
    spin = 0;
    headTurn = state.switch ? THREE.MathUtils.degToRad(t.headTurnDeg) : 0;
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
    if (slope.keepInside(state)) backToTop();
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
    if (state.airborne && prev.airborne) {
      // Flying: the full 3D orientation, so flips, rolls and corks show.
      nowQ.set(state.qx, state.qy, state.qz, state.qw);
      mesh.quaternion.slerpQuaternions(prevQ, nowQ, alpha);
    } else {
      basis.makeBasis(side, up, fwd.clone().negate());
      mesh.quaternion.setFromRotationMatrix(basis);
    }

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
    // On a rail or box: lean with your balance.
    const railLean = state.rail >= 0 ? state.railBalance * THREE.MathUtils.degToRad(tuning.rails.leanDeg) : 0;
    lean.rotation.z = leanAngle + fallTilt + wobble - railLean;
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
    // Switch: look back over the shoulder. Shifty: twist the skis. Press: tip the skis.
    const kt = tuning.tricks;
    headTurn += ((state.switch ? THREE.MathUtils.degToRad(t.headTurnDeg) : 0) - headTurn) * k;
    head.rotation.y = headTurn;
    shiftyAngle += ((state.shifty > 0 ? THREE.MathUtils.degToRad(kt.shiftyDeg) : 0) - shiftyAngle) * k;
    pressTilt += ((state.press > 0 ? THREE.MathUtils.degToRad(t.pressTiltDeg) : 0) - pressTilt) * k;
    lean.rotation.x = pressTilt;
    // Switching back to forwards: swing round from facing backwards.
    const sb = kt.switchBackTime > 0 ? Math.min(1, state.switchBack / kt.switchBackTime) : 1;
    turn.rotation.y = Math.PI * (1 - smoothstep(sb));
    skis.rotation.y = shiftyAngle - state.brake * THREE.MathUtils.degToRad(t.brakeTwistDeg) * Math.sign(state.turnRate || 1);
  }

  /**
   * Puts the skier standing at a new spot (lift exits, the piste map).
   * @param {number} x @param {number} z @param {number} heading
   */
  function teleport(x, z, heading) {
    state = createSkierState(slope.shape, x, z, 0);
    state.heading = heading;
    settle();
  }

  /**
   * Hangs the skier at a point (riding a lift), with no physics.
   * @param {number} x @param {number} y @param {number} z @param {number} heading
   */
  function hang(x, y, z, heading) {
    savePrev();
    state.x = x; state.y = y; state.z = z;
    state.vx = 0; state.vy = 0; state.vz = 0; state.speed = 0;
    state.heading = heading;
    state.airborne = false;
    state.landed = null;
  }

  return {
    get state() { return state; },
    teleport,
    hang,
    mesh,
    step,
    render,
    backToTop,
    restore,
  };
}

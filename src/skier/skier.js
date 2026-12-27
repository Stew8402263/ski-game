// The skier: physics state plus the figure (look/skier-figure.js). Drawing
// blends between the last two physics steps, turning included, so it moves
// evenly at any frame rate. Anything that has to happen at once in the
// physics (touching down a little crooked, getting up after a crash) is
// eased out here, and body.js bends the figure to match the skiing.
import * as THREE from 'three';
import { createSkierState } from '../motion/state.js';
import { stepSkier } from '../motion/step.js';
import { noInput } from '../motion/input.js';
import { castsShadow } from '../world/look/parts.js';
import { createBody } from './body.js';
import { createSpring, pullOn, skiAngle, clamp, ramp } from './body-math.js';
import { createGroundShadow } from './ground-shadow.js';
import { createLooseSkis } from './loose-skis.js';

/** @typedef {typeof import('../config/tuning.js').tuning} Tuning */
/** @typedef {import('../motion/state.js').SkierState} SkierState */

/** A turn bigger than this in one step (radians) is a jolt, not a spin: it's eased out over the next moments. */
const JOLT = 0.17;
/** A sideways or upward shift bigger than this in one step (metres, beyond what the speed explains) is eased out too. */
const SHIFT = 0.06;
/** The most sideways pull believed in one step (m/s²): more is a knock, not a turn. */
const MOST_PULL = 45;
/** How quickly the step-by-step pull is averaged (per second). */
const PULL_RATE = 25;
/** How quickly the turning point moves up to the hips after take-off and back down on landing, and how quickly the slope below is followed (per second). */
const FLOAT_RATE = 14, UNDER_RATE = 5;

/**
 * @param {THREE.Scene} scene
 * @param {{ shape: import('../world/slope.js').WorldShape, start: { x: number, z: number, heading: number }, keepInside: (s: SkierState) => boolean }} slope
 *   the world (test slope or the mountain)
 * @param {Tuning} tuning
 * @param {ReturnType<typeof import('../look/skier-figure.js').createFigure>['model']} model the figure; `headAt` is where the head turns
 */
export function createSkier(scene, slope, tuning, model) {
  const t = tuning.body;
  const mesh = new THREE.Group(); // at the skis, turned like them
  const pivot = new THREE.Group(); // in the air the body turns about its middle, not its feet
  const turn = new THREE.Group(); // swings round when switching back to forwards
  const lean = new THREE.Group(); // tilts the body and skis into turns
  const head = new THREE.Group(), skis = new THREE.Group();
  mesh.add(pivot);
  pivot.add(turn);
  turn.add(lean);
  head.position.copy(model.headAt);
  head.add(model.head);
  skis.add(model.skis);
  lean.add(model.body, head, skis);
  castsShadow(mesh);
  castsShadow(model.loose);
  scene.add(mesh);
  const body = createBody(model, lean, head, skis, tuning);
  const shadow = createGroundShadow(scene, slope, t);
  const loose = createLooseSkis(scene, model.loose, slope, tuning);

  const input = noInput();
  let state = startState();
  function startState() {
    const st = createSkierState(slope.shape, slope.start.x, slope.start.z, tuning.sim.startSpeed);
    st.heading = slope.start.heading;
    return st;
  }
  const prev = { x: 0, y: 0, z: 0 };
  const was = { x: 0, y: 0, z: 0 }; // velocity before the last step
  const prevQ = new THREE.Quaternion(), nowQ = new THREE.Quaternion(), drawnQ = new THREE.Quaternion();
  /** What's left of a jolt, easing out: `jolt` turned by `left` of its size. */
  const jolt = new THREE.Quaternion(), none = new THREE.Quaternion(), left = createSpring();
  /** What's left of a shift, easing out: `shift` by `back` of its size. */
  const shift = new THREE.Vector3(), step3 = new THREE.Vector3(), back = createSpring();
  const pull = { right: 0, forward: 0 }, stepPull = { right: 0, forward: 0 };
  /** How much the body turns about its middle: `float` 0 on the snow, 1 flying. `fallen` 1 while crashed, when the physics itself swings the feet round the middle. */
  const float = createSpring(), fallen = createSpring();
  /** How far above the feet that middle is in a crash, metres. */
  const crashMiddle = () => /** @type {{ pivot?: number }} */ (tuning.fall).pivot ?? 0.5;
  let nextPush = 0;

  const up = new THREE.Vector3(), fwd = new THREE.Vector3(), side = new THREE.Vector3(), basis = new THREE.Matrix4();
  const q = new THREE.Quaternion(), n = { x: 0, y: 1, z: 0 };
  /** `under`: up from the slope below, smoothed. `swing`: from the drawn spot to the feet in a crash. */
  const middle = new THREE.Vector3(), under = new THREE.Vector3(0, 1, 0), swing = new THREE.Vector3();

  /** Which way the body is turned at a state. @param {SkierState} s @param {THREE.Quaternion} out */
  function facing(s, out) {
    // Flying, tumbling or on a rail: the full 3D orientation, so flips, rolls and corks show.
    if (s.airborne || s.crashed || s.rail >= 0) return out.set(s.qx, s.qy, s.qz, s.qw);
    // On the snow: standing up from it, along the skis.
    up.set(s.ux, s.uy, s.uz).normalize();
    fwd.set(Math.sin(s.heading), 0, -Math.cos(s.heading));
    fwd.addScaledVector(up, -fwd.dot(up)).normalize();
    side.crossVectors(fwd, up).normalize();
    return out.setFromRotationMatrix(basis.makeBasis(side, up, fwd.negate())); // columns are the model's x, y, z axes; it faces -z
  }

  function savePrev() {
    prev.x = state.x; prev.y = state.y; prev.z = state.z;
    was.x = state.vx; was.y = state.vy; was.z = state.vz;
    facing(state, prevQ);
  }

  /** No blending from the old spot, and nothing left of a jolt. */
  function cutHere() {
    savePrev();
    nowQ.copy(prevQ);
    left.snap(0);
    back.snap(0);
    float.snap(state.airborne ? 1 : 0);
    fallen.snap(state.crashed ? 1 : 0);
    slope.shape.normalAt(state.x, state.z, n);
    under.set(n.x, n.y, n.z);
  }

  /** Standing still in a new place. */
  function settle() {
    cutHere();
    pull.right = pull.forward = 0;
    loose.hide();
    body.settle(state.y, state.switch);
  }

  function backToTop() {
    state = startState();
    settle();
  }

  /** Eases out a turn that happened all at once in the last step. */
  function smoothJolt() {
    if (prevQ.angleTo(nowQ) < JOLT) return;
    // What's drawn now stays put, and slides onto the new facing over the next moments.
    if (left.value > 0.001) prevQ.premultiply(q.slerpQuaternions(none, jolt, left.value));
    jolt.copy(prevQ).multiply(q.copy(nowQ).invert());
    left.snap(1);
    prevQ.copy(nowQ);
  }

  /** Eases out a move that happened all at once in the last step (knocked off a rail, caught by one). @param {number} dt */
  function smoothShift(dt) {
    // What neither the speed before nor the speed after explains.
    const mx = state.x - prev.x, my = state.y - prev.y, mz = state.z - prev.z;
    step3.set(mx - was.x * dt, my - was.y * dt, mz - was.z * dt);
    const after = Math.hypot(mx - state.vx * dt, my - state.vy * dt, mz - state.vz * dt);
    if (after < step3.length()) step3.set(mx - state.vx * dt, my - state.vy * dt, mz - state.vz * dt);
    if (step3.length() < SHIFT) return;
    shift.multiplyScalar(back.value).sub(step3);
    back.snap(1);
    prev.x += step3.x; prev.y += step3.y; prev.z += step3.z;
  }

  /**
   * Shows the skier exactly as a saved snapshot (Rewind). Physics carries on from here.
   * @param {SkierState} snap
   * @param {boolean} [jump] true to cut straight there; false glides from the last pose
   */
  function restore(snap, jump = false) {
    savePrev();
    Object.assign(state, snap);
    state.landed = null;
    state.crash = null;
    state.takeoff = null;
    if (jump) cutHere();
    else facing(state, nowQ);
    pull.right = state.turnRate * state.speed * (state.switch ? -1 : 1);
    pull.forward = 0;
    if (!state.skisOff) loose.hide();
  }

  /**
   * One physics step with the given controls.
   * @param {number} dt
   * @param {import('../motion/input.js').SkierInput} controls
   */
  function step(dt, controls) {
    savePrev();
    const wasAir = state.airborne, wasSwitch = state.switch, wasSnow = !wasAir && !state.crashed && state.rail < 0, wasOff = state.skisOff;
    Object.assign(input, controls);
    stepSkier(state, input, slope.shape, tuning, dt);
    if (slope.keepInside(state)) { backToTop(); return; }

    facing(state, nowQ);
    // Pulling down in switch flips the skis round at once; the figure swings round by itself (`turn`).
    if (wasSwitch && !state.switch && state.switchBack < dt * 0.5) prevQ.copy(nowQ);
    else smoothJolt();

    smoothShift(dt);

    // What the skier leans against.
    const snow = !state.airborne && !state.crashed && state.rail < 0;
    if (snow && wasSnow && !state.bump) pullOn(was, state, tuning.sim.gravity, dt, stepPull);
    else if (!snow) stepPull.right = stepPull.forward = 0;
    // Gently, down to nothing when hardly moving.
    const k = 1 - Math.exp(-PULL_RATE * dt), moving = ramp(0.3, 3, state.speed);
    pull.right += (clamp(stepPull.right, -MOST_PULL, MOST_PULL) * moving - pull.right) * k;
    pull.forward += (clamp(stepPull.forward, -MOST_PULL, MOST_PULL) * moving - pull.forward) * k;

    if (wasAir && snow) body.land(state.landed ? state.landed.impact : Math.max(0, -(was.x * state.nx + was.y * state.ny + was.z * state.nz)));
    if (state.takeoff?.jumped) body.pop();
    if (state.skisOff && !wasOff) loose.launch(state);
    if (input.push > 0 && snow) {
      nextPush = input.lHeld !== input.rHeld ? (input.rHeld ? 1 : 0) : 1 - nextPush;
      body.push(nextPush ? 1 : 0);
    }
  }

  /**
   * Places the model between the last two physics steps.
   * @param {number} alpha 0..1
   * @param {number} frameTime seconds
   */
  function render(alpha, frameTime) {
    const x = prev.x + (state.x - prev.x) * alpha, y = prev.y + (state.y - prev.y) * alpha, z = prev.z + (state.z - prev.z) * alpha;
    drawnQ.slerpQuaternions(prevQ, nowQ, alpha);
    up.set(0, 1, 0).applyQuaternion(drawnQ);
    if (left.value > 0.0005) {
      drawnQ.premultiply(q.slerpQuaternions(none, jolt, left.value));
      left.update(0, t.settleRate, 1, frameTime);
    }
    mesh.quaternion.copy(drawnQ);

    // Flips turn about the hips, which fly on evenly under the feet's path. In
    // a tumble the feet circle the body's middle, so the figure is placed (and
    // the camera and the spray follow) by the middle instead.
    const flying = float.update(state.airborne ? 1 : 0, FLOAT_RATE, 1, frameTime);
    const down = fallen.update(state.crashed ? 1 : 0, FLOAT_RATE, 1, frameTime);
    if (flying > 0.001 || down > 0.001) {
      if (state.airborne) slope.shape.normalAt(x, z, n);
      else { n.x = state.nx; n.y = state.ny; n.z = state.nz; }
      under.lerp(middle.set(n.x, n.y, n.z), 1 - Math.exp(-UNDER_RATE * frameTime)).normalize();
      swing.subVectors(up, under).multiplyScalar(crashMiddle() * down);
      middle.copy(under).sub(up.set(0, 1, 0).applyQuaternion(drawnQ)).multiplyScalar(t.middleHeight * flying);
      pivot.position.copy(middle.sub(swing)).applyQuaternion(q.copy(drawnQ).invert());
    } else {
      swing.set(0, 0, 0);
      pivot.position.set(0, 0, 0);
      under.set(state.nx, state.ny, state.nz);
    }
    mesh.position.set(x, y, z).add(swing);
    if (back.value > 0.0005) {
      mesh.position.addScaledVector(shift, back.value);
      back.update(0, t.settleRate, 1, frameTime);
    }
    const at = mesh.position, ground = slope.shape.heightAt(at.x, at.z), height = Math.max(0, at.y - ground);
    // Switching back to forwards: swing round from facing backwards.
    turn.rotation.y = Math.PI * (1 - ramp(0, tuning.rotate.switchBackTime, state.switchBack));

    body.update(state, pull, state.airborne || state.crashed ? 0 : skiAngle(state.vx, state.vz, state.heading, state.switch), at.y, height, frameTime);
    skis.visible = !state.skisOff;
    loose.update(state, skis, frameTime);
    shadow.update(at.x, at.z, ground, height);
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
    facing(state, nowQ);
    pull.right = pull.forward = 0;
  }

  settle();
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

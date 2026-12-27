// Moves the skier's body: leans into turns by the real sideways pull, folds
// the knees over bumps and on landing, and eases the back and arms into the
// pose for the moment (body-math.js picks it). It only bends the figure's
// bones; where the skier is and which way they face comes from skier.js.
import * as THREE from 'three';
import {
  createSpring, kickFor, squashDepth, leanFor, kneeAt, poseFor, standing, clamp, clamp01, ramp,
} from './body-math.js';
import { createTracker } from '../camera/framing.js';

/** @typedef {typeof import('../config/tuning.js').tuning} Tuning */

const DEG = Math.PI / 180;
/** Seconds one pole push takes to see. */
const PUSH_TIME = 0.5;
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);

/** @typedef {ReturnType<typeof import('../look/skier-figure.js').createFigure>['model']} Model */

/**
 * @param {Model} model
 * @param {THREE.Group} lean tilts everything into turns, about the feet
 * @param {THREE.Group} head @param {THREE.Group} skis
 * @param {Tuning} tuning
 */
export function createBody(model, lean, head, skis, tuning) {
  const t = tuning.body, { bones, joints } = model;
  const spring = {
    lean: createSpring(), brace: createSpring(), squash: createSpring(), brake: createSpring(), shifty: createSpring(),
    look: createSpring(), press: createSpring(), angle: createSpring(),
    crouch: createSpring(), fold: createSpring(), twist: createSpring(), out: createSpring(), reach: createSpring(), bend: createSpring(),
  };
  const pose = standing();
  const now = { angle: 0, pull: 0, brake: 0, height: 0 };
  const bump = createTracker();
  /** Seconds since each arm's last pole push. */
  const pushed = [PUSH_TIME, PUSH_TIME];
  let brakeSide = 1;

  const hip = new THREE.Vector3(), v = new THREE.Vector3(), w = new THREE.Vector3(), knee = new THREE.Vector3();
  const top = new THREE.Vector3(), ankle = new THREE.Vector3(), pole = new THREE.Vector3();
  const q = new THREE.Quaternion();

  /** Points a bone built along `from` along `to`. @param {THREE.Bone} bone @param {THREE.Vector3} from @param {THREE.Vector3} to neither needs to be one long */
  function point(bone, from, to) { bone.quaternion.setFromUnitVectors(from.normalize(), to.normalize()); }

  /** @param {number} drop hips lowered, metres @param {number} turned the skis turned under the body, radians */
  function bendLegs(drop, turned) {
    for (const n of /** @type {const} */ ([0, 1])) {
      top.copy(joints.legTop[n]).sub(joints.hip).applyAxisAngle(Y, turned * 0.5).add(hip);
      // Folded up tight, the seat stays inside the jacket.
      top.z -= Math.max(0, drop) * 0.7;
      ankle.copy(joints.ankle[n]).applyAxisAngle(Y, turned);
      const thigh = v.subVectors(joints.knee[n], joints.legTop[n]).length(), shin = w.subVectors(joints.ankle[n], joints.knee[n]).length();
      // Knees point along the skis, a little up and apart as they fold.
      pole.set((n ? 1 : -1) * (0.1 + 0.5 * Math.max(0, drop)), 0.45, -1).applyAxisAngle(Y, turned * 0.8);
      if (Math.abs(drop) < 1e-5 && Math.abs(turned) < 1e-5) knee.copy(joints.knee[n]); // exactly as built
      else kneeAt(top, ankle, thigh, shin, pole, knee);
      bones[`thigh${n}`].position.copy(top);
      point(bones[`thigh${n}`], v, w.subVectors(knee, top));
      bones[`shin${n}`].position.copy(knee);
      point(bones[`shin${n}`], v.subVectors(joints.ankle[n], joints.knee[n]), w.subVectors(ankle, knee));
    }
    bones.feet.quaternion.setFromAxisAngle(Y, turned);
  }

  return {
    /** Knees fold for a landing. @param {number} impact speed straight into the slope, m/s */
    land(impact) { spring.squash.kick(kickFor(squashDepth(impact, t), t.springRate, t.springDamping)); },
    /** Legs push off for a jump. */
    pop() { spring.squash.kick(-kickFor(0.12, t.springRate, t.springDamping)); },
    /** One arm swings a pole. @param {0 | 1} side 0 = left */
    push(side) { pushed[side] = 0; },
    /** Straight to standing (start, teleport). @param {number} height @param {boolean} backwards */
    settle(height, backwards) {
      for (const s of Object.values(spring)) s.snap(0);
      spring.look.snap(backwards ? t.headTurnDeg * DEG : 0);
      pushed[0] = pushed[1] = PUSH_TIME;
      bump.snap(height);
    },
    /**
     * @param {import('../motion/state.js').SkierState} s
     * @param {{ right: number, forward: number }} pull what the skier leans against, m/s²
     * @param {number} angle the skis' angle to the travel, radians
     * @param {number} at the skis' height, metres (as drawn)
     * @param {number} height metres above the snow
     * @param {number} dt seconds
     */
    update(s, pull, angle, at, height, dt) {
      const air = s.airborne || s.crashed;
      const rate = t.poseRate;
      // Leaning: weight on a spring, so it swells and settles instead of twitching.
      const railLean = s.rail >= 0 ? s.railBalance * tuning.bars.leanDeg * DEG : 0;
      const leaning = spring.lean.update(air ? 0 : leanFor(pull.right, t) + railLean, t.leanRate, 1, dt);
      const shake = s.wobble > 0 && tuning.land.wobbleTime > 0 ? s.wobble / tuning.land.wobbleTime : 0;
      const wobble = t.wobbleDeg * DEG * shake * Math.sin((tuning.land.wobbleTime - s.wobble) * t.wobbleRate * Math.PI * 2);
      const press = spring.press.update(s.press > 0 && !air ? t.pressTiltDeg * DEG : 0, rate, 1, dt);
      const back = spring.brace.update(air ? 0 : clamp(-pull.forward * t.braceFactor, -0.08, 0.3), t.leanRate, 1, dt);
      lean.rotation.set(press + back, 0, wobble - leaning);

      // Braking and shifties turn the skis under the body.
      if (s.brake < 0.05) brakeSide = Math.sign(pull.right || s.turnRate || brakeSide);
      const braking = air ? 0 : s.brake * ramp(0.2, 3, s.speed);
      const already = Math.min(1, Math.abs(angle) / Math.max(0.1, tuning.brake.skiAngle * DEG)); // drifting has turned them
      const turned = spring.brake.update(-braking * (1 - already) * tuning.brake.skiAngle * DEG * brakeSide, rate, 1, dt) +
        spring.shifty.update(s.shifty > 0 ? tuning.rotate.shiftyDeg * DEG : 0, rate * 1.4, 1, dt);

      now.angle = spring.angle.update(air ? 0 : angle, rate, 1, dt);
      now.pull = pull.right; now.brake = braking; now.height = height;
      poseFor(s, now, t, pose);
      const crouch = spring.crouch.update(pose.crouch, rate, 1, dt), fold = spring.fold.update(pose.fold, rate, 1, dt);
      const out = spring.out.update(pose.out, rate, 1, dt), reach = spring.reach.update(pose.reach, rate, 1, dt), bend = spring.bend.update(pose.bend, rate, 1, dt);
      const twist = spring.twist.update(pose.twist + (s.switch && !air ? 0.4 : 0) - turned * 0.25, rate, 1, dt);

      // Knees: the landing spring, and soaking up bumps so the head stays smoother than the skis.
      const smooth = air || dt <= 0 ? bump.snap(at) : bump.update(at, t.absorbRate, dt);
      const soak = air ? 0 : clamp((at - smooth) * t.absorb, -0.1, 0.25);
      const drop = clamp(crouch + spring.squash.update(0, t.springRate, t.springDamping, dt) + soak, -0.15, t.squashMax);
      hip.copy(joints.hip);
      hip.y -= drop;
      hip.z += drop * 0.22;
      bendLegs(drop, turned);
      skis.rotation.y = turned;

      // The back: tipped forward, and more upright than the legs in a carve.
      const upright = leaning * t.angulate * clamp01(Math.abs(s.edge) / 0.3);
      const tip = fold + Math.max(0, drop - crouch) * 1.1;
      const torso = bones.torso;
      torso.position.copy(hip);
      torso.quaternion.setFromAxisAngle(Y, twist).multiply(q.setFromAxisAngle(Z, upright)).multiply(q.setFromAxisAngle(X, -tip));
      head.position.copy(model.headAt).sub(joints.hip).applyQuaternion(torso.quaternion).add(hip);
      const look = spring.look.update(s.switch && !s.crashed ? t.headTurnDeg * DEG : 0, rate, 1, dt);
      head.rotation.set(tip * 0.6, look + twist * 0.3, upright * 0.5);

      for (const n of /** @type {const} */ ([0, 1])) {
        const side = n ? 1 : -1;
        pushed[n] = Math.min(PUSH_TIME, pushed[n] + dt);
        const f = pushed[n] / PUSH_TIME, swing = Math.sin(f * Math.PI * 2) * Math.sin(f * Math.PI) * t.pushSwing; // forward, then back past the hip
        const flail = wobble * 2.2 * side;
        // The arm on the inside of a turn comes in low, the outside one goes out for balance.
        const wide = out + flail + clamp(leaning * side * -0.35, -0.2, 0.35);
        bones[`arm${n}`].quaternion.setFromAxisAngle(Z, wide * side).multiply(q.setFromAxisAngle(X, reach + swing));
        bones[`fore${n}`].quaternion.setFromAxisAngle(X, bend + Math.max(0, swing) * 0.5);
      }
    },
  };
}

// How the skier's body answers to what happens, as plain maths (unit tested):
// springs that come out the same at any frame rate, leaning by the real
// sideways pull, knees that fold on landing, bending a leg at the knee, and
// how high, wide or tucked the body is in each situation.

/** @param {number} v */
export const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
/** @param {number} v @param {number} lo @param {number} hi */
export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
/** 0 below `from`, 1 above `to`, smooth between. @param {number} from @param {number} to @param {number} v */
export function ramp(from, to, v) {
  const f = clamp01((v - from) / (to - from || 1e-9));
  return f * f * (3 - 2 * f);
}

/**
 * A weight on a spring. Solved exactly, so two half steps equal one whole one.
 * @param {number} [start]
 */
export function createSpring(start = 0) {
  let x = start, v = 0;
  return {
    get value() { return x; },
    get speed() { return v; },
    /**
     * @param {number} target
     * @param {number} rate how quick it is (radians per second)
     * @param {number} damping 1 = no overshoot, below 1 = springy
     * @param {number} dt seconds
     */
    update(target, rate, damping, dt) {
      if (dt <= 0) return x;
      const a = x - target, decay = Math.exp(-damping * rate * dt);
      if (damping >= 0.999) {
        const c = v + rate * a;
        x = target + (a + c * dt) * decay;
        v = (c - rate * (a + c * dt)) * decay;
      } else {
        const w = rate * Math.sqrt(1 - damping * damping), c = (v + damping * rate * a) / w;
        const cos = Math.cos(w * dt), sin = Math.sin(w * dt);
        x = target + (a * cos + c * sin) * decay;
        v = ((c * w - damping * rate * a) * cos - (a * w + damping * rate * c) * sin) * decay;
      }
      return x;
    },
    /** A sudden push. @param {number} dv added speed */
    kick(dv) { v += dv; },
    /** @param {number} to */
    snap(to) { x = to; v = 0; },
  };
}

/**
 * The push that folds a knee spring by about `depth` at its deepest.
 * @param {number} depth @param {number} rate @param {number} damping
 */
export function kickFor(depth, rate, damping) {
  if (damping >= 0.999) return depth * rate * Math.E;
  const root = Math.sqrt(1 - damping * damping);
  return depth * rate * Math.exp((damping / root) * Math.acos(damping));
}

/**
 * How far the knees fold for a landing, metres.
 * @param {number} impact speed straight into the slope, m/s
 * @param {{ squashPerImpact: number, squashMax: number }} b
 */
export function squashDepth(impact, b) {
  // Grows evenly at first and rounds off toward the deepest bend.
  return b.squashMax * (1 - Math.exp((-Math.max(0, impact) * b.squashPerImpact) / Math.max(1e-6, b.squashMax)));
}

/**
 * How far to lean for a sideways pull, radians (same sign as the pull). Real
 * skiers balance on it; this rounds off so nobody ever lies down.
 * @param {number} pull m/s² @param {{ maxLeanDeg: number, leanFactor: number }} b
 */
export function leanFor(pull, b) {
  const most = (b.maxLeanDeg * Math.PI) / 180;
  return most > 0 ? most * Math.tanh((pull * b.leanFactor) / most) : 0;
}

/**
 * The pull the skier must lean against, across and along the body, m/s²: how
 * the velocity changed in one step, without what gravity did along the slope.
 * @param {{ x: number, y: number, z: number }} was velocity before the step
 * @param {{ vx: number, vy: number, vz: number, heading: number, nx: number, ny: number, nz: number }} s after it
 * @param {number} gravity @param {number} dt
 * @param {{ right: number, forward: number }} out right: + = toward the skier's right; forward: + = speeding up along the skis
 */
export function pullOn(was, s, gravity, dt, out) {
  // Gravity along the slope: g × (normal's sideways part).
  const ax = (s.vx - was.x) / dt - gravity * s.ny * s.nx, az = (s.vz - was.z) / dt - gravity * s.ny * s.nz;
  const sin = Math.sin(s.heading), cos = Math.cos(s.heading);
  out.right = ax * cos + az * sin;
  out.forward = ax * sin - az * cos;
  return out;
}

/**
 * The angle from the direction of travel to the skis, radians (+ = skis
 * turned to the right of it). Riding switch counts the tails as the front.
 * @param {number} vx @param {number} vz @param {number} heading @param {boolean} backwards
 */
export function skiAngle(vx, vz, heading, backwards) {
  if (Math.hypot(vx, vz) < 0.5) return 0;
  const a = heading - Math.atan2(vx, -vz) + (backwards ? Math.PI : 0);
  return Math.atan2(Math.sin(a), Math.cos(a));
}

/**
 * Bends a leg: where the knee goes for a hip and an ankle, keeping both bones' lengths.
 * @param {{ x: number, y: number, z: number }} hip @param {{ x: number, y: number, z: number }} ankle
 * @param {number} thigh @param {number} shin lengths @param {{ x: number, y: number, z: number }} pole the way the knee points
 * @param {{ x: number, y: number, z: number }} out the knee
 */
export function kneeAt(hip, ankle, thigh, shin, pole, out) {
  let dx = ankle.x - hip.x, dy = ankle.y - hip.y, dz = ankle.z - hip.z;
  const real = Math.hypot(dx, dy, dz) || 1e-6;
  const d = clamp(real, Math.abs(thigh - shin) + 1e-3, thigh + shin - 1e-3);
  dx /= real; dy /= real; dz /= real;
  const along = (thigh * thigh - shin * shin + d * d) / (2 * d), side = Math.sqrt(Math.max(0, thigh * thigh - along * along));
  // The knee's direction, square to the leg.
  const p = pole.x * dx + pole.y * dy + pole.z * dz;
  let px = pole.x - p * dx, py = pole.y - p * dy, pz = pole.z - p * dz;
  const pl = Math.hypot(px, py, pz) || 1;
  px /= pl; py /= pl; pz /= pl;
  out.x = hip.x + dx * along + px * side;
  out.y = hip.y + dy * along + py * side;
  out.z = hip.z + dz * along + pz * side;
  return out;
}

/**
 * How the body is held.
 * @typedef {object} Pose
 * @property {number} crouch hips lower (+) or taller (-) than the usual low stance, metres
 * @property {number} fold back tipped further forward (+) or straightened up (-), radians
 * @property {number} twist body turned away from the skis, radians (+ = to the skier's left)
 * @property {number} out arms held further out, radians
 * @property {number} reach arms swung forward, radians
 * @property {number} bend elbows bent more, radians
 */

/** @returns {Pose} */
export const standing = () => ({ crouch: 0, fold: 0, twist: 0, out: 0, reach: 0, bend: 0 });

/** @param {Pose} p @param {number} k share @param {number} crouch @param {number} fold @param {number} out @param {number} reach @param {number} bend */
function mix(p, k, crouch, fold, out, reach, bend) {
  p.crouch += (crouch - p.crouch) * k; p.fold += (fold - p.fold) * k;
  p.out += (out - p.out) * k; p.reach += (reach - p.reach) * k; p.bend += (bend - p.bend) * k;
}

/**
 * The pose that fits the moment (the springs in body.js ease into it).
 * @param {import('../motion/state.js').SkierState} s
 * @param {{ angle: number, pull: number, brake: number, height: number }} now skis' angle to the travel, sideways pull, braking 0..1, metres above the snow
 * @param {typeof import('../config/tuning.js').tuning['body']} b
 * @param {Pose} p filled in
 */
export function poseFor(s, now, b, p) {
  p.crouch = p.fold = p.twist = p.out = p.reach = p.bend = 0;
  if (s.crashed) {
    // Thrown about: arms and legs flap less and less as the slide slows down.
    const loose = clamp01(s.speed / 6), f = s.fallTime * 9;
    p.crouch = 0.12 + 0.1 * loose * Math.sin(f); p.fold = 0.35 * loose * Math.sin(f * 0.7 + 1);
    p.out = 0.7 + 0.5 * loose * Math.sin(f * 1.3); p.reach = 0.9 * loose * Math.sin(f + 2); p.bend = 0.4;
    return p;
  }
  if (s.airborne) {
    const spin = Math.hypot(s.wx, s.wy, s.wz), asked = s.airClass !== 'none' && s.airClass !== 'align';
    mix(p, 1, -0.05, -0.1, 0.35, 0.2, 0); // loose and ready
    if (s.airStyle === 'tuck') mix(p, 1, 0.3, 0.55, -0.35, 0.75, 0.6);
    else if (s.airStyle === 'layout') mix(p, 1, -0.14, -0.75, 0.9, 0.1, -0.3);
    else if (s.grab === 'open') mix(p, 1, 0.05, -0.2, 1.25, 0.3, -0.4);
    else if (s.grab === 'tucked') mix(p, 1, 0.3, 0.7, -0.3, 0.25, -0.35);
    else if (asked) mix(p, clamp01(spin / 3), 0.12, 0.1, -0.35, 0.5, 0.7); // arms in while it turns
    else mix(p, clamp01((spin - 0.8) / 2), -0.1, -0.3, 0.95, 0.15, -0.3); // let go: open up
    // Legs reach for the snow just before it comes.
    if (!s.grab && s.vy < 0) mix(p, 0.7 * (1 - ramp(0.5, 2.5, now.height)) * (1 - clamp01(spin / 4)), -0.12, -0.15, 0.55, 0.25, 0);
    return p;
  }
  if (s.rail >= 0) { mix(p, 1, 0.08, -0.25, 0.75, 0.2, -0.2); p.twist = clamp(s.railYaw, -0.6, 0.6); return p; }
  const slide = clamp01(Math.max(now.brake, Math.abs(now.angle) / 0.9) * clamp01(s.speed / 3));
  // Nearly standing: taller and at ease.
  mix(p, 1 - ramp(0.5, 5, s.speed), -0.07, -0.3, -0.3, 0.1, 0);
  // Straight and fast: a small tuck, arms in and poles trailing.
  const straight = (1 - ramp(1.5, 6, Math.abs(now.pull))) * (1 - slide) * (s.wobble > 0 || s.switch ? 0 : 1);
  mix(p, b.tuck * ramp(b.tuckFrom, b.tuckFrom + 7, s.speed) * straight, 0.17, 0.35, -0.5, 0.45, -0.05);
  // Sliding sideways: braced low and wide, chest up, still facing the way they're going.
  mix(p, slide, 0.13, -0.18, 0.4, 0.25, 0);
  p.twist = clamp(now.angle * b.faceTravel, -0.9, 0.9);
  if (s.wobble > 0) { p.out += 0.6; p.crouch += 0.05; }
  if (s.press > 0) p.fold -= 0.15;
  return p;
}

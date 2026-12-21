// Airtime: leaving the snow, flying, jumping and touching down again.
// Pure maths with no Three.js, run inside the fixed 120 Hz physics step.
import { lipAhead, lipTiming, lateTiming, popSpeed } from './jump.js';
import { landingErrors, gradeLanding } from '../tricks/landing.js';
import { readAir, isRotating, bothVertical } from '../tricks/air-gestures.js';
import { catchRail } from './rail.js';
import { treesAround, treeHit, crashIntoTree } from './obstacles.js';
import { spinBody, slerp, fromForwardUp, fromHeadingUp, upOf, forwardOf } from '../tricks/quat.js';

/** @typedef {import('./physics.js').SkierState} SkierState */
/** @typedef {import('./physics.js').SkierInput} SkierInput */
/** @typedef {import('./physics.js').Terrain} Terrain */
/** @typedef {typeof import('../config/tuning.js').tuning} Tuning */
/** @typedef {{ x: number, y: number, z: number }} Vec */
/** @typedef {import('../tricks/quat.js').Quat} Quat */
/** @typedef {{ x: number, z: number, top: number, height: number, radius: number, trunk?: number }} Tree a tree: top height, branch radius near the top and trunk radius (for crashes), metres */

const DEG = Math.PI / 180;

const n = { x: 0, y: 1, z: 0 };

/**
 * True when a skier moving away from the snow at `vn` m/s (positive = away)
 * leaves it: gravity can only pull them back by g × slope × dt per step.
 * `stickiness` above 1 keeps small crests from launching you.
 * @param {number} vn speed away from the snow, m/s
 * @param {number} ny how upright the snow is (1 = flat)
 * @param {Tuning} t
 * @param {number} dt
 */
export function leavesSnow(vn, ny, t, dt) {
  return vn > t.physics.gravity * ny * dt * t.air.stickiness;
}

/**
 * Starts flying. The skis keep the tilt they had on the snow.
 * @param {SkierState} s
 */
export function takeOff(s) {
  s.airborne = true;
  s.airTime = 0;
  s.popUsed = false;
  s.takeoffSwitch = s.switch;
  s.spinTapUsed = false;
  s.tapSpin = 0;
  s.shifty = 0;
  s.wx = 0; s.wy = 0; s.wz = 0;
  s.press = 0;
  setOrientation(s, fromHeadingUp(s.heading, { x: s.ux, y: s.uy, z: s.uz }));
}

/**
 * A jump from the snow. Pops out along the snow's up direction, harder when
 * timed right at a lip.
 * @param {SkierState} s
 * @param {Terrain} terrain
 * @param {Vec} normal
 * @param {Tuning} t
 */
export function jumpFromSnow(s, terrain, normal, t) {
  const a = t.air;
  const speed = Math.hypot(s.vx, s.vz);
  const moving = speed > t.speed.minSpeed;
  const dx = moving ? s.vx : Math.sin(s.heading);
  const dz = moving ? s.vz : -Math.cos(s.heading);
  const dist = lipAhead(terrain, s.x, s.z, dx, dz, speed * a.lipWindow, a.lipBreakDeg);
  s.lastPopTiming = lipTiming(dist, speed, a.lipWindow);
  pop(s, normal, popSpeed(s.lastPopTiming, a));
  s.ux = normal.x; s.uy = normal.y; s.uz = normal.z;
  takeOff(s);
  s.popUsed = true;
}

/** @param {SkierState} s @param {Vec} dir @param {number} amount */
function pop(s, dir, amount) {
  s.vx += dir.x * amount;
  s.vy += dir.y * amount;
  s.vz += dir.z * amount;
}

/**
 * One step in the air: tricks from the thumbs (flips, spins, rolls and their
 * mixes), gravity (lighter or heavier for long jump), air drag, landing help
 * after letting go, align landing, spin tap, and touching down.
 * @param {SkierState} s
 * @param {SkierInput} input
 * @param {Terrain} terrain
 * @param {Tuning} t
 * @param {number} dt
 */
export function stepAir(s, input, terrain, t, dt) {
  const a = t.air;
  const k = t.tricks;
  // A jump just after flying off a lip still pops, a little less.
  if (input.jump > 0 && !s.popUsed && s.airTime < a.lateWindow) {
    s.lastPopTiming = lateTiming(s.airTime, a.lateWindow);
    pop(s, { x: s.ux, y: s.uy, z: s.uz }, popSpeed(s.lastPopTiming, a));
    s.popUsed = true;
  }
  s.airTime += dt;
  s.turnRate = 0;
  s.skid = 0;
  s.sideSpeed = 0;
  s.brake = 0;
  s.spinTap = false;

  // What the thumbs ask for, and how fast that turns the skier.
  const intent = readAir(input, k);
  s.airClass = intent.cls;
  s.airStyle = intent.style;
  s.spread = intent.spread;
  s.shifty = intent.cls === 'shifty' ? s.shifty + dt : 0;
  const flip = k.flipRate * DEG * (intent.style === 'tuck' ? 1 + k.tuckBoost : intent.style === 'layout' ? 1 - k.layoutSlow : 1);
  const spin = k.spinRate * DEG * (intent.cls === 'offaxis' ? k.offAxisSpin : 1);
  if (s.tapSpin > 0) {
    // Spin tap: a quick extra half turn, whatever the thumbs do.
    s.tapSpin = Math.max(0, s.tapSpin - dt);
    s.wy = -Math.sign(s.wy || 1) * Math.abs(k.spinTapRate * DEG);
  } else if (isRotating(intent.cls)) {
    const f = 1 - Math.exp(-k.spinUp * dt);
    // Own axes: x = right (+ = backflip), y = up (+ = spin left), z = back (+ = roll left).
    s.wx += (intent.pitch * flip - s.wx) * f;
    s.wy += (-intent.yaw * spin - s.wy) * f;
    s.wz += (-intent.roll * k.rollRate * DEG - s.wz) * f;
  } else {
    const damp = Math.exp(-(intent.cls === 'align' ? k.alignDamping : k.releaseDamping) * dt);
    s.wx *= damp; s.wy *= damp; s.wz *= damp;
  }
  let q = spinBody(orientation(s), { x: s.wx, y: s.wy, z: s.wz }, dt);

  // Gravity (arms out floats you farther, arms in lands you sooner) and air drag.
  const spread = intent.spread;
  const gScale = spread > 0 ? 1 - k.longJumpFloat * spread : 1 + k.longJumpSink * -spread;
  s.vy -= t.physics.gravity * gScale * dt;
  const speed = Math.hypot(s.vx, s.vy, s.vz);
  if (speed > 1e-9) {
    const kd = Math.max(0, speed - t.speed.drag * speed * speed * dt) / speed;
    s.vx *= kd; s.vy *= kd; s.vz *= kd;
  }

  // Landing help: once you let go, the skis ease level with the snow below
  // (only if they're nearly there). Align landing also lines them up with
  // the way you're flying.
  terrain.normalAt(s.x, s.z, n);
  if (s.tapSpin <= 0) {
    if (intent.cls === 'align') {
      q = slerp(q, landingPose(q, s, n), 1 - Math.exp(-k.alignRate * dt));
    } else if (!isRotating(intent.cls)) {
      const up = upOf(q);
      const err = Math.acos(Math.max(-1, Math.min(1, up.x * n.x + up.y * n.y + up.z * n.z)));
      if (err <= k.assistDeg * DEG) q = slerp(q, fromForwardUp(forwardOf(q), n), 1 - Math.exp(-a.levelRate * dt));
    }
  }
  setOrientation(s, q);

  s.x += s.vx * dt;
  s.y += s.vy * dt;
  s.z += s.vz * dt;
  if (terrain.rails && catchRail(s, s.y - s.vy * dt, terrain, t)) {
    s.speed = Math.hypot(s.vx, s.vy, s.vz);
    return;
  }
  const nearby = terrain.trees || terrain.treesNear ? treesAround(terrain, s.x, s.z, 4) : null;
  if (nearby && nearby.length) {
    if (!s.spinTapUsed && bothVertical(input, k) === -1 && s.vy < 0) checkSpinTap(s, nearby, k);
    const tree = !s.spinTap ? treeHit(s, nearby) : null;
    if (tree) { crashIntoTree(s, tree, terrain, t); return; }
  }
  const ground = terrain.heightAt(s.x, s.z);
  if (s.y <= ground) touchDown(s, terrain, ground, t, input);
  s.speed = Math.hypot(s.vx, s.vy, s.vz);
}

/**
 * Spin tap: clipping a tree's top with the ski tips while holding both down.
 * @param {SkierState} s @param {Tree[]} trees @param {Tuning['tricks']} k
 */
function checkSpinTap(s, trees, k) {
  for (const tr of trees) {
    const d = Math.hypot(s.x - tr.x, s.z - tr.z);
    if (d > tr.radius + k.spinTapReach) continue;
    if (s.y > tr.top + 0.3 || s.y < tr.top - tr.height * 0.6) continue;
    s.spinTapUsed = true;
    s.spinTap = true;
    s.tapSpin = k.spinTapRate > 0 ? 180 / k.spinTapRate : 0;
    return;
  }
}

/**
 * The skis level with the snow and pointing along the flight path (forwards
 * or backwards, whichever is closer).
 * @param {Quat} q @param {SkierState} s @param {Vec} normal
 */
function landingPose(q, s, normal) {
  const f = forwardOf(q);
  let tx = s.vx, ty = s.vy, tz = s.vz;
  if (Math.hypot(tx, tz) < 0.5) return fromForwardUp(f, normal);
  if (tx * f.x + ty * f.y + tz * f.z < 0) { tx = -tx; ty = -ty; tz = -tz; }
  return fromForwardUp({ x: tx, y: ty, z: tz }, normal);
}

/** The skier's orientation from the state. @param {SkierState} s @returns {Quat} */
export function orientation(s) {
  return { x: s.qx, y: s.qy, z: s.qz, w: s.qw };
}

/**
 * Stores an orientation and keeps the up vector and heading in step with it.
 * @param {SkierState} s @param {Quat} q
 */
export function setOrientation(s, q) {
  s.qx = q.x; s.qy = q.y; s.qz = q.z; s.qw = q.w;
  const up = upOf(q);
  s.ux = up.x; s.uy = up.y; s.uz = up.z;
  const f = forwardOf(q);
  if (Math.hypot(f.x, f.z) > 0.2) s.heading = Math.atan2(f.x, -f.z);
}

/**
 * Back on the snow: grade the landing, keep the speed along the snow, ride
 * switch if you landed backwards, start a press if both thumbs are held up or
 * down, and boost, wobble or crash.
 * @param {SkierState} s @param {Terrain} terrain @param {number} ground @param {Tuning} t @param {SkierInput} input
 */
function touchDown(s, terrain, ground, t, input) {
  const L = t.landing;
  s.y = ground;
  s.airborne = false;
  terrain.normalAt(s.x, s.z, n);
  const q = orientation(s);
  const up = upOf(q);
  const fwd = forwardOf(q);
  const errors = landingErrors(fwd, up, n, { x: s.vx, y: s.vy, z: s.vz }, t.speed.minSpeed);
  const grade = gradeLanding(errors, s.airTime, L);
  s.lastErrors = errors;
  s.wx = 0; s.wy = 0; s.wz = 0;
  s.shifty = 0;
  s.tapSpin = 0;
  s.airClass = 'none';
  // Heading from where the tips point along the snow.
  const d0 = fwd.x * n.x + fwd.y * n.y + fwd.z * n.z;
  const fx = fwd.x - d0 * n.x, fz = fwd.z - d0 * n.z;
  if (Math.hypot(fx, fz) > 1e-3) s.heading = Math.atan2(fx, -fz);

  // Keep the speed along the snow; the part going into it is lost.
  const vn = s.vx * n.x + s.vy * n.y + s.vz * n.z;
  if (vn < 0) { s.vx -= vn * n.x; s.vy -= vn * n.y; s.vz -= vn * n.z; }
  s.ux = n.x; s.uy = n.y; s.uz = n.z;

  if (grade === 'Crash') {
    s.landed = { grade, airTime: s.airTime };
    s.fallTimer = L.crashDuration;
    s.crashed = true;
    s.switch = false;
    setOrientation(s, fromHeadingUp(s.heading, n));
    return;
  }
  // Line the skis up with the way you're going, forwards or backwards (switch).
  const speed = Math.hypot(s.vx, s.vz);
  if (speed > t.speed.minSpeed) {
    const travel = Math.atan2(s.vx, -s.vz);
    let d = Math.atan2(Math.sin(travel - s.heading), Math.cos(travel - s.heading));
    const backwards = Math.abs(d) > Math.PI / 2;
    if (backwards) d -= Math.sign(d) * Math.PI; // backwards: line up the tails
    s.heading = wrap(s.heading + d);
    s.switch = backwards;
  }
  setOrientation(s, fromHeadingUp(s.heading, n));
  if (!grade) return; // a hop too short to count

  s.landed = { grade, airTime: s.airTime };
  if (bothVertical(input, t.tricks) !== 0) s.press = t.tricks.pressTime;
  s.grace = L.edgeGrace;
  const total = Math.hypot(s.vx, s.vy, s.vz);
  if (total > 1e-9) {
    let want = total;
    if (grade === 'Perfect') want = total + L.perfectBoost;
    if (grade === 'Sketchy') {
      want = total * (1 - L.sketchySpeedLoss);
      s.wobble = L.wobbleTime;
    }
    const kk = want / total;
    s.vx *= kk; s.vy *= kk; s.vz *= kk;
  }
}

/** Angle to -π..π. @param {number} a */
export function wrap(a) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

/**
 * Unit vector along the skis for a heading, tilted to lie flat on `up`.
 * @param {number} heading @param {Vec} up
 * @returns {Vec}
 */
export function skiForward(heading, up) {
  let x = Math.sin(heading), y = 0, z = -Math.cos(heading);
  const d = x * up.x + z * up.z;
  x -= d * up.x; y -= d * up.y; z -= d * up.z;
  const l = Math.hypot(x, y, z) || 1;
  return { x: x / l, y: y / l, z: z / l };
}

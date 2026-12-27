// Airtime: leaving the snow, flying, jumping and touching down again.
// Pure maths, run inside the fixed 120 Hz step. FIRST SIMPLE VERSION (Phase 1).
import { lipAhead, lipTiming, lateTiming, popSpeed } from './jump.js';
import { landingErrors, gradeLanding } from '../../tricks/landing.js';
import { readAir, isRotating, bothVertical } from '../../tricks/air-gestures.js';
import { catchRail } from './rail.js';
import { treesAround, hitObstacles } from '../snow/obstacles.js';
import { slopeUnder } from '../snow/contact.js';
import { startCrash } from '../crash.js';
import { DEG, setSpeed, wrap } from '../vec.js';
import { spinBody, slerp, fromForwardUp, fromHeadingUp, upOf, forwardOf } from '../../tricks/quat.js';

/** @typedef {import('../state.js').SkierState} SkierState */
/** @typedef {import('../input.js').SkierInput} SkierInput */
/** @typedef {import('../state.js').Terrain} Terrain */
/** @typedef {import('../state.js').Tuning} Tuning */
/** @typedef {import('../state.js').Tree} Tree */
/** @typedef {{ x: number, y: number, z: number }} Vec */
/** @typedef {import('../../tricks/quat.js').Quat} Quat */

const n = { x: 0, y: 1, z: 0 };

/**
 * Rides off the snow (over a lip or crest) without a jump.
 * @param {SkierState} s
 */
export function leaveSnow(s) {
  takeOff(s, false, 0);
}

/**
 * Starts flying. The skis keep the tilt they had, and a held turn carries on as a small spin.
 * @param {SkierState} s @param {boolean} jumped @param {number} timing 0..1 @param {number} [spin] radians per second, + = right
 */
export function takeOff(s, jumped, timing, spin = 0) {
  s.airborne = true;
  s.airTime = 0;
  s.popUsed = jumped;
  s.jumpWanted = 0;
  s.takeoffSwitch = s.switch;
  s.spinTapUsed = false;
  s.tapSpin = 0;
  s.shifty = 0;
  s.grab = '';
  s.wx = 0; s.wy = -spin; s.wz = 0;
  s.press = 0;
  s.turnRate = 0; s.skid = 0; s.sideSpeed = 0; s.slip = 0; s.edge = 0; s.brake = 0;
  s.turnIn = 0; s.sharpIn = 0; s.driftIn = 0; s.turn = 'glide';
  s.takeoff = { jumped, timing, speed: Math.hypot(s.vx, s.vy, s.vz) };
  setOrientation(s, fromHeadingUp(s.heading, { x: s.ux, y: s.uy, z: s.uz }));
}

/**
 * A jump from the snow: pops out along the snow's up direction, harder when timed right at a lip.
 * @param {SkierState} s @param {Terrain} terrain @param {Tuning} t
 */
export function jumpFromSnow(s, terrain, t) {
  const j = t.jump;
  const speed = Math.hypot(s.vx, s.vz);
  const moving = speed > t.glide.minSpeed;
  const dx = moving ? s.vx : Math.sin(s.heading);
  const dz = moving ? s.vz : -Math.cos(s.heading);
  s.lastPopTiming = lipTiming(lipAhead(terrain, s.x, s.z, dx, dz, speed * j.lipWindow, j.lipBreakDeg), speed, j.lipWindow);
  pop(s, { x: s.nx, y: s.ny, z: s.nz }, popSpeed(s.lastPopTiming, t));
  takeOff(s, true, s.lastPopTiming, s.turnRate * j.spinBoost);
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
  const k = t.rotate;
  // A jump just after riding off a lip still pops.
  if (s.jumpWanted > 0 && !s.popUsed && s.airTime < t.jump.lateWindow) {
    s.lastPopTiming = lateTiming(s.airTime, t.jump.lateWindow);
    pop(s, { x: s.nx, y: s.ny, z: s.nz }, popSpeed(s.lastPopTiming, t));
    s.popUsed = true;
    s.jumpWanted = 0;
  }
  s.airTime += dt;

  // What the thumbs ask for, and how fast that turns the skier.
  const intent = readAir(input, k);
  s.airClass = intent.cls;
  s.airStyle = intent.style;
  s.spread = intent.spread;
  s.grab = intent.cls === 'stretch' ? 'open' : intent.cls === 'shorten' ? 'tucked' : '';
  s.shifty = intent.cls === 'shifty' ? s.shifty + dt : 0;
  const flip = k.flipRate * DEG * t.knobs.spinSpeed * (intent.style === 'tuck' ? 1 + k.tuckBoost : intent.style === 'layout' ? 1 - k.layoutSlow : 1);
  const spin = DEG * t.knobs.spinSpeed * (intent.cls === 'offaxis' ? k.offAxisSpin : 1) * spinRate(intent.yaw, k);
  if (s.tapSpin > 0) {
    // Spin tap: a quick extra half turn, whatever the thumbs do.
    s.tapSpin = Math.max(0, s.tapSpin - dt);
    s.wy = -Math.sign(s.wy || 1) * Math.abs(k.tapRate * DEG);
  } else if (isRotating(intent.cls)) {
    const f = 1 - Math.exp(-k.buildRate * dt);
    // Own axes: x = right (+ = backflip), y = up (+ = spin left), z = back (+ = roll left).
    s.wx += (intent.pitch * flip - s.wx) * f;
    s.wy += (-Math.sign(intent.yaw) * spin - s.wy) * f;
    s.wz += (-intent.roll * k.rollRate * DEG * t.knobs.spinSpeed - s.wz) * f;
  } else {
    const damp = Math.exp(-(intent.cls === 'align' ? k.alignStop : k.releaseRate) * dt);
    s.wx *= damp; s.wy *= damp; s.wz *= damp;
  }
  let q = spinBody(orientation(s), { x: s.wx, y: s.wy, z: s.wz }, dt);

  // Gravity (arms out floats you farther, arms in lands you sooner) and air drag.
  const spread = intent.spread;
  const gScale = spread > 0 ? 1 - t.jump.spreadFloat * spread : 1 + t.jump.pullSink * -spread;
  s.vy -= t.sim.gravity * gScale * dt;
  const speed = Math.hypot(s.vx, s.vy, s.vz);
  if (speed > 1e-9) {
    const kd = Math.max(0, speed - t.glide.drag * speed * speed * dt) / speed;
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
      if (err <= k.assistDeg * DEG) q = slerp(q, fromForwardUp(forwardOf(q), n), 1 - Math.exp(-k.levelRate * dt));
    }
  }
  setOrientation(s, q);

  s.x += s.vx * dt;
  s.y += s.vy * dt;
  s.z += s.vz * dt;
  if (terrain.rails && catchRail(s, s.y - s.vy * dt, terrain, t)) return;
  const nearby = terrain.trees || terrain.treesNear ? treesAround(terrain, s.x, s.z, 4) : null;
  if (nearby && nearby.length) {
    if (!s.spinTapUsed && bothVertical(input, k) === -1 && s.vy < 0) checkSpinTap(s, nearby, k);
    if (!s.spinTap && hitObstacles(s, terrain, t)) return;
  }
  const ground = terrain.heightAt(s.x, s.z);
  if (s.y <= ground) touchDown(s, terrain, ground, t, input);
}

/**
 * Spin tap: clipping a tree's top with the ski tips while holding both down.
 * @param {SkierState} s @param {Tree[]} trees @param {Tuning['rotate']} k
 */
function checkSpinTap(s, trees, k) {
  for (const tr of trees) {
    const d = Math.hypot(s.x - tr.x, s.z - tr.z);
    if (d > tr.radius + k.tapReach) continue;
    if (s.y > tr.top + 0.3 || s.y < tr.top - tr.height * 0.6) continue;
    s.spinTapUsed = true;
    s.spinTap = true;
    s.tapSpin = k.tapRate > 0 ? 180 / k.tapRate : 0;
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
  const L = t.land;
  s.y = ground;
  slopeUnder(terrain, s.x, s.z, s.heading, t.glide.skiLength, n);
  const q = orientation(s);
  const fwd = forwardOf(q);
  const errors = landingErrors(fwd, upOf(q), n, { x: s.vx, y: s.vy, z: s.vz }, t.glide.minSpeed);
  const vn = s.vx * n.x + s.vy * n.y + s.vz * n.z;
  const impact = Math.max(0, -vn);
  const grade = gradeLanding(errors, s.airTime, impact, t);
  s.lastErrors = errors;
  // Keep the speed along the snow; the part going into it is lost.
  if (vn < 0) { s.vx -= vn * n.x; s.vy -= vn * n.y; s.vz -= vn * n.z; }
  if (grade === 'Crash') { startCrash(s, 'landing', impact, terrain, t); return; }

  s.airborne = false;
  s.nx = n.x; s.ny = n.y; s.nz = n.z;
  s.ux = n.x; s.uy = n.y; s.uz = n.z;
  s.wx = 0; s.wy = 0; s.wz = 0;
  s.shifty = 0; s.tapSpin = 0; s.spread = 0; s.grab = ''; s.airClass = 'none'; s.airStyle = '';
  // Heading from where the tips point along the snow, lined up with the way you're going, forwards or backwards.
  const d0 = fwd.x * n.x + fwd.y * n.y + fwd.z * n.z;
  const fx = fwd.x - d0 * n.x, fz = fwd.z - d0 * n.z;
  if (Math.hypot(fx, fz) > 1e-3) s.heading = Math.atan2(fx, -fz);
  if (Math.hypot(s.vx, s.vz) > t.glide.minSpeed) {
    const d = wrap(Math.atan2(s.vx, -s.vz) - s.heading);
    s.switch = Math.abs(d) > Math.PI / 2;
    s.heading = wrap(s.heading + d + (s.switch ? Math.PI : 0));
  }
  setOrientation(s, fromHeadingUp(s.heading, n));
  if (!grade) return; // a hop too short to count
  s.landed = { grade, airTime: s.airTime, impact, switch: s.switch };
  if (bothVertical(input, t.rotate) !== 0) s.press = t.rotate.pressTime;
  if (grade === 'Sketchy') { s.wobble = L.wobbleTime; setSpeed(s, Math.hypot(s.vx, s.vy, s.vz) * (1 - L.sketchyLoss)); }
  if (grade === 'Perfect') setSpeed(s, Math.hypot(s.vx, s.vy, s.vz) + L.perfectBoost);
}

/** Spin speed asked for: holding one pole, dragging it out, or both poles sideways. @param {number} yaw 0..2 @param {Tuning['rotate']} k */
function spinRate(yaw, k) {
  const y = Math.abs(yaw);
  return y <= 1 ? k.holdSpin + (k.dragSpin - k.holdSpin) * y : k.dragSpin + (k.bothSpin - k.dragSpin) * (y - 1);
}

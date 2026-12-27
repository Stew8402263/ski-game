// Crashing: the body flies on with the speed it had, bounces, tumbles and
// slides down the slope, stops against trees, then gets up and stands on the
// snow. It always ends, however steep it is. Pure maths, no randomness.
//
// While tumbling, the body turns round its middle, `pivot` metres above the
// skis. s.x/y/z stay where the skis (feet) are, so they circle the middle.
import { fromHeadingUp, spinBody, slerp, rotate, fromForwardUp, forwardOf } from '../tricks/quat.js';
import { orientation, setBody } from './air/pose.js';
import { clamp, setSpeed, easeStep } from './vec.js';
import { slopeUnder } from './snow/contact.js';
import { trunkInWay, standHeading } from './get-up.js';

/** @typedef {import('./state.js').SkierState} SkierState */
/** @typedef {import('./state.js').Terrain} Terrain */
/** @typedef {import('./state.js').Tuning} Tuning */
/** @typedef {{ x: number, y: number, z: number }} Vec */

const n = { x: 0, y: 1, z: 0 };
/** Skimming this close over the snow still rubs, metres. */
const RUB = 0.15;
/** Flying higher than this, there's no getting up yet, metres. */
const LOW = 1;

/**
 * Starts a crash. The caller has already set the speed left after the hit.
 * @param {SkierState} s
 * @param {import('./state.js').CrashCause} cause
 * @param {number} impact speed of the hit, m/s
 * @param {Terrain} terrain
 * @param {Tuning} t
 */
export function startCrash(s, cause, impact, terrain, t) {
  const F = t.fall;
  if (!s.airborne && s.rail < 0) {
    setBody(s, fromHeadingUp(s.heading, { x: s.ux, y: s.uy, z: s.uz }));
    s.wx = 0; s.wy = 0; s.wz = 0;
  }
  const speed = Math.hypot(s.vx, s.vy, s.vz);
  s.crash = { cause, speed, impact };
  s.landed = { grade: 'Crash', airTime: s.airborne ? s.airTime : 0, impact, switch: s.switch };
  s.crashed = true;
  s.fallTimer = F.getUpTime;
  s.fallTime = 0;
  s.skisOff = Math.max(speed, impact) > F.skisOffSpeed;
  if (speed > F.settleSpeed) s.heading = Math.atan2(s.vx, -s.vz);
  s.airborne = false;
  s.rail = -1;
  s.switch = false; s.switchLock = false;
  s.press = 0;
  s.jumpWanted = 0;
  s.airClass = 'none'; s.airStyle = ''; s.spread = 0; s.grab = ''; s.shifty = 0; s.tapSpin = 0;
  s.turnRate = 0; s.skid = 0; s.sideSpeed = 0; s.slip = 0; s.edge = 0; s.brake = 0;
  s.turnIn = 0; s.sharpIn = 0; s.driftIn = 0; s.turn = 'glide'; s.wobble = 0; s.ease = 0;
}

/**
 * How far the middle of the body is held off the snow, by how it lies.
 * @param {number} upright 1 standing, 0 lying, -1 on its head @param {Tuning['fall']} F
 */
function propped(upright, F) {
  const end = upright >= 0 ? F.pivot : F.headHeight - F.pivot;
  return F.thickness + (end - F.thickness) * Math.abs(upright);
}

/**
 * One step of a crash.
 * @param {SkierState} s @param {Terrain} terrain @param {Tuning} t @param {number} dt
 */
export function stepCrash(s, terrain, t, dt) {
  const F = t.fall;
  s.fallTime += dt;
  const gettingUp = s.fallTimer < F.getUpTime;

  // The middle of the body flies like anything else.
  s.vy -= t.sim.gravity * dt;
  let cx = s.x + s.ux * F.pivot + s.vx * dt;
  let cy = s.y + s.uy * F.pivot + s.vy * dt;
  let cz = s.z + s.uz * F.pivot + s.vz * dt;
  const post = trunkInWay(terrain, cx, cy, cz, F.thickness);
  if (post) {
    // Against a trunk: stopped dead that way, with a little spring back.
    cx = post.x; cz = post.z;
    const into = s.vx * post.ox + s.vz * post.oz;
    if (into < 0) {
      s.vx -= into * (1 + F.bounce) * post.ox; s.vz -= into * (1 + F.bounce) * post.oz;
      setSpeed(s, Math.hypot(s.vx, s.vy, s.vz) * F.trunkKeep);
    }
  }

  slopeUnder(terrain, cx, cz, s.heading, t.glide.skiLength, n);
  s.nx = n.x; s.ny = n.y; s.nz = n.z;
  const upright = clamp(s.ux * n.x + s.uy * n.y + s.uz * n.z, -1, 1);
  const need = terrain.heightAt(cx, cz) + propped(upright, F) / n.y;
  const touching = cy <= need;
  if (touching) {
    cy = Math.min(need, cy + F.riseSpeed * dt); // up out of the snow quickly, but not in one jump
    const vn = s.vx * n.x + s.vy * n.y + s.vz * n.z;
    if (vn < 0) {
      const back = vn < -F.bounceFrom && !gettingUp ? 1 + F.bounce : 1;
      s.vx -= vn * back * n.x; s.vy -= vn * back * n.y; s.vz -= vn * back * n.z;
    }
  }
  const low = cy - need;
  if (low < RUB) {
    // Sliding: rubbing on the snow, ploughing through it at speed, and digging in while getting up.
    const speed = Math.hypot(s.vx, s.vy, s.vz);
    setSpeed(s, Math.max(0, speed - F.decel * n.y * dt) * Math.exp(-(F.plough + (gettingUp ? F.digIn : 0)) * dt));
  }

  const speed = Math.hypot(s.vx, s.vy, s.vz);
  if (speed > F.settleSpeed && !gettingUp) s.heading = Math.atan2(s.vx, -s.vz);
  if (low < LOW && (gettingUp || speed < F.settleSpeed / 2 || s.fallTime > F.maxTime - F.getUpTime)) {
    if (!gettingUp) s.heading = standHeading(s, terrain, F, n);
    s.fallTimer = Math.max(0, s.fallTimer - dt);
  } else if (s.fallTime > F.maxTime * 2) s.fallTimer = 0; // (never found the snow)

  tumble(s, low < RUB, speed, t, dt);
  s.x = cx - s.ux * F.pivot; s.y = cy - s.uy * F.pivot; s.z = cz - s.uz * F.pivot;
  s.y = Math.max(s.y, terrain.heightAt(s.x, s.z));
  if (s.fallTimer <= 0) getUp(s, terrain, t);
}

/**
 * Turns the body: freely in the air, rolled along by the snow while sliding
 * fast, flopping flat as it stops, then up onto the skis.
 * @param {SkierState} s @param {boolean} touching @param {number} speed @param {Tuning} t @param {number} dt
 */
function tumble(s, touching, speed, t, dt) {
  const F = t.fall;
  let q = orientation(s);
  const rising = F.getUpTime * F.riseShare;
  if (s.fallTimer < rising) {
    s.wx = 0; s.wy = 0; s.wz = 0;
    setBody(s, slerp(q, fromHeadingUp(s.heading, n), Math.min(1, (2 * dt) / Math.max(dt, s.fallTimer))));
    return;
  }
  if (touching) {
    // Rolls head over heels the way you're going: the axis is level and square to the travel.
    const rolling = clamp(speed / F.settleSpeed - 1, 0, 1);
    const k = Math.min(F.tumble, F.tumbleMost / Math.max(speed, 1e-6)) * Math.PI * 2 * rolling;
    const axis = { x: (n.y * s.vz - n.z * s.vy) * k, y: (n.z * s.vx - n.x * s.vz) * k, z: (n.x * s.vy - n.y * s.vx) * k };
    const own = rotate({ x: -q.x, y: -q.y, z: -q.z, w: q.w }, axis);
    const f = easeStep(F.gripTime, dt);
    s.wx += (own.x - s.wx) * f; s.wy += (own.y - s.wy) * f; s.wz += (own.z - s.wz) * f;
    if (rolling < 1) q = slerp(q, lying(q), (1 - rolling) * easeStep(F.flopTime, dt));
  }
  setBody(s, spinBody(q, { x: s.wx, y: s.wy, z: s.wz }, dt));
}

/** The nearest pose lying flat on the snow. @param {import('../tricks/quat.js').Quat} q */
function lying(q) {
  const u = rotate(q, { x: 0, y: 1, z: 0 });
  const d = u.x * n.x + u.y * n.y + u.z * n.z;
  const flat = { x: u.x - d * n.x, y: u.y - d * n.y, z: u.z - d * n.z };
  const f = forwardOf(q);
  // Standing dead straight: fall over backwards.
  return Math.hypot(flat.x, flat.y, flat.z) > 0.1 ? fromForwardUp(f, flat) : fromForwardUp(n, { x: -f.x, y: -f.y, z: -f.z });
}

/** Back on your skis, standing still. @param {SkierState} s @param {Terrain} terrain @param {Tuning} t */
function getUp(s, terrain, t) {
  s.fallTimer = 0;
  s.fallTime = 0;
  s.crashed = false;
  s.skisOff = false;
  s.airTime = 0;
  s.jumpWanted = 0;
  s.wx = 0; s.wy = 0; s.wz = 0;
  s.vx = 0; s.vy = 0; s.vz = 0;
  const post = trunkInWay(terrain, s.x, s.y, s.z, t.fall.standClear);
  if (post) { s.x = post.x; s.z = post.z; }
  s.y = terrain.heightAt(s.x, s.z);
  slopeUnder(terrain, s.x, s.z, s.heading, t.glide.skiLength, n);
  s.nx = n.x; s.ny = n.y; s.nz = n.z;
  setBody(s, fromHeadingUp(s.heading, n));
}

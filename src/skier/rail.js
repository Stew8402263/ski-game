// Sliding rails and boxes, like GMA: jump on, hold left or right to keep
// yourself centred, drag a side outward to spin on the rail, and get knocked
// off if you land crooked or lose your balance. Ride off the end or jump off
// into air tricks. Pure maths, run inside the fixed 120 Hz physics step.
import { railTop, railDir } from '../world/park.js';
import { forwardOf, upOf, fromHeadingUp } from '../tricks/quat.js';
import { takeOff, setOrientation, orientation, wrap } from './air.js';

/** @typedef {import('./physics.js').SkierState} SkierState */
/** @typedef {import('./physics.js').SkierInput} SkierInput */
/** @typedef {import('./physics.js').Terrain} Terrain */
/** @typedef {typeof import('../config/tuning.js').tuning} Tuning */
/** @typedef {import('../world/park.js').RailFeature} RailFeature */

const DEG = Math.PI / 180;
const UP = { x: 0, y: 1, z: 0 };

/**
 * How far the skis are from lined up with a bar (forwards or backwards), radians.
 * @param {number} yaw ski direction relative to the bar
 */
export function crookedness(yaw) {
  const a = Math.abs(wrap(yaw));
  return Math.min(a, Math.PI - a);
}

/**
 * Balance on the bar after one step: it drifts away from the middle on its
 * own (and faster while spinning), and holding a side pushes it back.
 * ±1 means you fall off that side.
 * @param {number} b balance now, -1..1 (+ = tipping right)
 * @param {number} steer -1..1 (+ = holding right)
 * @param {number} time seconds on the bar, for the wobble
 * @param {number} spinning 0..1 how hard you're spinning
 * @param {Tuning['rails']} r
 * @param {number} dt
 */
export function nextBalance(b, steer, time, spinning, r, dt) {
  const wobble = r.wobble * Math.sin(time * r.wobbleRate * Math.PI * 2 + 0.6);
  const drift = r.instability * b + wobble + r.spinUnsteady * spinning * (b >= 0 ? 1 : -1);
  return b + (drift - steer * r.control) * dt;
}

/**
 * In the air: lands on a bar if the skier has just come down onto its top.
 * Returns true when a bar caught them (on it, or knocked off it).
 * @param {SkierState} s @param {number} prevY height before this step's move
 * @param {Terrain} terrain @param {Tuning} t
 */
export function catchRail(s, prevY, terrain, t) {
  const rails = terrain.rails;
  if (!rails || s.vy > 0) return false;
  const R = t.rails;
  const dist = -s.z;
  for (let i = 0; i < rails.length; i++) {
    const r = rails[i];
    if (dist < r.s0 || dist > r.s1 - 0.5) continue;
    const side = s.x - r.x;
    if (Math.abs(side) > r.halfWidth + R.catchMargin) continue;
    const top = railTop(r, dist);
    if (s.y > top || prevY < top - 0.05) continue;
    // Came down on it. Crooked or tilted skis get knocked off.
    const q = orientation(s);
    const f = forwardOf(q);
    const yaw = Math.atan2(f.x, -f.z);
    const tilt = Math.acos(Math.max(-1, Math.min(1, upOf(q).y)));
    if (crookedness(yaw) > R.landDeg * DEG || tilt > R.tiltDeg * DEG) {
      knockOff(s, terrain, t, Math.sign(side) || 1);
      return true;
    }
    const dir = railDir(r);
    const along = Math.max(R.minSpeed, s.vx * dir.x + s.vy * dir.y + s.vz * dir.z);
    s.airborne = false;
    s.rail = i;
    s.railYaw = yaw;
    s.railYawRate = 0;
    s.railTime = 0;
    s.railBalance = Math.max(-0.9, Math.min(0.9, (side / (r.halfWidth + R.catchMargin)) * R.offCentre));
    s.x = r.x;
    s.y = top;
    s.vx = dir.x * along; s.vy = dir.y * along; s.vz = dir.z * along;
    s.wx = 0; s.wy = 0; s.wz = 0;
    s.switch = Math.abs(wrap(yaw)) > Math.PI / 2;
    s.heading = yaw;
    s.ux = 0; s.uy = 1; s.uz = 0;
    setOrientation(s, fromHeadingUp(yaw, UP));
    return true;
  }
  return false;
}

/**
 * One step sliding a bar.
 * @param {SkierState} s @param {SkierInput} input @param {Terrain} terrain @param {Tuning} t @param {number} dt
 */
export function stepRail(s, input, terrain, t, dt) {
  const R = t.rails;
  const rails = terrain.rails;
  const r = rails && rails[s.rail];
  if (!r) { s.rail = -1; return; }
  const dir = railDir(r);
  s.railTime += dt;
  s.turnRate = 0; s.skid = 0; s.sideSpeed = 0; s.brake = 0;

  // Speed along the bar: gravity down its slope, minus friction and air drag.
  let v = Math.hypot(s.vx, s.vy, s.vz);
  const g = t.physics.gravity;
  v += (-g * dir.y - R.friction * g - t.speed.drag * v * v) * dt;
  v = Math.max(0, v);

  // Drag a side outward to spin on the bar; hold a side to balance.
  s.railYawRate = input.sharp * R.spinRate * DEG;
  s.railYaw = wrap(s.railYaw + s.railYawRate * dt);
  const spinning = Math.min(1, Math.abs(input.sharp));
  s.railBalance = nextBalance(s.railBalance, input.steer, s.railTime, spinning, R, dt);
  s.heading = s.railYaw;
  setOrientation(s, fromHeadingUp(s.railYaw, UP));
  s.switch = Math.abs(s.railYaw) > Math.PI / 2;

  if (Math.abs(s.railBalance) >= 1) {
    knockOff(s, terrain, t, Math.sign(s.railBalance));
    return;
  }
  s.vx = dir.x * v; s.vy = dir.y * v; s.vz = dir.z * v;
  s.z += s.vz * dt;
  s.x = r.x;
  const dist = -s.z;
  s.y = railTop(r, dist);
  s.speed = v;

  // Jump off (both thumbs), ride off the end, or stall and drop off.
  if (input.jump > 0 || dist >= r.s1 || v < 0.2) {
    leaveRail(s, input.jump > 0 ? t.air.popSpeed : 0);
  }
}

/**
 * Leaves the bar into the air, optionally popping upward.
 * @param {SkierState} s @param {number} pop m/s
 */
function leaveRail(s, pop) {
  s.rail = -1;
  s.vy += pop;
  s.ux = 0; s.uy = 1; s.uz = 0;
  takeOff(s);
  s.popUsed = true;
  s.railBalance = 0;
}

/**
 * Knocked off a bar: tumble into the snow beside it.
 * @param {SkierState} s @param {Terrain} terrain @param {Tuning} t @param {number} side -1 left, 1 right
 */
function knockOff(s, terrain, t, side) {
  s.rail = -1;
  s.railBalance = 0;
  s.airborne = false;
  s.x += side * t.rails.fallOffset;
  s.y = terrain.heightAt(s.x, s.z);
  s.landed = { grade: 'Crash', airTime: s.airTime };
  s.fallTimer = t.landing.crashDuration;
  s.crashed = true;
  s.switch = false;
  s.wx = 0; s.wy = 0; s.wz = 0;
}

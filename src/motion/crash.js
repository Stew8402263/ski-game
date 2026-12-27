// Crashing: the skier tumbles down the slope, slides to a stop and gets up.
// FIRST SIMPLE VERSION (Phase 1).
import { fromHeadingUp, spinBody } from '../tricks/quat.js';
import { orientation, setOrientation } from './air/flight.js';
import { setSpeed } from './vec.js';
import { slopeUnder } from './snow/contact.js';

/** @typedef {import('./state.js').SkierState} SkierState */
/** @typedef {import('./state.js').Terrain} Terrain */
/** @typedef {import('./state.js').Tuning} Tuning */

const n = { x: 0, y: 1, z: 0 };

/**
 * Starts a crash. The caller has already set the speed left after the hit.
 * @param {SkierState} s
 * @param {import('./state.js').CrashCause} cause
 * @param {number} impact speed of the hit, m/s
 * @param {Terrain} terrain
 * @param {Tuning} t
 */
export function startCrash(s, cause, impact, terrain, t) {
  if (!s.airborne && s.rail < 0) setOrientation(s, fromHeadingUp(s.heading, { x: s.ux, y: s.uy, z: s.uz }));
  const speed = Math.hypot(s.vx, s.vy, s.vz);
  s.crash = { cause, speed, impact };
  s.landed = { grade: 'Crash', airTime: s.airTime, impact, switch: s.switch };
  s.crashed = true;
  s.fallTimer = t.fall.getUpTime;
  s.fallTime = 0;
  s.skisOff = Math.max(speed, impact) > t.fall.skisOffSpeed;
  s.airborne = false;
  s.rail = -1;
  s.switch = false;
  s.press = 0;
  s.jumpWanted = 0;
  s.airClass = 'none'; s.airStyle = ''; s.spread = 0; s.grab = ''; s.shifty = 0; s.tapSpin = 0;
  s.turnRate = 0; s.skid = 0; s.sideSpeed = 0; s.slip = 0; s.edge = 0; s.brake = 0;
  s.turnIn = 0; s.sharpIn = 0; s.driftIn = 0; s.turn = 'glide'; s.wobble = 0; s.ease = 0;
}

/**
 * One step of a crash: fly, bounce and slide, then get up facing the way you were going.
 * @param {SkierState} s @param {Terrain} terrain @param {Tuning} t @param {number} dt
 */
export function stepCrash(s, terrain, t, dt) {
  const F = t.fall;
  s.fallTime += dt;
  s.vy -= t.sim.gravity * dt;
  s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
  const ground = terrain.heightAt(s.x, s.z);
  if (s.y <= ground) {
    s.y = ground;
    slopeUnder(terrain, s.x, s.z, s.heading, t.glide.skiLength, n);
    s.nx = n.x; s.ny = n.y; s.nz = n.z;
    const vn = s.vx * n.x + s.vy * n.y + s.vz * n.z;
    const back = vn < -2 ? 1 + F.bounce : 1;
    s.vx -= vn * back * n.x; s.vy -= vn * back * n.y; s.vz -= vn * back * n.z;
    setSpeed(s, Math.max(0, Math.hypot(s.vx, s.vy, s.vz) - F.decel * dt));
  }
  const speed = Math.hypot(s.vx, s.vy, s.vz);
  s.wx = -speed * F.tumble * Math.PI * 2; s.wy = 0; s.wz = 0;
  setOrientation(s, spinBody(orientation(s), { x: s.wx, y: 0, z: 0 }, dt));
  if (speed < 1.5 || s.fallTime > F.maxTime - F.getUpTime) s.fallTimer -= dt;
  if (s.fallTimer <= 0) getUp(s, terrain, t);
}

/** Back on your skis. @param {SkierState} s @param {Terrain} terrain @param {Tuning} t */
function getUp(s, terrain, t) {
  s.fallTimer = 0;
  s.fallTime = 0;
  s.crashed = false;
  s.skisOff = false;
  s.wx = 0; s.wy = 0; s.wz = 0;
  s.y = terrain.heightAt(s.x, s.z);
  slopeUnder(terrain, s.x, s.z, 0, t.glide.skiLength, n);
  s.nx = n.x; s.ny = n.y; s.nz = n.z;
  if (Math.hypot(s.vx, s.vz) > 0.5) s.heading = Math.atan2(s.vx, -s.vz);
  else if (Math.hypot(n.x, n.z) > 1e-4) s.heading = Math.atan2(n.x, -n.z);
  setOrientation(s, fromHeadingUp(s.heading, n));
}

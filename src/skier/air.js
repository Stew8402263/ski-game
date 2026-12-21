// Airtime: leaving the snow, flying, jumping and touching down again.
// Pure maths with no Three.js, run inside the fixed 120 Hz physics step.
import { lipAhead, lipTiming, lateTiming, popSpeed } from './jump.js';
import { landingErrors, gradeLanding } from '../tricks/landing.js';

/** @typedef {import('./physics.js').SkierState} SkierState */
/** @typedef {import('./physics.js').SkierInput} SkierInput */
/** @typedef {import('./physics.js').Terrain} Terrain */
/** @typedef {typeof import('../config/tuning.js').tuning} Tuning */
/** @typedef {{ x: number, y: number, z: number }} Vec */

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
  takeOff(s);
  s.ux = normal.x; s.uy = normal.y; s.uz = normal.z;
  s.popUsed = true;
}

/** @param {SkierState} s @param {Vec} dir @param {number} amount */
function pop(s, dir, amount) {
  s.vx += dir.x * amount;
  s.vy += dir.y * amount;
  s.vz += dir.z * amount;
}

/**
 * One step in the air: gravity, air drag, an optional slow twist of the skis,
 * the skis tilting to match the slope below, and touching down.
 * @param {SkierState} s
 * @param {SkierInput} input
 * @param {Terrain} terrain
 * @param {Tuning} t
 * @param {number} dt
 */
export function stepAir(s, input, terrain, t, dt) {
  const a = t.air;
  // A jump just after flying off a lip still pops, a little less.
  if (input.jump > 0 && !s.popUsed && s.airTime < a.lateWindow) {
    s.lastPopTiming = lateTiming(s.airTime, a.lateWindow);
    pop(s, { x: s.ux, y: s.uy, z: s.uz }, popSpeed(s.lastPopTiming, a));
    s.popUsed = true;
  }
  s.airTime += dt;

  // Holding a side slowly twists the skis (not the flight path).
  const twist = Math.max(-1, Math.min(1, input.steer + input.sharp)) * a.twistRate;
  s.heading += twist * dt;
  s.turnRate = 0;
  s.skid = 0;
  s.sideSpeed = 0;
  s.brake = 0;

  // Gravity and air drag.
  s.vy -= t.physics.gravity * dt;
  const speed = Math.hypot(s.vx, s.vy, s.vz);
  if (speed > 1e-9) {
    const k = Math.max(0, speed - t.speed.drag * speed * speed * dt) / speed;
    s.vx *= k; s.vy *= k; s.vz *= k;
  }

  // The skis ease toward the tilt of the snow below.
  terrain.normalAt(s.x, s.z, n);
  const lv = 1 - Math.exp(-a.levelRate * dt);
  s.ux += (n.x - s.ux) * lv; s.uy += (n.y - s.uy) * lv; s.uz += (n.z - s.uz) * lv;
  const ul = Math.hypot(s.ux, s.uy, s.uz) || 1;
  s.ux /= ul; s.uy /= ul; s.uz /= ul;

  s.x += s.vx * dt;
  s.y += s.vy * dt;
  s.z += s.vz * dt;
  const ground = terrain.heightAt(s.x, s.z);
  if (s.y <= ground) touchDown(s, terrain, ground, t);
  s.speed = Math.hypot(s.vx, s.vy, s.vz);
}

/**
 * Back on the snow: grade the landing, keep the speed along the snow, and
 * boost, wobble or crash.
 * @param {SkierState} s @param {Terrain} terrain @param {number} ground @param {Tuning} t
 */
function touchDown(s, terrain, ground, t) {
  const L = t.landing;
  s.y = ground;
  s.airborne = false;
  terrain.normalAt(s.x, s.z, n);
  const up = { x: s.ux, y: s.uy, z: s.uz };
  const fwd = skiForward(s.heading, up);
  const errors = landingErrors(fwd, up, n, { x: s.vx, y: s.vy, z: s.vz }, t.speed.minSpeed);
  const grade = gradeLanding(errors, s.airTime, L);
  s.lastErrors = errors;

  // Keep the speed along the snow; the part going into it is lost.
  const vn = s.vx * n.x + s.vy * n.y + s.vz * n.z;
  if (vn < 0) { s.vx -= vn * n.x; s.vy -= vn * n.y; s.vz -= vn * n.z; }
  s.ux = n.x; s.uy = n.y; s.uz = n.z;
  if (!grade) return; // a hop too short to count

  s.landed = { grade, airTime: s.airTime };
  if (grade === 'Crash') {
    s.fallTimer = L.crashDuration;
    s.crashed = true;
    return;
  }
  // Line the skis up with the way you're going, forwards or backwards.
  const speed = Math.hypot(s.vx, s.vz);
  if (speed > t.speed.minSpeed) {
    const travel = Math.atan2(s.vx, -s.vz);
    let d = Math.atan2(Math.sin(travel - s.heading), Math.cos(travel - s.heading));
    if (Math.abs(d) > Math.PI / 2) d -= Math.sign(d) * Math.PI; // backwards: line up the tails
    s.heading += d;
  }
  s.grace = L.edgeGrace;
  const total = Math.hypot(s.vx, s.vy, s.vz);
  if (total > 1e-9) {
    let want = total;
    if (grade === 'Perfect') want = total + L.perfectBoost;
    if (grade === 'Sketchy') {
      want = total * (1 - L.sketchySpeedLoss);
      s.wobble = L.wobbleTime;
    }
    const k = want / total;
    s.vx *= k; s.vy *= k; s.vz *= k;
  }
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

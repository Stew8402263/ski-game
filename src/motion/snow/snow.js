// Skiing on snow: gravity along the slope, the skis steering the momentum,
// turns, braking and pushing. FIRST SIMPLE VERSION (Phase 1): enough to ski.
import { leaveSnow, jumpFromSnow } from '../air/flight.js';
import { DEG, alongSlope, clamp, clamp01, easeStep, setSpeed, wrap } from '../vec.js';
import { slopeUnder } from './contact.js';
import { hitObstacles } from './obstacles.js';

/** @typedef {import('../state.js').SkierState} SkierState */
/** @typedef {import('../state.js').Terrain} Terrain */
/** @typedef {import('../state.js').Tuning} Tuning */

const n = { x: 0, y: 1, z: 0 };
const g = { x: 0, y: 1, z: 0 };
const f = { x: 0, y: 0, z: -1 };

/**
 * One step on the snow.
 * @param {SkierState} s
 * @param {import('../input.js').SkierInput} input
 * @param {Terrain} terrain
 * @param {Tuning} t
 * @param {number} dt
 */
export function stepSnow(s, input, terrain, t, dt) {
  const G = t.sim.gravity;
  slopeUnder(terrain, s.x, s.z, s.heading, t.glide.skiLength, n);
  s.nx = n.x; s.ny = n.y; s.nz = n.z;
  s.ux = n.x; s.uy = n.y; s.uz = n.z;
  s.powder = terrain.powderAt ? terrain.powderAt(s.x, s.z) : 0;

  // Off the snow when it falls away faster than gravity can follow.
  terrain.normalAt(s.x, s.z, g);
  const away = s.vx * g.x + s.vy * g.y + s.vz * g.z;
  if (away > G * g.y * dt * t.glide.stickiness) { leaveSnow(s); return; }
  if (s.jumpWanted > 0) { jumpFromSnow(s, terrain, t); return; }

  // Keep the velocity flat on the snow without losing speed to it.
  let speed = Math.hypot(s.vx, s.vy, s.vz);
  s.vx -= away * g.x; s.vy -= away * g.y; s.vz -= away * g.z;
  setSpeed(s, speed);

  // Pulling down in switch turns you forwards; after that it brakes.
  let brake = s.press > 0 ? 0 : input.brake;
  if (brake <= 0) s.switchLock = false;
  if (s.switch && brake > 0 && !s.switchLock) {
    s.switch = false; s.switchLock = true; s.switchBack = 0;
    s.heading = wrap(s.heading + Math.PI);
  }
  if (s.switchLock) brake = 0;
  s.brake += (brake - s.brake) * easeStep(t.brake.biteTime, dt);
  if (brake <= 0 && s.brake < 0.01) s.brake = 0;

  // Turn the skis.
  const T = t.turn;
  const ease = (/** @type {number} */ now, /** @type {number} */ want) =>
    now + (want - now) * easeStep((Math.abs(want) > Math.abs(now) ? T.buildTime : T.settleTime) * t.knobs.turnSmoothness, dt);
  s.turnIn = ease(s.turnIn, input.turn);
  s.sharpIn = ease(s.sharpIn, input.sharp);
  s.driftIn = ease(s.driftIn, input.drift);
  const sharp = Math.abs(s.sharpIn), drift = Math.abs(s.driftIn);
  s.turnRate = ((s.turnIn * T.gentleRate + s.sharpIn * (T.sharpRate - T.gentleRate) + s.driftIn * (T.driftRate - T.gentleRate)) /
    (1 + speed * T.speedWidens)) * t.knobs.turnSharpness;
  s.heading = wrap(s.heading + s.turnRate * dt);
  alongSlope(s.heading, n, f);

  s.vx += G * n.y * n.x * dt;
  s.vy += G * (n.y * n.y - 1) * dt;
  s.vz += G * n.y * n.z * dt;

  // The skis' grip bends the path toward where they point.
  speed = Math.hypot(s.vx, s.vy, s.vz);
  s.slip = 0; s.skid = 0; s.sideSpeed = 0;
  if (speed > t.glide.minSpeed) {
    const along = s.vx * f.x + s.vy * f.y + s.vz * f.z;
    const sx = s.vx - along * f.x, sy = s.vy - along * f.y, sz = s.vz - along * f.z;
    const side = Math.hypot(sx, sy, sz);
    const mix = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ c) => (a + (b - a) * sharp) * (1 - drift) + c * drift;
    const grip = mix(T.carveGrip, T.sharpGrip, T.driftGrip) * t.knobs.grip * (1 + (T.powderGrip - 1) * s.powder);
    const keep = Math.exp(-grip * dt);
    s.vx = along * f.x + sx * keep; s.vy = along * f.y + sy * keep; s.vz = along * f.z + sz * keep;
    const after = Math.hypot(s.vx, s.vy, s.vz);
    setSpeed(s, after + (speed - after) * mix(T.carveKeep, T.sharpKeep, T.driftKeep));
    s.slip = Math.atan2(side, Math.abs(along));
    s.skid = clamp01((s.slip - T.skidFrom * DEG) / ((T.skidFull - T.skidFrom) * DEG)) ;
    s.sideSpeed = side;
    speed = Math.hypot(s.vx, s.vy, s.vz);
  }

  const friction = (t.glide.friction + (t.glide.powderFriction - t.glide.friction) * s.powder) * G * n.y;
  const top = Math.max(0.1, t.knobs.topSpeed);
  const slow = friction + (t.glide.drag / (top * top)) * speed * speed + t.brake.decel * s.brake +
    T.sharpScrub * sharp * s.skid + T.driftScrub * drift * s.skid * t.knobs.driftSlowdown;
  setSpeed(s, Math.max(0, speed - slow * dt));
  if (brake > 0 && s.brake > 0.5 && speed < t.brake.holdSpeed) { s.vx = 0; s.vy = 0; s.vz = 0; }

  if (input.push > 0) {
    const add = input.push * t.push.impulse * clamp01(1 - speed / t.push.fadeSpeed) * (s.switch ? -1 : 1);
    s.vx += f.x * add; s.vy += f.y * add; s.vz += f.z * add;
  }
  s.edge = clamp(s.turnRate * speed * 0.06, -1, 1);
  s.turn = s.brake > 0.1 ? 'brake' : drift > 0.3 ? 'drift' : sharp > 0.3 ? 'sharp' : Math.abs(s.turnIn) > 0.1 ? 'carve' : 'glide';

  s.x += s.vx * dt;
  s.z += s.vz * dt;
  s.y = terrain.heightAt(s.x, s.z);
  hitObstacles(s, terrain, t);
}

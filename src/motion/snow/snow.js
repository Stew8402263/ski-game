// Skiing on snow, one step at a time. The slope gives the speed, the skis
// steer the momentum through their grip, and nothing ever sets the direction
// of travel directly. The parts: contact.js (the ground), steer.js (turning
// the skis), grip.js (carve, skid and drift), pace.js (friction, brake and
// push), obstacles.js and bars.js. Pure maths.
import { leaveSnow, jumpFromSnow } from '../air/flight.js';
import { DEG, alongSlope, clamp, easeStep, wrap } from '../vec.js';
import { hitBars } from './bars.js';
import { layOnSnow, slopeUnder, takesOff, travelOn } from './contact.js';
import { edgeGrip, measureSlip, scrub } from './grip.js';
import { hitObstacles } from './obstacles.js';
import { easeBrake, hillShare, polePush, slowing } from './pace.js';
import { easeControls, facing, swingSkis, turnKind } from './steer.js';

/** @typedef {import('../state.js').SkierState} SkierState */
/** @typedef {import('../state.js').Terrain} Terrain */
/** @typedef {import('../state.js').Tuning} Tuning */

const n = { x: 0, y: 1, z: 0 };
const f = { x: 0, y: 0, z: -1 };
/** Way of travel, and to the right of the way you face. */
const go = { x: 0, y: 0, z: -1 };
const r = { x: 1, y: 0, z: 0 };
const v = { along: 0, side: 0 };

/**
 * One step on the snow.
 * @param {SkierState} s
 * @param {import('../input.js').SkierInput} input
 * @param {Terrain} terrain
 * @param {Tuning} t
 * @param {number} dt
 */
export function stepSnow(s, input, terrain, t, dt) {
  // The ground here, evened out under the skis.
  slopeUnder(terrain, s.x, s.z, s.heading, t.glide.skiLength, n);
  s.nx = n.x; s.ny = n.y; s.nz = n.z;
  s.ux = n.x; s.uy = n.y; s.uz = n.z;
  const deep = terrain.powderAt ? terrain.powderAt(s.x, s.z) : 0;
  s.powder += (deep - s.powder) * easeStep(t.glide.powderEase, dt);

  // Leaving the snow, still going exactly the way the snow sent you.
  const jumping = s.jumpWanted > 0;
  if (jumping || takesOff(s, terrain, t, dt)) {
    tipToTravel(s);
    if (jumping) jumpFromSnow(s, terrain, t); else leaveSnow(s);
    s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
    s.vy -= t.sim.gravity * dt;
    return;
  }

  easeBrake(s, input.brake, t, dt);
  easeControls(s, input, t, dt);

  // Split the velocity: along the skis (the way you face) and to your right.
  let speed = Math.hypot(s.vx, s.vy, s.vz);
  alongSlope(facing(s), n, f);
  r.x = f.y * n.z - f.z * n.y; r.y = f.z * n.x - f.x * n.z; r.z = f.x * n.y - f.y * n.x;
  travelOn(s, n, f, go);
  v.along = speed * (go.x * f.x + go.y * f.y + go.z * f.z);
  v.side = speed * (go.x * r.x + go.y * r.y + go.z * r.z);
  const was = Math.atan2(v.side, v.along);

  // Gravity pulls down the slope, the edges turn that into speed the way the skis point.
  const G = t.sim.gravity * hillShare(s);
  v.along -= G * f.y * dt;
  v.side -= G * r.y * dt;
  // The skis never slide back down the hill tails first: out of speed facing up it, you stand.
  if (v.along < 0) v.along = Math.min(0, v.along + (t.glide.backHold + G * Math.max(0, f.y)) * dt);
  const push = edgeGrip(s, t, dt, v);
  measureSlip(s, t, v);
  const bend = speed > t.glide.minSpeed ? wrap(Math.atan2(v.side, v.along) - was) / dt : 0;

  // Friction, air, scraping and the brake; then a pole push.
  speed = Math.hypot(v.along, v.side);
  const slower = Math.max(0, speed - (slowing(s, t, speed, n.y) + scrub(s, t, speed)) * dt);
  if (speed > 0) { v.along *= slower / speed; v.side *= slower / speed; }
  v.along += polePush(s, input.push, t, slower, n);
  speed = Math.hypot(v.along, v.side);

  swingSkis(s, t, dt, bend, speed, n);
  s.turn = turnKind(s);
  const lean = Math.atan(push / (t.sim.gravity * n.y)) * (s.switch ? -1 : 1), most = t.turn.mostEdge * DEG;
  s.edge += (clamp(lean, -most, most) - s.edge) * easeStep(t.turn.edgeTime, dt);

  const x = s.x, z = s.z;
  move(s, terrain, v.along * f.x + v.side * r.x, v.along * f.z + v.side * r.z, speed, dt);
  if (!hitObstacles(s, terrain, t)) hitBars(s, x, z, terrain, t);
}

/**
 * Moves along the snow and lays the velocity on the true surface there, keeping the speed.
 * @param {SkierState} s @param {Terrain} terrain @param {number} vx @param {number} vz flat velocity @param {number} speed @param {number} dt
 */
function move(s, terrain, vx, vz, speed, dt) {
  s.x += vx * dt; s.z += vz * dt;
  s.y = terrain.heightAt(s.x, s.z);
  layOnSnow(s, terrain, vx, vz, speed);
}

/** Tips the skier level with the way they're really going, so the skis leave a ramp at its own angle. @param {SkierState} s */
function tipToTravel(s) {
  const speed = Math.hypot(s.vx, s.vy, s.vz);
  if (speed < 1) return;
  const x = s.vx / speed, y = s.vy / speed, z = s.vz / speed, d = s.nx * x + s.ny * y + s.nz * z;
  const ux = s.nx - d * x, uy = s.ny - d * y, uz = s.nz - d * z, l = Math.hypot(ux, uy, uz) || 1;
  s.ux = ux / l; s.uy = uy / l; s.uz = uz / l;
}

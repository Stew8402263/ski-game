// Skier physics, "arcade-real": gravity along the snow, carving vs skidding,
// friction, air drag, braking, pole pushes and edge catches. Jumps, flying and
// landings are in air.js. Pure maths with no Three.js, so it is easy to test.
// Runs at a fixed 120 steps per second.
//
// Heading is the way the skis point, as an angle around the up axis:
// 0 = straight down the run (-z), positive = turned toward +x (screen right).

import { leavesSnow, takeOff, jumpFromSnow, stepAir, wrap } from './air.js';
import { bothVertical } from '../tricks/air-gestures.js';
import { stepRail } from './rail.js';
import { treesAround, treeHit, crashIntoTree } from './obstacles.js';
import { turnBoost } from '../input/gestures.js';

const DEG = Math.PI / 180;

/**
 * @typedef {object} SkierState
 * @property {number} x
 * @property {number} y
 * @property {number} z
 * @property {number} vx velocity, metres per second
 * @property {number} vy
 * @property {number} vz
 * @property {number} heading radians
 * @property {number} fallTimer seconds left lying in the snow after an edge catch or crash
 * @property {boolean} crashed true while tumbling after a crash landing (false for an edge catch)
 * @property {boolean} airborne true while flying
 * @property {number} airTime seconds since leaving the snow (kept after landing)
 * @property {boolean} popUsed true once this flight has had its jump
 * @property {number} lastPopTiming 0..1 how well the last jump was timed to a lip
 * @property {number} ux up direction of the skis (the snow's when on it)
 * @property {number} uy
 * @property {number} uz
 * @property {number} wobble seconds of Sketchy-landing wobble left
 * @property {number} grace seconds left with no edge catches, after landing
 * @property {{ grade: import('../tricks/landing.js').Grade, airTime: number } | null} landed set on the step a graded landing happens
 * @property {import('../tricks/landing.js').LandingErrors | null} lastErrors how far off the last touchdown was
 * @property {number} speed results of the last step, for drawing and the HUD
 * @property {number} skid 0 = clean carve, 1 = full skid
 * @property {number} sideSpeed sideways sliding speed, m/s
 * @property {number} turnRate radians per second
 * @property {number} brake 0..1
 * @property {boolean} edgeCaught true on the step an edge catch happens
 * @property {number} qx orientation in the air (quaternion; see tricks/quat.js)
 * @property {number} qy
 * @property {number} qz
 * @property {number} qw
 * @property {number} wx rotation speed around the skier's own right axis (flips), radians per second
 * @property {number} wy around their own up axis (spins)
 * @property {number} wz around their own back axis (rolls)
 * @property {import('../tricks/air-gestures.js').AirClass} airClass what the thumbs are doing in the air
 * @property {'' | 'tuck' | 'layout'} airStyle flip style
 * @property {number} spread long jump: + arms out, − arms in
 * @property {number} shifty seconds the current shifty has been held (0 = none)
 * @property {boolean} switch riding backwards
 * @property {boolean} takeoffSwitch took off riding backwards
 * @property {number} press seconds of press left (chains tricks across jumps)
 * @property {boolean} switchLock a pull-down just switched you back to forwards; no braking until it's let go
 * @property {number} switchBack seconds since switching back to forwards (for the turn-round animation)
 * @property {boolean} spinTap true on the step a spin tap happens
 * @property {boolean} spinTapUsed this flight already had its spin tap
 * @property {number} tapSpin seconds of spin-tap spin left
 * @property {number} rail index of the rail or box being slid (-1 = none)
 * @property {number} railYaw ski direction on the bar, radians (0 = forwards, ±π = switch)
 * @property {number} railYawRate spin on the bar, radians per second
 * @property {number} railTime seconds on this bar
 * @property {number} railBalance -1..1, tipping (± 1 = falls off)
 * @property {boolean} hitTree true on the step you crash into a tree
 */

/**
 * What the controls ask for this step.
 * @typedef {object} SkierInput
 * @property {number} steer -1..1 press-and-hold turning (negative = left)
 * @property {number} sharp -1..1 sharp turning (drag outward)
 * @property {number} brake 0..1 pull-down braking
 * @property {number} brakeTurn -1..1 which side is braking
 * @property {number} push pole-push strength to apply this step (0 = none)
 * @property {number} jump 1 on the step a jump is asked for (both thumbs together)
 * @property {number} lHeld 1 while the left thumb is down (air tricks)
 * @property {number} rHeld
 * @property {number} lx left thumb drag: + right, scaled to -1..1 by the trick drag distance
 * @property {number} ly + up
 * @property {number} rx
 * @property {number} ry
 */

/** @typedef {Pick<import('../world/terrain-shape.js').TerrainShape, 'heightAt' | 'normalAt'> & {
 *   trees?: import('./air.js').Tree[],
 *   treesNear?: (x: number, z: number, r: number) => import('./air.js').Tree[],
 *   rails?: import('../world/park.js').RailFeature[],
 * }} Terrain */
/** @typedef {typeof import('../config/tuning.js').tuning} Tuning */

/** @returns {SkierInput} */
export function noInput() {
  return { steer: 0, sharp: 0, brake: 0, brakeTurn: 0, push: 0, jump: 0, lHeld: 0, rHeld: 0, lx: 0, ly: 0, rx: 0, ry: 0 };
}

/**
 * A skier standing still at (x, z), facing downhill.
 * @param {Terrain} terrain
 * @param {number} x
 * @param {number} z
 * @param {number} [speed] starting speed straight downhill
 * @returns {SkierState}
 */
export function createSkierState(terrain, x, z, speed = 0) {
  // Start moving along the snow (not off it), straight down the run.
  const m = terrain.normalAt(x, z, { x: 0, y: 1, z: 0 });
  const dl = Math.hypot(m.y, m.z) || 1;
  return {
    x, y: terrain.heightAt(x, z), z, vx: 0, vy: (m.z / dl) * speed, vz: (-m.y / dl) * speed, heading: 0, fallTimer: 0,
    speed, skid: 0, sideSpeed: 0, turnRate: 0, brake: 0, edgeCaught: false,
    crashed: false, airborne: false, airTime: 0, popUsed: false, lastPopTiming: 0,
    ux: 0, uy: 1, uz: 0, wobble: 0, grace: 0, landed: null, lastErrors: null,
    qx: 0, qy: 0, qz: 0, qw: 1, wx: 0, wy: 0, wz: 0, airClass: 'none', airStyle: '', spread: 0, shifty: 0,
    switch: false, takeoffSwitch: false, press: 0, switchLock: false, switchBack: 1, spinTap: false, spinTapUsed: false, tapSpin: 0,
    rail: -1, railYaw: 0, railYawRate: 0, railTime: 0, railBalance: 0, hitTree: false,
  };
}

/**
 * Turn rate for the given controls and speed, radians per second.
 * @param {SkierInput} input
 * @param {number} speed
 * @param {Tuning} t
 */
export function turnRateFor(input, speed, t) {
  const boost = turnBoost(t.controls);
  const want = (input.steer * t.turning.turnRate + input.sharp * t.turning.sharpTurnRate) * boost +
    input.brakeTurn * t.braking.turnRate;
  return want / (1 + speed * t.turning.speedFalloff);
}

const n = { x: 0, y: 1, z: 0 };

/**
 * Advances the skier by one fixed step.
 * @param {SkierState} s
 * @param {SkierInput} input
 * @param {Terrain} terrain
 * @param {Tuning} t
 * @param {number} dt seconds
 */
export function stepSkier(s, input, terrain, t, dt) {
  const g = t.physics.gravity;
  s.edgeCaught = false;
  s.landed = null;
  s.spinTap = false;
  s.hitTree = false;
  s.switchBack += dt;
  if (s.wobble > 0) s.wobble = Math.max(0, s.wobble - dt);
  if (s.grace > 0) s.grace = Math.max(0, s.grace - dt);
  if (s.rail >= 0) {
    stepRail(s, input, terrain, t, dt);
    return;
  }
  if (s.airborne) {
    stepAir(s, input, terrain, t, dt);
    return;
  }
  terrain.normalAt(s.x, s.z, n);

  // Leave the snow when it drops away faster than gravity can pull you down
  // to follow it: off a lip, or over a crest taken fast.
  const vn = s.vx * n.x + s.vy * n.y + s.vz * n.z;
  if (s.fallTimer <= 0 && leavesSnow(vn, n.y, t, dt)) {
    takeOff(s);
    stepAir(s, input, terrain, t, dt);
    return;
  }
  s.ux = n.x; s.uy = n.y; s.uz = n.z;

  // Keep the velocity flat along the snow, without losing speed over bumps.
  let speed = Math.hypot(s.vx, s.vy, s.vz);
  s.vx -= vn * n.x; s.vy -= vn * n.y; s.vz -= vn * n.z;
  rescale(s, speed);

  if (s.fallTimer > 0) {
    stepFallen(s, terrain, t, dt);
    return;
  }

  // Both thumbs together: jump.
  if (input.jump > 0) {
    jumpFromSnow(s, terrain, n, t);
    stepAir(s, input, terrain, t, dt);
    return;
  }

  // Press: holding both thumbs up or down after landing keeps the combo going.
  if (s.press > 0) {
    s.press = bothVertical(input, t.tricks) !== 0 ? Math.max(0, s.press - dt) : 0;
  }
  // Riding switch, pulling a side down turns you round to forwards.
  let brakeIn = s.press > 0 ? 0 : input.brake;
  if (brakeIn <= 0) s.switchLock = false;
  if (s.switch && brakeIn > 0 && !s.switchLock) {
    s.switch = false;
    s.switchLock = true;
    s.switchBack = 0;
    s.heading = wrap(s.heading + Math.PI);
  }
  if (s.switchLock) brakeIn = 0;

  // Turn the skis.
  s.turnRate = turnRateFor(brakeIn > 0 ? input : { ...input, brakeTurn: 0 }, speed, t);
  s.heading += s.turnRate * dt;

  // Ski direction, laid flat along the snow.
  let dx = Math.sin(s.heading);
  let dz = -Math.cos(s.heading);
  const fn = dx * n.x + dz * n.z;
  let dy = -fn * n.y;
  dx -= fn * n.x; dz -= fn * n.z;
  const dl = Math.hypot(dx, dy, dz) || 1;
  dx /= dl; dy /= dl; dz /= dl;

  // Gravity pulls along the snow: steeper = faster, uphill slows you.
  s.vx += g * n.y * n.x * dt;
  s.vy += (-g + g * n.y * n.y) * dt;
  s.vz += g * n.y * n.z * dt;
  speed = Math.hypot(s.vx, s.vy, s.vz);

  // Carving vs skidding: compare where the skis point with where you're going.
  s.skid = 0;
  s.sideSpeed = 0;
  if (speed > t.speed.minSpeed) {
    const c = t.carving;
    let along = s.vx * dx + s.vy * dy + s.vz * dz;
    let sx = s.vx - along * dx, sy = s.vy - along * dy, sz = s.vz - along * dz;
    let side = Math.hypot(sx, sy, sz);
    const slip = Math.atan2(side, Math.abs(along));
    const limit = c.carveSlipDeg * DEG;
    s.skid = clamp01((slip - limit) / Math.max(1e-6, c.skidBlendDeg * DEG));
    // Bend the path toward the skis. A carve does this with no speed lost.
    const grip = c.carveGrip + (c.skidGrip - c.carveGrip) * s.skid;
    const keep = Math.exp(-grip * dt);
    s.vx = along * dx + sx * keep; s.vy = along * dy + sy * keep; s.vz = along * dz + sz * keep;
    rescale(s, speed);
    // A skid also scrubs the sideways part of the speed away.
    if (s.skid > 0) {
      along = s.vx * dx + s.vy * dy + s.vz * dz;
      sx = s.vx - along * dx; sy = s.vy - along * dy; sz = s.vz - along * dz;
      side = Math.hypot(sx, sy, sz);
      if (side > 1e-9) {
        const loss = Math.min(side, c.skidFriction * g * n.y * s.skid * dt);
        const k = (side - loss) / side;
        s.vx = along * dx + sx * k; s.vy = along * dy + sy * k; s.vz = along * dz + sz * k;
        side -= loss;
      }
    }
    s.sideSpeed = side;
  }

  // Snow friction, air drag and braking all slow you down.
  speed = Math.hypot(s.vx, s.vy, s.vz);
  s.brake = clamp01(brakeIn);
  const decel = t.speed.friction * g * n.y + t.speed.drag * speed * speed + t.braking.decel * s.brake;
  rescale(s, Math.max(0, speed - decel * dt));

  // Pole pushes add speed along the skis, fading out as you get faster.
  if (input.push > 0) {
    speed = Math.hypot(s.vx, s.vy, s.vz);
    const fade = clamp01(1 - speed / t.pushing.maxSpeed);
    const add = input.push * t.pushing.impulse * fade;
    const back = s.vx * dx + s.vy * dy + s.vz * dz < -0.5 ? -1 : 1;
    s.vx += dx * add * back; s.vy += dy * add * back; s.vz += dz * add * back;
  }

  move(s, terrain, dt);
  s.speed = Math.hypot(s.vx, s.vy, s.vz);
  const tree = treeHit(s, treesAround(terrain, s.x, s.z, 4));
  if (tree) { crashIntoTree(s, tree, terrain, t); return; }

  // Edge catch: skidding hard with the skis across a steep slope.
  const e = t.edgeCatch;
  if (e.enabled >= 0.5 && s.skid > 0 && s.grace <= 0) {
    const steep = Math.acos(Math.min(1, n.y)) / DEG;
    if (steep >= e.minSlopeDeg) {
      const k = clamp01((steep - e.minSlopeDeg) / Math.max(1e-6, 45 - e.minSlopeDeg));
      const limit = e.sideSpeed * (1 + (e.steepFactor - 1) * k);
      const hl = Math.hypot(n.x, n.z) || 1;
      const sl = Math.hypot(dx, dz) || 1;
      // Riding switch, the tails lead, so check the way you face.
      const downhill = ((dx * n.x + dz * n.z) / (hl * sl)) * (s.switch ? -1 : 1);
      if (s.sideSpeed > limit && downhill < e.maxDownhillDot) {
        s.fallTimer = e.fallDuration;
        s.edgeCaught = true;
      }
    }
  }
}

/**
 * Lying in the snow (or tumbling) after an edge catch or crash: slide to a stop, then get up
 * facing the way you were going (or downhill).
 * @param {SkierState} s @param {Terrain} terrain @param {Tuning} t @param {number} dt
 */
function stepFallen(s, terrain, t, dt) {
  const speed = Math.hypot(s.vx, s.vy, s.vz);
  const decel = s.crashed ? t.landing.crashDecel : t.edgeCatch.fallDecel;
  rescale(s, Math.max(0, speed - decel * dt));
  s.turnRate = 0;
  s.skid = 0;
  s.sideSpeed = 0;
  s.brake = 0;
  move(s, terrain, dt);
  s.speed = Math.hypot(s.vx, s.vy, s.vz);
  s.fallTimer -= dt;
  s.switch = false;
  s.press = 0;
  if (s.fallTimer <= 0) {
    s.fallTimer = 0;
    s.crashed = false;
    terrain.normalAt(s.x, s.z, n);
    if (s.speed > 0.5) s.heading = Math.atan2(s.vx, -s.vz);
    else if (Math.hypot(n.x, n.z) > 1e-4) s.heading = Math.atan2(n.x, -n.z);
  }
}

/** @param {SkierState} s @param {Terrain} terrain @param {number} dt */
function move(s, terrain, dt) {
  s.x += s.vx * dt;
  s.z += s.vz * dt;
  s.y = terrain.heightAt(s.x, s.z);
}

/** Sets the speed, keeping the direction. @param {SkierState} s @param {number} speed */
function rescale(s, speed) {
  const now = Math.hypot(s.vx, s.vy, s.vz);
  if (now < 1e-9) return;
  const k = speed / now;
  s.vx *= k; s.vy *= k; s.vz *= k;
}

/** @param {number} v */
function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

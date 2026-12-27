// The one shared skier state. The physics (motion/snow, motion/air, crash.js)
// writes it 120 times a second; the camera, body, snow effects, sounds, trick
// tracker, map and Rewind only read it. Plain numbers, so a copy of it is a
// complete save: putting a copy back and giving the same inputs always plays
// out exactly the same.
//
// Heading is the way the ski tips point, as an angle round the up axis: 0 =
// straight down the run (-z), positive = turned toward +x (the skier's right).

import { slopeUnder } from './snow/contact.js';

/** @typedef {import('./input.js').SkierInput} SkierInput */
/** @typedef {typeof import('../config/tuning.js').tuning} Tuning */
/** @typedef {{ x: number, y: number, z: number }} Vec */

/**
 * A tree (or other post): top height, branch radius near the top, and trunk radius (for hits), metres.
 * @typedef {{ x: number, z: number, top: number, height: number, radius: number, trunk?: number }} Tree
 */

/**
 * The ground the skier can touch. `powderAt` is 0 on groomed snow, 1 in deep powder (missing = all groomed).
 * @typedef {Pick<import('../world/terrain-shape.js').TerrainShape, 'heightAt' | 'normalAt'> & {
 *   powderAt?: (x: number, z: number) => number,
 *   trees?: Tree[],
 *   treesNear?: (x: number, z: number, r: number) => Tree[],
 *   rails?: import('../world/park.js').RailFeature[],
 * }} Terrain
 */

/** What the skis are doing on the snow. @typedef {'glide' | 'carve' | 'sharp' | 'drift' | 'brake'} TurnKind */
/** @typedef {'landing' | 'impact' | 'tree' | 'rail'} CrashCause */

/** @typedef {{ jumped: boolean, timing: number, speed: number }} TakeoffEvent jumped = pressed (not just ridden off); timing 0..1 = how well timed to a lip */
/** @typedef {{ grade: import('../tricks/landing.js').Grade, airTime: number, impact: number, switch: boolean }} LandingEvent impact = speed straight into the slope, m/s */
/** @typedef {{ cause: CrashCause, speed: number, impact: number }} CrashEvent */

/**
 * @typedef {object} SkierState
 *
 * Where and how fast:
 * @property {number} x
 * @property {number} y
 * @property {number} z
 * @property {number} vx velocity, metres per second (always the true direction of travel)
 * @property {number} vy
 * @property {number} vz
 * @property {number} speed length of the velocity
 * @property {number} heading ski direction, radians
 * @property {number} turnRate radians per second (+ = right)
 *
 * The snow under the skis (kept from the last touch while flying):
 * @property {number} nx slope normal averaged along the skis, so bumps don't jitter
 * @property {number} ny
 * @property {number} nz
 * @property {number} powder 0 groomed .. 1 deep powder
 * @property {TurnKind} turn
 * @property {number} edge edge angle, radians (+ = tipped to the right of the ski tips)
 * @property {number} slip angle from the skis to the direction of travel, radians: + = sliding to the right of the way you face (0 = tracking cleanly; riding switch also reads 0)
 * @property {number} skid 0 = clean carve .. 1 = full slide
 * @property {number} sideSpeed speed of the sideways slide, m/s
 * @property {number} brake 0..1 braking now
 * @property {number} turnIn eased controls: gentle turn -1..1
 * @property {number} sharpIn sharp turn -1..1
 * @property {number} driftIn drift -1..1
 * @property {number} bump speed of a light knock against something this step, m/s (0 = none)
 *
 * In the air:
 * @property {boolean} airborne
 * @property {number} airTime seconds since leaving the snow (kept after landing)
 * @property {boolean} tricked the thumbs have asked for a trick this flight
 * @property {boolean} popUsed this flight has had its jump
 * @property {number} jumpWanted seconds a jump press is still remembered (0 = none)
 * @property {number} lastPopTiming 0..1 how well the last jump was timed to a lip
 * @property {number} ux up direction of the body (the averaged slope's when on snow)
 * @property {number} uy
 * @property {number} uz
 * @property {number} qx orientation (quaternion; see tricks/quat.js), used while flying, crashed or on a rail
 * @property {number} qy
 * @property {number} qz
 * @property {number} qw
 * @property {number} wx rotation speed round the skier's own right axis, radians per second (+ = backflip)
 * @property {number} wy round their up axis (+ = spinning left)
 * @property {number} wz round their back axis (+ = rolling left)
 * @property {import('../tricks/air-gestures.js').AirClass} airClass what the thumbs are doing in the air
 * @property {'' | 'tuck' | 'layout'} airStyle flip style
 * @property {number} spread poles: + apart (flies farther), - together (lands sooner)
 * @property {'' | 'open' | 'tucked'} grab grab held now: poles apart, or poles together
 * @property {number} shifty seconds the current shifty has been held (0 = none)
 * @property {boolean} spinTap true on the step a spin tap happens
 * @property {boolean} spinTapUsed
 * @property {number} tapSpin seconds of spin-tap spin left
 *
 * Switch and combos:
 * @property {boolean} switch riding backwards
 * @property {boolean} takeoffSwitch took off backwards
 * @property {number} press seconds of press left (chains tricks across jumps)
 * @property {boolean} switchLock a pull-down just turned you forwards; no braking until it's let go
 * @property {number} switchBack seconds since turning back to forwards (for the animation)
 *
 * Landing and crashing:
 * @property {number} wobble seconds of Sketchy-landing wobble left
 * @property {number} ease seconds left of the skis easing straight after a landing
 * @property {number} fallTimer seconds left before getting up (0 = on your skis). While above 0, crash.js is in charge and y may be above the snow
 * @property {number} fallTime seconds since the crash began
 * @property {boolean} crashed true from the crash until getting up
 * @property {boolean} skisOff the skis came off in this crash
 * @property {import('../tricks/landing.js').LandingErrors | null} lastErrors how far off the last landing was
 *
 * Rails and boxes:
 * @property {number} rail index of the bar being slid (-1 = none)
 * @property {number} railYaw ski direction on the bar, radians (0 = forwards, ±π = switch)
 * @property {number} railYawRate radians per second
 * @property {number} railTime seconds on this bar
 * @property {number} railBalance -1..1, tipping (±1 = falls off)
 *
 * Events, set for one step only (never in Rewind copies):
 * @property {TakeoffEvent | null} takeoff
 * @property {LandingEvent | null} landed a graded landing (grade 'Crash' when it went wrong)
 * @property {CrashEvent | null} crash
 */

/**
 * A skier at (x, z), facing downhill, with the given speed along the snow.
 * @param {Terrain} terrain
 * @param {number} x
 * @param {number} z
 * @param {number} [speed]
 * @returns {SkierState}
 */
export function createSkierState(terrain, x, z, speed = 0) {
  const n = slopeUnder(terrain, x, z, 0, 1, { x: 0, y: 1, z: 0 });
  const dl = Math.hypot(n.y, n.z) || 1;
  return {
    x, y: terrain.heightAt(x, z), z, vx: 0, vy: (n.z / dl) * speed, vz: (-n.y / dl) * speed, speed,
    heading: 0, turnRate: 0,
    nx: n.x, ny: n.y, nz: n.z, powder: terrain.powderAt ? terrain.powderAt(x, z) : 0,
    turn: 'glide', edge: 0, slip: 0, skid: 0, sideSpeed: 0, brake: 0, turnIn: 0, sharpIn: 0, driftIn: 0, bump: 0,
    airborne: false, airTime: 0, tricked: false, popUsed: false, jumpWanted: 0, lastPopTiming: 0,
    ux: n.x, uy: n.y, uz: n.z, qx: 0, qy: 0, qz: 0, qw: 1, wx: 0, wy: 0, wz: 0,
    airClass: 'none', airStyle: '', spread: 0, grab: '', shifty: 0, spinTap: false, spinTapUsed: false, tapSpin: 0,
    switch: false, takeoffSwitch: false, press: 0, switchLock: false, switchBack: 1,
    wobble: 0, ease: 0, fallTimer: 0, fallTime: 0, crashed: false, skisOff: false, lastErrors: null,
    rail: -1, railYaw: 0, railYawRate: 0, railTime: 0, railBalance: 0,
    takeoff: null, landed: null, crash: null,
  };
}

/** Forgets last step's events. @param {SkierState} s */
export function clearEvents(s) {
  s.takeoff = null;
  s.landed = null;
  s.crash = null;
  s.spinTap = false;
  s.bump = 0;
}

/** A copy for Rewind, without events. @param {SkierState} s @returns {SkierState} */
export function copyState(s) {
  const c = { ...s };
  clearEvents(c);
  return c;
}

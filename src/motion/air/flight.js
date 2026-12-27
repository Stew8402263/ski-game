// Airtime: leaving the snow with the speed and direction you had, jumping,
// flying, and what the thumbs do up there. Touching down is in touchdown.js,
// turning the body in spin.js. Pure maths, run inside the fixed 120 Hz step.
import { lipAhead, lipTiming, lateTiming, popSpeed, pop } from './jump.js';
import { readAir, bothVertical, isRotating } from '../../tricks/air-gestures.js';
import { catchRail } from './rail.js';
import { landingAhead } from './landing-spot.js';
import { driveSpin, turnBody } from './spin.js';
import { orientation, setOrientation } from './pose.js';
import { touchDown } from './touchdown.js';
import { treesAround, hitObstacles } from '../snow/obstacles.js';
import { DEG, setSpeed } from '../vec.js';
import { fromHeadingUp } from '../../tricks/quat.js';

export { orientation, setOrientation };

/** @typedef {import('../state.js').SkierState} SkierState */
/** @typedef {import('../input.js').SkierInput} SkierInput */
/** @typedef {import('../state.js').Terrain} Terrain */
/** @typedef {import('../state.js').Tuning} Tuning */
/** @typedef {import('../state.js').Tree} Tree */

const n = { x: 0, y: 1, z: 0 };

/**
 * Rides off the snow (over a lip or crest) without a jump.
 * @param {SkierState} s
 */
export function leaveSnow(s) {
  takeOff(s, false, 0);
}

/**
 * Starts flying. Speed, direction and the tilt of the skis carry straight
 * on, and so does the turn you were in: stepAir makes it a small spin.
 * @param {SkierState} s @param {boolean} jumped @param {number} timing 0..1
 */
export function takeOff(s, jumped, timing) {
  s.airborne = true;
  s.airTime = 0;
  s.tricked = false;
  s.popUsed = jumped;
  if (jumped) s.jumpWanted = 0;
  s.takeoffSwitch = s.switch;
  s.spinTapUsed = false;
  s.tapSpin = 0;
  s.shifty = 0;
  s.grab = ''; s.spread = 0; s.airClass = 'none'; s.airStyle = '';
  s.wx = 0; s.wy = -s.turnRate; s.wz = 0;
  s.press = 0; s.ease = 0;
  s.skid = 0; s.sideSpeed = 0; s.slip = 0; s.turn = 'glide';
  s.takeoff = { jumped, timing, speed: Math.hypot(s.vx, s.vy, s.vz) };
  setOrientation(s, fromHeadingUp(s.heading, { x: s.ux, y: s.uy, z: s.uz }));
}

/**
 * A jump from the snow: springs up out of the ramp, harder when timed right at a lip.
 * @param {SkierState} s @param {Terrain} terrain @param {Tuning} t
 */
export function jumpFromSnow(s, terrain, t) {
  const j = t.jump;
  const speed = Math.hypot(s.vx, s.vz);
  const moving = speed > t.glide.minSpeed;
  const dx = moving ? s.vx : Math.sin(s.heading);
  const dz = moving ? s.vz : -Math.cos(s.heading);
  s.lastPopTiming = lipTiming(lipAhead(terrain, s.x, s.z, dx, dz, speed * j.lipWindow, j.lipBreakDeg), speed, j.lipWindow);
  pop(s, popSpeed(s.lastPopTiming, t));
  takeOff(s, true, s.lastPopTiming);
}

/**
 * One step in the air: a late jump, tricks from the thumbs, gravity (lighter
 * with the poles apart, heavier together), help with the landing, rails, tree
 * tops, trunks and the snow.
 * @param {SkierState} s
 * @param {SkierInput} input
 * @param {Terrain} terrain
 * @param {Tuning} t
 * @param {number} dt
 */
export function stepAir(s, input, terrain, t, dt) {
  const k = t.rotate, j = t.jump;
  if (s.airTime === 0) s.wy *= j.spinBoost; // a held turn into the take-off starts a small spin
  // A jump just after riding off a lip still counts.
  if (s.jumpWanted > 0 && !s.popUsed && s.airTime < j.lateWindow) {
    s.lastPopTiming = lateTiming(s.airTime, j.lateWindow);
    pop(s, popSpeed(s.lastPopTiming, t));
    s.popUsed = true;
    s.jumpWanted = 0;
    s.takeoff = { jumped: true, timing: s.lastPopTiming, speed: Math.hypot(s.vx, s.vy, s.vz) };
  }
  s.airTime += dt;
  // The turn and brake you had on the snow fade out, so a hop over a bump doesn't break off a turn.
  const fade = Math.exp(-dt / Math.max(1e-6, j.turnFade));
  s.turnRate *= fade; s.edge *= fade; s.brake *= fade;
  s.turnIn *= fade; s.sharpIn *= fade; s.driftIn *= fade;

  // What the thumbs ask for. Poles apart float you a little farther, together bring you down a little sooner.
  const intent = readAir(input, k);
  s.spread += (intent.spread - s.spread) * (1 - Math.exp(-k.spreadRate * dt));
  if (Math.abs(s.spread) < 1e-3 && !intent.spread) s.spread = 0;
  const g = t.sim.gravity * (s.spread > 0 ? 1 - j.spreadFloat * s.spread : 1 - j.pullSink * s.spread);
  const left = landingAhead(s, terrain, g, t.glide.skiLength, n);
  // Both up or both down just before touching down is a press, not the start of a flip.
  if (intent.cls === 'flip' && left < k.pressLead && Math.hypot(s.wx, s.wy, s.wz) < k.helpBelow * DEG) {
    intent.cls = 'none'; intent.pitch = 0; intent.style = '';
  }
  s.airClass = intent.cls;
  if (isRotating(intent.cls)) s.tricked = true;
  s.airStyle = intent.style;
  s.grab = intent.cls === 'stretch' ? 'open' : intent.cls === 'shorten' ? 'tucked' : '';
  s.shifty = intent.cls === 'shifty' ? s.shifty + dt : 0;
  driveSpin(s, intent, n, t, dt);
  setOrientation(s, turnBody(orientation(s), s, intent, n, t, dt));

  s.vy -= g * dt;
  const speed = Math.hypot(s.vx, s.vy, s.vz);
  setSpeed(s, Math.max(0, speed - j.airDrag * speed * speed * dt));
  s.x += s.vx * dt;
  s.y += s.vy * dt;
  s.z += s.vz * dt;

  if (terrain.rails && catchRail(s, s.y - s.vy * dt, terrain, t)) return;
  if (!s.spinTapUsed && s.vy < 0 && bothVertical(input, k) === -1) checkSpinTap(s, treesAround(terrain, s.x, s.z, 4), k);
  if (!s.spinTap && hitObstacles(s, terrain, t)) return;
  // Touching down: the skis, or the head if you're the wrong way up.
  const ground = terrain.heightAt(s.x, s.z);
  if (s.y + Math.min(0, s.uy) * t.fall.headHeight <= ground) touchDown(s, terrain, ground, t, input);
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

// Back on the snow: judges the landing (how far the skis are off the slope
// and off the way you're going, and how hard you hit), then rides on
// forwards or in switch, wobbles, or crashes. Pure maths.
import { landingErrors, gradeLanding, tooHard } from '../../tricks/landing.js';
import { bothVertical } from '../../tricks/air-gestures.js';
import { slopeUnder } from '../snow/contact.js';
import { startCrash } from '../crash.js';
import { DEG, setSpeed, wrap } from '../vec.js';
import { fromHeadingUp, forwardOf, upOf } from '../../tricks/quat.js';
import { orientation, setOrientation, headingAlong } from './pose.js';

/** @typedef {import('../state.js').SkierState} SkierState */
/** @typedef {import('../state.js').Terrain} Terrain */
/** @typedef {import('../state.js').Tuning} Tuning */

const n = { x: 0, y: 1, z: 0 };

/**
 * @param {SkierState} s @param {Terrain} terrain @param {number} ground height of the snow here @param {Tuning} t
 * @param {import('../input.js').SkierInput} input
 */
export function touchDown(s, terrain, ground, t, input) {
  const L = t.land;
  slopeUnder(terrain, s.x, s.z, s.heading, t.glide.skiLength, n);
  const q = orientation(s);
  const fwd = forwardOf(q);
  const errors = landingErrors(fwd, upOf(q), n, { x: s.vx, y: s.vy, z: s.vz }, t.glide.minSpeed);
  // Speed into the slope: a steep landing falls away under you, a flat one doesn't.
  const vn = s.vx * n.x + s.vy * n.y + s.vz * n.z;
  const impact = Math.max(0, -vn);
  const grade = gradeLanding(errors, s.airTime, impact, t);
  s.lastErrors = errors;
  // A crash keeps its fall: crash.js bounces it.
  if (grade === 'Crash') { startCrash(s, tooHard(impact, t) ? 'impact' : 'landing', impact, terrain, t); return; }

  // Keep the speed along the snow; the part going into it is lost in the knees.
  s.y = ground;
  if (vn < 0) { s.vx -= vn * n.x; s.vy -= vn * n.y; s.vz -= vn * n.z; }
  s.airborne = false;
  s.nx = n.x; s.ny = n.y; s.nz = n.z;
  s.wx = 0; s.wy = 0; s.wz = 0;
  s.shifty = 0; s.tapSpin = 0; s.spread = 0; s.grab = ''; s.airClass = 'none'; s.airStyle = '';
  s.heading = headingAlong(flatOn(fwd), n);
  if (Math.hypot(s.vx, s.vz) > t.glide.minSpeed) settleSkis(s, grade === null, t);
  setOrientation(s, fromHeadingUp(s.heading, n));
  if (!grade) return; // a hop too short to count
  s.landed = { grade, airTime: s.airTime, impact, switch: s.switch };
  if (bothVertical(input, t.rotate) !== 0) s.press = t.rotate.pressTime;
  if (grade === 'Sketchy') { s.wobble = L.wobbleTime; setSpeed(s, Math.hypot(s.vx, s.vy, s.vz) * (1 - L.sketchyLoss)); }
  if (grade === 'Perfect') setSpeed(s, Math.hypot(s.vx, s.vy, s.vz) + L.perfectBoost);
}

/** @param {{ x: number, y: number, z: number }} v laid flat on the snow */
function flatOn(v) {
  const d = v.x * n.x + v.y * n.y + v.z * n.z;
  return { x: v.x - d * n.x, y: v.y - d * n.y, z: v.z - d * n.z };
}

/**
 * Forwards or switch, and whether the skis ease round to the way you're going (ease.js).
 * @param {SkierState} s @param {boolean} hop @param {Tuning} t
 */
function settleSkis(s, hop, t) {
  const off = Math.abs(wrap(headingAlong({ x: s.vx, y: s.vy, z: s.vz }, n) - s.heading));
  if (hop) {
    // Over a bump you stay as you were: a slide goes on sliding, unless you truly came round.
    const other = s.switch ? Math.PI - off : off;
    if (other > t.land.hopTurnDeg * DEG) s.switch = !s.switch;
    if (Math.abs(s.turnIn) + Math.abs(s.sharpIn) + Math.abs(s.driftIn) > t.land.hopSteer) return;
  } else {
    s.switch = off > Math.PI / 2;
  }
  s.ease = t.land.easeTime;
}

// Turning the skis: the thumbs' wishes ease in and out, and become a turning
// speed for the skis. The skis only point; the momentum follows them through
// the snow's grip (grip.js). Pure maths.
import { DEG, clamp, clamp01, easeStep, wrap } from '../vec.js';

/** @typedef {import('../state.js').SkierState} SkierState */
/** @typedef {import('../state.js').Tuning} Tuning */

/** Speeds between which "the way you're going" starts to mean something, m/s. */
const SLOW = 0.4, MOVING = 2;
/** Slope (rise per metre) from which a drift knows which way is across the hill. */
const HILL = 0.1;
/** As good as no limit on turning, radians per second. */
const FREE = 20;

/** 0 below lo, 1 above hi, and a smooth curve between. @param {number} lo @param {number} hi @param {number} x */
export const smooth = (lo, hi, x) => { const u = clamp01((x - lo) / (hi - lo)); return u * u * (3 - 2 * u); };

/** A number for each kind of turn, blended by how much of each the skier is doing. @param {SkierState} s @param {number} gentle @param {number} sharp @param {number} drift */
export function mixTurn(s, gentle, sharp, drift) {
  const a = Math.min(1, Math.abs(s.sharpIn)), b = Math.min(1, Math.abs(s.driftIn));
  return (gentle + (sharp - gentle) * a) * (1 - b) + drift * b;
}

/** Turns and settles take longer in powder and with the smoothness slider up (squared, so its ends can really be felt). @param {SkierState} s @param {Tuning} t */
const softness = (s, t) => t.knobs.turnSmoothness ** 2 * (1 + (t.turn.powderSlow - 1) * s.powder);

/** The way the skier faces along the snow: the tips, or the tails in switch. @param {SkierState} s */
export const facing = (s) => s.heading + (s.switch ? Math.PI : 0);

/**
 * Eases the controls toward what the thumbs ask for.
 * @param {SkierState} s @param {import('../input.js').SkierInput} input @param {Tuning} t @param {number} dt
 */
export function easeControls(s, input, t, dt) {
  const T = t.turn, soft = softness(s, t);
  /** @param {number} now @param {number} want @param {number} settle */
  const ease = (now, want, settle) => {
    const building = want !== 0 && (want * now <= 0 || Math.abs(want) >= Math.abs(now));
    const next = now + (want - now) * easeStep((building ? T.buildTime : settle) * soft, dt);
    return want === 0 && Math.abs(next) < 1e-4 ? 0 : next;
  };
  s.turnIn = ease(s.turnIn, input.turn, T.settleTime);
  s.sharpIn = ease(s.sharpIn, input.sharp, T.settleTime);
  s.driftIn = ease(s.driftIn, input.drift, T.driftSettle);
}

/**
 * Swings the skis for one step.
 * @param {SkierState} s @param {Tuning} t @param {number} dt
 * @param {number} travelTurn how fast the direction of travel is bending, radians per second (+ = right)
 * @param {number} speed
 * @param {import('../vec.js').Vec} n the averaged slope
 */
export function swingSkis(s, t, dt, travelTurn, speed, n) {
  const T = t.turn;
  // What's asked for: every kind of turn is wider the faster you go.
  const want = ((s.turnIn * T.gentleRate + s.sharpIn * (T.sharpRate - T.gentleRate) + s.driftIn * (T.driftRate - T.gentleRate)) /
    (1 + speed * T.speedWidens)) * t.knobs.turnSharpness * (1 + (T.powderTurn - 1) * s.powder);

  // How far the skis may point off the direction of travel: a little when
  // carving, well past it in a drift. This holds a drift at its angle instead
  // of spinning round, and swings the skis back once it's over.
  const off = -s.slip, most = mixTurn(s, T.gentleSlip, T.sharpSlip, T.driftAngle) * DEG;
  const free = FREE * (1 - clamp01((speed - SLOW) / (MOVING - SLOW)));
  let lo = travelTurn - T.angleHold * (most + off) - free, hi = travelTurn + T.angleHold * (most - off) + free;

  // A drift stops with the skis across the hill, never pointing back up it.
  const drift = Math.min(1, Math.abs(s.driftIn));
  if (drift > 0.02) {
    const side = Math.sign(s.driftIn), fall = Math.atan2(n.x, -n.z);
    const turned = side * wrap(facing(s) - fall), gone = side * wrap(facing(s) + s.slip - fall);
    // Already heading up the hill: the drift may still slide the skis a little.
    const slack = smooth(Math.PI / 2, Math.PI / 2 + 0.3, gone) * Math.max(0, Math.min(1, travelTurn * side + T.angleHold * (T.gentleSlip * DEG - off * side)));
    const open = FREE * (1 - drift * smooth(0, HILL, Math.hypot(n.x, n.z) / n.y));
    const cap = Math.max(T.angleHold * (Math.PI / 2 - turned), slack) + open;
    if (side > 0) hi = Math.min(hi, cap); else lo = Math.max(lo, -cap);
  }
  const rate = clamp(lo > hi ? (lo + hi) / 2 : clamp(want, lo, hi), -T.mostSwing, T.mostSwing);
  s.turnRate += (rate - s.turnRate) * easeStep(T.swingTime * softness(s, t), dt);
  if (Math.abs(s.turnRate) < 1e-5 && want === 0) s.turnRate = 0;
  s.heading = wrap(s.heading + s.turnRate * dt);
}

/** The turn's name for the sounds, tracks and debug overlay. @param {SkierState} s @returns {import('../state.js').TurnKind} */
export function turnKind(s) {
  if (s.brake > 0.1) return 'brake';
  if (Math.abs(s.driftIn) > 0.3) return 'drift';
  if (Math.abs(s.sharpIn) > 0.3) return 'sharp';
  return Math.abs(s.turnIn) > 0.1 ? 'carve' : 'glide';
}

// Slowing down and getting going: friction, air drag, the brake and pole
// pushes. Pure maths.
import { clamp01, easeStep, wrap } from '../vec.js';
import { facing, smooth } from './steer.js';

/** @typedef {import('../state.js').SkierState} SkierState */
/** @typedef {import('../state.js').Tuning} Tuning */

/** Brake strength from which it holds the skier against the whole slope. */
const HOLDS_HILL = 0.2;

/**
 * Eases the brake on and off. Pulling down in switch turns you forwards
 * first; after that it brakes once let go and pulled again.
 * @param {SkierState} s @param {number} pulled 0..1 @param {Tuning} t @param {number} dt
 */
export function easeBrake(s, pulled, t, dt) {
  let brake = pulled;
  if (brake > 0) s.press = 0; // braking ends a press
  if (brake <= 0) s.switchLock = false;
  if (s.switch && brake > 0 && !s.switchLock) {
    s.switch = false; s.switchLock = true; s.switchBack = 0;
    s.heading = wrap(s.heading + Math.PI);
  }
  if (s.switchLock) brake = 0;
  s.brake += (brake - s.brake) * easeStep(brake > s.brake ? t.brake.biteTime : t.brake.releaseTime, dt);
  if (brake <= 0 && s.brake < 0.005) s.brake = 0;
}

/** Share of gravity left: a held brake carries the skier's weight, so it stops them on any slope. @param {SkierState} s */
export const hillShare = (s) => 1 - smooth(0, HOLDS_HILL, s.brake);

/**
 * Everything that slows a straight line, m/s²: snow friction, air and brake.
 * @param {SkierState} s @param {Tuning} t @param {number} speed @param {number} level the slope normal's y
 */
export function slowing(s, t, speed, level) {
  const g = t.glide, top = Math.max(0.1, t.knobs.topSpeed);
  return (g.friction + (g.powderFriction - g.friction) * s.powder) * t.sim.gravity * level +
    ((g.drag * (1 + (g.powderDrag - 1) * s.powder)) / (top * top)) * speed * speed + t.brake.decel * s.brake;
}

/**
 * Speed a pole push adds the way you face; nothing while the skis are sliding sideways. Facing up the hill, it also steps the skis round toward downhill.
 * @param {SkierState} s @param {number} push @param {Tuning} t @param {number} speed
 * @param {import('../vec.js').Vec} n the averaged slope
 * @returns {number} m/s
 */
export function polePush(s, push, t, speed, n) {
  const P = t.push, fresh = clamp01(1 - speed / P.fadeSpeed) * (1 - s.skid);
  if (push <= 0 || fresh <= 0) return 0;
  const off = wrap(Math.atan2(n.x, -n.z) - facing(s)), hill = Math.hypot(n.x, n.z);
  const uphill = clamp01(0.4 - Math.cos(off) * 3) * smooth(0, 0.08, hill) * clamp01(1 - speed / P.stepBelow);
  s.turnRate += (off >= 0 ? 1 : -1) * uphill * P.stepRound * Math.min(1, push);
  return push * P.impulse * fresh * (1 - Math.min(1, s.brake * 2));
}

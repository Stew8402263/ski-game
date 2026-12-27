// The movement core: one fixed step of the skier, 120 times a second. It only
// decides who is in charge (crash, rail, air or snow) and keeps the shared
// timers; the real work is in snow/, air/ and crash.js. No randomness, no
// clocks and no drawing in here, so the same inputs always give the same run.
import { clearEvents } from './state.js';
import { stepSnow } from './snow/snow.js';
import { stepAir } from './air/flight.js';
import { stepRail } from './air/rail.js';
import { easeLanding } from './air/ease.js';
import { stepCrash } from './crash.js';

/**
 * Advances the skier by one fixed step.
 * @param {import('./state.js').SkierState} s
 * @param {import('./input.js').SkierInput} input
 * @param {import('./state.js').Terrain} terrain
 * @param {import('./state.js').Tuning} t
 * @param {number} dt seconds
 */
export function stepSkier(s, input, terrain, t, dt) {
  clearEvents(s);
  s.switchBack += dt;
  s.wobble = Math.max(0, s.wobble - dt);
  s.press = Math.max(0, s.press - dt);
  // A jump pressed a moment too early is remembered and used at the first chance.
  s.jumpWanted = input.jump > 0 ? Math.max(t.jump.earlyWindow, dt) : Math.max(0, s.jumpWanted - dt);
  if (s.fallTimer > 0) stepCrash(s, terrain, t, dt);
  else if (s.rail >= 0) stepRail(s, input, terrain, t, dt);
  else if (s.airborne) stepAir(s, input, terrain, t, dt);
  else {
    if (s.ease > 0) easeLanding(s, dt);
    stepSnow(s, input, terrain, t, dt);
  }
  s.speed = Math.hypot(s.vx, s.vy, s.vz);
}

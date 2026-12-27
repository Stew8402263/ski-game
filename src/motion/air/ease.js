// After a landing the skis ease round to the way you're going instead of
// snapping there. step.js calls this on the snow while `ease` runs.
import { wrap } from '../vec.js';

/**
 * @param {import('../state.js').SkierState} s
 * @param {number} dt
 */
export function easeLanding(s, dt) {
  if (Math.hypot(s.vx, s.vz) > 0.5) {
    const off = wrap(Math.atan2(s.vx, -s.vz) + (s.switch ? Math.PI : 0) - s.heading);
    s.heading = wrap(s.heading + off * Math.min(1, dt / s.ease));
  }
  s.ease = Math.max(0, s.ease - dt);
}

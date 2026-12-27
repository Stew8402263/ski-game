// After a landing the skis ease round to the way you're going instead of
// snapping there. step.js calls this on the snow while `ease` runs.
import { DEG, wrap } from '../vec.js';
import { headingAlong } from './pose.js';

/** This close is lined up: the rest is ordinary steering. */
const DONE = 2 * DEG;
/** Below this speed (m/s) there's no direction to line up with. */
const SLOW = 0.5;

/**
 * @param {import('../state.js').SkierState} s
 * @param {number} dt
 */
export function easeLanding(s, dt) {
  const off = Math.hypot(s.vx, s.vz) > SLOW
    ? wrap(headingAlong({ x: s.vx, y: s.vy, z: s.vz }, { x: s.nx, y: s.ny, z: s.nz }) + (s.switch ? Math.PI : 0) - s.heading) : 0;
  // Quick at first, then gentler as it lines up.
  s.heading = wrap(s.heading + off * Math.min(1, (2 * dt) / s.ease));
  s.ease = Math.abs(off) < DONE ? 0 : Math.max(0, s.ease - dt);
}

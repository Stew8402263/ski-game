// Shared by the air tests: ride a test-slope kicker, press at a chosen moment, do something in the air.
import { tuningDefaults } from '../src/config/tuning.js';
import { createTerrainShape } from '../src/world/terrain-shape.js';
import { createSkierState } from '../src/motion/state.js';
import { stepSkier } from '../src/motion/step.js';
import { noInput } from '../src/motion/input.js';
import { createTrickTracker } from '../src/tricks/tracker.js';

/** @typedef {import('../src/motion/state.js').SkierState} SkierState */
/** @typedef {import('../src/motion/input.js').SkierInput} SkierInput */

export const DT = 1 / 120;
export const tun = () => /** @type {typeof tuningDefaults} */ (JSON.parse(JSON.stringify(tuningDefaults)));
export const shape = createTerrainShape(tuningDefaults.slope, tuningDefaults.jumps);
export const both = { lHeld: 1, rHeld: 1 };

/**
 * @param {object} o
 * @param {string} [o.kicker] @param {number} [o.speed] m/s at the foot of the ramp
 * @param {number | null} [o.press] seconds before the lip (negative = after it); null = never
 * @param {(s: SkierState, turned: number) => Partial<SkierInput>} [o.air] thumbs in the air, given the degrees turned so far
 * @param {(s: SkierState) => void} [o.start] changes the skier at the foot of the ramp
 * @param {(s: SkierState, dt: number) => void} [o.each] after every step
 * @param {ReturnType<typeof tun>} [o.t]
 */
export function kick({ kicker = 'medium', speed = 14, press = 0.02, air = () => ({}), start, each, t = tun() } = {}) {
  const k = /** @type {import('../src/world/kickers.js').Kicker} */ (shape.kickers.find((x) => x.name === kicker));
  const s = createSkierState(shape, k.x, -(k.lip - k.length - 2), speed);
  if (start) start(s);
  const tracker = createTrickTracker(t);
  let pressed = false, since = -1, turned = 0, takeoffWy = 0;
  /** @type {import('../src/tricks/tracker.js').TrickEvent | null} */
  let event = null;
  for (let i = 0; i < 120 * 12; i++) {
    const input = noInput(), past = -s.z - k.lip, was = s.airborne;
    if (past > 0 && s.airborne) since = since < 0 ? 0 : since + DT;
    if (press !== null && !pressed && (press >= 0 ? !was && -past <= press * Math.hypot(s.vx, s.vz) : since >= -press)) { input.jump = 1; pressed = true; }
    if (was) Object.assign(input, air(s, turned));
    stepSkier(s, input, shape, t, DT);
    if (each) each(s, DT);
    if (!was && s.airborne) takeoffWy = s.wy;
    turned += (Math.hypot(s.wx, s.wy, s.wz) * DT * 180) / Math.PI;
    event = tracker.step(s, DT) || event;
    // Down again past the lip: how far did that flight go?
    if (was && !s.airborne && -s.z > k.lip) return { far: -s.z - k.lip, s, event, turned, takeoffWy, airTime: s.landed ? s.landed.airTime : s.airTime, grade: s.landed?.grade ?? null, impact: s.landed?.impact ?? 0 };
  }
  throw new Error('never came down');
}

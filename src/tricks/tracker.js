// Follows each flight step by step: splits it into gestures (segments), adds
// up how far the skier turned in each, and on landing names and scores the
// tricks. A press after landing keeps the combo chain going into the next
// jump. Pure (reads the skier state only), so it's unit tested.
import { isRotating } from './air-gestures.js';
import { tricksFrom, comboName } from './naming.js';
import { scoreJump } from './scoring.js';

/** @typedef {import('../skier/physics.js').SkierState} SkierState */
/** @typedef {import('./naming.js').Segment} Segment */
/** @typedef {typeof import('../config/tuning.js').tuning} Tuning */

/**
 * @typedef {object} TrickEvent
 * @property {import('./landing.js').Grade} grade
 * @property {string} name e.g. "Switch 540 + Backflip" ('' for no tricks)
 * @property {number} points this jump's score
 * @property {number} multiplier combo × switch multiplier used
 * @property {number} chainTotal points so far in this press chain
 * @property {number} chainJumps jumps in this press chain
 * @property {number} airTime seconds
 * @property {boolean} switchLanding landed riding switch
 */

const DEG = 180 / Math.PI;

/** @param {Tuning} tuning */
export function createTrickTracker(tuning) {
  /** @type {Segment[]} */
  let segs = [];
  /** @type {Segment | null} */
  let cur = null;
  let flying = false;
  let takeoffSwitch = false;
  /** @type {string[]} */
  let chain = [];
  let chainTotal = 0;
  let chainJumps = 0;
  /** @type {string[]} */
  let lastJump = [];
  let wasPressing = false;
  let total = 0;

  /** @param {Segment['cls']} cls @returns {Segment} */
  const segment = (cls) => ({ cls, yaw: 0, pitch: 0, roll: 0, time: 0, layout: 0 });

  function resetChain() {
    chain = [];
    chainTotal = 0;
    chainJumps = 0;
  }

  return {
    /**
     * Call after every physics step.
     * @param {SkierState} s @param {number} dt
     * @returns {TrickEvent | null} set on the step a graded landing happens
     */
    step(s, dt) {
      /** @type {TrickEvent | null} */
      let event = null;
      if (s.airborne && !flying) {
        flying = true;
        segs = [];
        cur = null;
        takeoffSwitch = s.takeoffSwitch;
        if (!wasPressing) resetChain();
      }
      if (flying && s.airborne) {
        if (s.spinTap) { cur = segment('spintap'); segs.push(cur); }
        const cls = s.airClass;
        if ((isRotating(cls) || cls === 'shifty') && s.tapSpin <= 0 && (!cur || cur.cls !== cls)) {
          cur = segment(cls);
          segs.push(cur);
        }
        if (cur) {
          // Rotation still coasting after letting go counts toward the last gesture.
          cur.pitch += s.wx * dt * DEG;
          cur.yaw -= s.wy * dt * DEG;
          cur.roll -= s.wz * dt * DEG;
          if (cls === cur.cls) {
            cur.time += dt;
            if (s.airStyle === 'layout') cur.layout += dt;
          }
        }
      } else if (flying) {
        flying = false;
        if (s.landed) {
          const tricks = tricksFrom(segs, tuning.tricks);
          const names = tricks.map((t) => t.name);
          if (s.landed.grade === 'Crash') {
            resetChain();
            event = {
              grade: 'Crash', name: comboName(tricks, takeoffSwitch), points: 0, multiplier: 1,
              chainTotal: 0, chainJumps: 0, airTime: s.landed.airTime, switchLanding: false,
            };
          } else {
            const r = scoreJump({
              tricks, chain, lastJump, switchTakeoff: takeoffSwitch, grade: s.landed.grade, p: tuning.scoring,
            });
            chain.push(...names);
            chainTotal += r.points;
            chainJumps += 1;
            total += r.points;
            event = {
              grade: s.landed.grade, name: comboName(tricks, takeoffSwitch), points: r.points,
              multiplier: r.multiplier, chainTotal, chainJumps, airTime: s.landed.airTime, switchLanding: s.switch,
            };
          }
          lastJump = names;
        }
        segs = [];
        cur = null;
      }
      // The chain ends once you're on the snow without a press.
      if (!s.airborne && s.press <= 0 && !wasPressing) resetChain();
      wasPressing = s.press > 0;
      return event;
    },
    /** The tricks done so far in this flight, for the live label. */
    current() {
      if (!flying) return '';
      return comboName(tricksFrom(segs, tuning.tricks), takeoffSwitch);
    },
    /** Forget the flight and the chain (Rewind, back to top). */
    cancel() {
      flying = false;
      segs = [];
      cur = null;
      wasPressing = false;
      resetChain();
    },
    get total() { return total; },
    get pressing() { return wasPressing; },
  };
}

// Pure gesture maths for GMA-style pole controls, so they can be unit tested.
// Each half of the screen is one ski pole:
//   press and hold        → turn that way (ramps in, so taps barely steer)
//   drag outward          → sharp turn that way
//   pull down             → brake
//   quick alternate taps  → pole pushes (get speed)

/** @typedef {typeof import('../config/tuning.js').tuning} Tuning */
/** @typedef {-1 | 1} Side -1 = left pole, 1 = right pole */

/**
 * @typedef {object} PoleAction
 * @property {'hold' | 'sharp' | 'brake'} kind
 * @property {number} steer -1..1
 * @property {number} sharp -1..1
 * @property {number} brake 0..1
 */

/**
 * Works out what one held finger is doing.
 * @param {Side} side
 * @param {number} dx points moved right since touching down
 * @param {number} dy points moved down since touching down
 * @param {number} held seconds since touching down
 * @param {Tuning['controls']} c
 * @returns {PoleAction}
 */
export function classifyPole(side, dx, dy, held, c) {
  const outward = dx * side;
  if (dy >= c.brakeDragDist && dy >= Math.abs(dx)) {
    const span = Math.max(1, c.brakeFullDist - c.brakeDragDist);
    const frac = Math.min(1, (dy - c.brakeDragDist) / span);
    return { kind: 'brake', steer: 0, sharp: 0, brake: c.brakeMinStrength + (1 - c.brakeMinStrength) * frac };
  }
  if (outward >= c.sharpDragDist && outward >= Math.abs(dy)) {
    return { kind: 'sharp', steer: 0, sharp: side, brake: 0 };
  }
  const ramp = c.turnRampTime > 0 ? Math.min(1, held / c.turnRampTime) : 1;
  return { kind: 'hold', steer: side * ramp, sharp: 0, brake: 0 };
}

/**
 * Adds up both poles into one set of controls.
 * @param {PoleAction[]} actions one per held finger
 * @param {Side[]} sides matching side for each action
 */
export function combinePoles(actions, sides) {
  let steer = 0, sharp = 0, brake = 0, brakeTurn = 0;
  for (let i = 0; i < actions.length; i++) {
    const a = actions[i];
    steer += a.steer;
    sharp += a.sharp;
    if (a.brake > 0) {
      brake = Math.max(brake, a.brake);
      brakeTurn += sides[i];
    }
  }
  const clamp = (/** @type {number} */ v) => Math.max(-1, Math.min(1, v));
  return { steer: clamp(steer), sharp: clamp(sharp), brake, brakeTurn: clamp(brakeTurn) };
}

/**
 * True when a released finger counts as a tap.
 * @param {number} held seconds
 * @param {number} moved points
 * @param {Tuning['controls']} c
 */
export function isTap(held, moved, c) {
  return held <= c.tapMaxTime && moved <= c.tapMaxMove;
}

/**
 * Pole-push rhythm: "quickly tapping left, right, left, right. Find the
 * perfect rhythm to get a quick acceleration."
 * Each tap returns a push strength. Alternating sides at the ideal rhythm is
 * strongest, and a streak of good taps builds a bonus.
 */
export function createPushRhythm() {
  /** @type {Side | 0} */
  let lastSide = 0;
  let lastTime = -Infinity;
  let streak = 0;

  return {
    /**
     * @param {Side} side
     * @param {number} time seconds
     * @param {Tuning['pushing']} p
     * @returns {number} push strength (0 = nothing)
     */
    tap(side, time, p) {
      const interval = time - lastTime;
      const sameSide = side === lastSide;
      const tooLate = interval > p.idealInterval + p.rhythmWindow;
      lastSide = side;
      lastTime = time;
      if (tooLate || !Number.isFinite(interval)) {
        streak = 0;
        return p.firstTapStrength;
      }
      if (sameSide) {
        streak = 0;
        return p.sameSideStrength;
      }
      const score = Math.max(0, 1 - Math.abs(interval - p.idealInterval) / p.rhythmWindow);
      streak = score >= 0.5 ? streak + 1 : 0;
      const bonus = 1 + (Math.min(streak, p.rhythmStreak) / Math.max(1, p.rhythmStreak)) * (p.rhythmBonus - 1);
      return score * bonus;
    },
    reset() {
      lastSide = 0;
      lastTime = -Infinity;
      streak = 0;
    },
    get streak() { return streak; },
  };
}

/**
 * Applies the control sensitivity setting: above 1, drags need less distance
 * and holds ramp in faster (taps stay the same). Pure, unit tested.
 * @param {Tuning['controls']} c
 * @param {Tuning['controls']} [out] reused to avoid garbage
 * @returns {Tuning['controls']}
 */
export function sensitiveControls(c, out = { ...c }) {
  const s = Math.max(0.1, c.sensitivity);
  Object.assign(out, c);
  out.sharpDragDist = c.sharpDragDist / s;
  out.brakeDragDist = c.brakeDragDist / s;
  out.brakeFullDist = c.brakeFullDist / s;
  out.turnRampTime = c.turnRampTime / s;
  return out;
}

/**
 * How much faster turns are for the sensitivity setting: 1 at sensitivity 1.
 * @param {{ sensitivity: number, sensitivityTurnShare: number }} c
 */
export function turnBoost(c) {
  return Math.max(0.1, 1 + (c.sensitivity - 1) * c.sensitivityTurnShare);
}

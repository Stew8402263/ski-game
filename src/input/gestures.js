// Pure gesture maths for GMA-style pole controls, so they can be unit tested.
// Each half of the screen is one ski pole:
//   press and hold        → turn that way (builds, so taps barely steer)
//   slide outward         → sharp turn that way
//   pull inward           → drift turn that way
//   drag down             → brake
//   quick alternate taps  → pole pushes (get speed)

/** @typedef {typeof import('../config/tuning.js').tuning} Tuning */
/** @typedef {-1 | 1} Side -1 = left pole, 1 = right pole */

/**
 * @typedef {object} PoleAction
 * @property {'hold' | 'sharp' | 'drift' | 'brake'} kind
 * @property {number} turn -1..1
 * @property {number} sharp -1..1
 * @property {number} drift -1..1
 * @property {number} brake 0..1
 */

/**
 * How far a held pole has built up its turn. Also what the robot skiers in scripts/ steer with.
 * @param {Side} side @param {number} held seconds
 * @param {Tuning} t
 * @returns {number} -1..1
 */
export function holdTurn(side, held, t) {
  return side * (t.touch.turnBuild > 0 ? Math.min(1, held / t.touch.turnBuild) : 1);
}

/**
 * Works out what one held finger is doing. FIRST SIMPLE VERSION (Phase 1).
 * @param {Side} side
 * @param {number} dx points moved right since touching down
 * @param {number} dy points moved down since touching down
 * @param {number} held seconds since touching down
 * @param {Tuning} t
 * @returns {PoleAction}
 */
export function classifyPole(side, dx, dy, held, t) {
  const c = t.touch;
  const outward = dx * side;
  if (dy >= c.brakeDrag && dy >= Math.abs(dx)) {
    const frac = Math.min(1, (dy - c.brakeDrag) / Math.max(1, c.brakeFull - c.brakeDrag));
    return { kind: 'brake', turn: 0, sharp: 0, drift: 0, brake: c.brakeStart + (1 - c.brakeStart) * frac };
  }
  const turn = holdTurn(side, held, t);
  const past = (/** @type {number} */ d, /** @type {number} */ from) => Math.min(1, Math.max(0, (d - from) / c.dragBlend));
  const sharp = past(outward, c.sharpDrag), drift = past(-outward, c.driftDrag);
  return { kind: sharp > 0 ? 'sharp' : drift > 0 ? 'drift' : 'hold', turn, sharp: side * sharp, drift: side * drift, brake: 0 };
}

/**
 * Adds up both poles into one set of controls.
 * @param {PoleAction[]} actions one per held finger
 */
export function combinePoles(actions) {
  let turn = 0, sharp = 0, drift = 0, brake = 0;
  for (const a of actions) {
    turn += a.turn; sharp += a.sharp; drift += a.drift;
    brake = Math.max(brake, a.brake);
  }
  const clamp = (/** @type {number} */ v) => Math.max(-1, Math.min(1, v));
  return { turn: clamp(turn), sharp: clamp(sharp), drift: clamp(drift), brake };
}

/**
 * True when a released finger counts as a tap.
 * @param {number} held seconds
 * @param {number} moved points
 * @param {Tuning['touch']} c
 */
export function isTap(held, moved, c) {
  return held <= c.tapTime && moved <= c.tapMove;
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
     * @param {Tuning['push']} p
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
        return p.firstTap;
      }
      if (sameSide) {
        streak = 0;
        return p.sameSide;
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
 * True when a press at `now` pairs with the other side's press at `other` as a jump.
 * @param {number} now seconds
 * @param {number} other seconds (−Infinity if never)
 * @param {number} window seconds
 */
export function isJumpPair(now, other, window) {
  const gap = now - other;
  return gap >= 0 && gap <= window;
}

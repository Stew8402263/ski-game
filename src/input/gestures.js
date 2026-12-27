// Pure gesture maths for GMA-style pole controls, so they can be unit tested.
// Each half of the screen is one ski pole:
//   press and hold        → turn that way (builds, so taps barely steer)
//   slide outward         → sharp turn that way
//   pull inward           → drift turn that way
//   drag down             → brake
//   quick alternate taps  → pole pushes (get speed)

/** @typedef {typeof import('../config/tuning.js').tuning} Tuning */
/** Seconds of slack for rounding when comparing times. */
export const TINY = 1e-6;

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
 * How far a held pole has built up its turn. It starts a little way in, so the very first
 * step already turns. Also what the robot skiers in scripts/ steer with.
 * @param {Side} side @param {number} held seconds
 * @param {Tuning} t
 * @returns {number} -1..1
 */
export function holdTurn(side, held, t) {
  const c = t.touch;
  const built = c.turnBuild > 0 ? Math.min(1, Math.max(0, held) / c.turnBuild) : 1;
  return side * (c.turnStart + (1 - c.turnStart) * built);
}

/**
 * Works out what one held finger is doing on the snow. Sliding out or in
 * blends in smoothly, and a deliberate slide doesn't wait for the turn to
 * build. Pulling down brakes instead, when it's the bigger part of the drag;
 * a pole sticks to braking or turning until the drag clearly says otherwise,
 * so a diagonal drag doesn't flicker between them.
 * @param {Side} side
 * @param {number} dx points moved right since touching down
 * @param {number} dy points moved down since touching down
 * @param {number} held seconds since touching down
 * @param {Tuning} t
 * @param {PoleAction['kind']} [was] what this pole was doing on the last step
 * @returns {PoleAction}
 */
export function classifyPole(side, dx, dy, held, t, was = 'hold') {
  const c = t.touch;
  const outward = dx * side, across = Math.abs(dx);
  const braking = was === 'brake', sliding = was === 'sharp' || was === 'drift';
  if (dy >= c.brakeDrag * (braking ? c.stick : 1) && (braking ? dy >= across * c.stick : dy * (sliding ? c.stick : 1) >= across)) {
    const frac = Math.min(1, Math.max(0, dy - c.brakeDrag) / Math.max(1, c.brakeFull - c.brakeDrag));
    return { kind: 'brake', turn: 0, sharp: 0, drift: 0, brake: c.brakeStart + (1 - c.brakeStart) * frac };
  }
  const past = (/** @type {number} */ d, /** @type {number} */ from) => Math.min(1, Math.max(0, (d - from) / c.dragBlend));
  const sharp = past(outward, c.sharpDrag), drift = past(-outward, c.driftDrag);
  const turn = Math.max(Math.abs(holdTurn(side, held, t)), sharp, drift);
  return {
    kind: sharp > 0 ? 'sharp' : drift > 0 ? 'drift' : 'hold',
    turn: side * turn, sharp: side * sharp, drift: side * drift, brake: 0,
  };
}

/**
 * How much a press steers while you're in a pushing rhythm: only a little at
 * first, so the taps don't wag the skis, then growing to a normal turn if it
 * turns out to be a hold.
 * @param {number} held seconds
 * @param {Tuning['touch']} c
 * @returns {number} 0..1
 */
export function pushSoftness(held, c) {
  const grown = c.turnBuild > 0 ? Math.min(1, Math.max(0, held - c.tapTime) / c.turnBuild) : held > c.tapTime ? 1 : 0;
  return c.pushSteer + (1 - c.pushSteer) * grown;
}

/**
 * Adds up both poles into one set of controls. One pole braking wins over
 * turning. Two poles turning opposite ways cancel out, and what's left of the
 * sharp or drift part can never be more than the turn it belongs to.
 * @param {PoleAction[]} actions one per held pole
 */
export function combinePoles(actions) {
  let turn = 0, sharp = 0, drift = 0, brake = 0;
  for (const a of actions) {
    turn += a.turn; sharp += a.sharp; drift += a.drift;
    brake = Math.max(brake, a.brake);
  }
  if (brake > 0) return { turn: 0, sharp: 0, drift: 0, brake };
  const way = Math.sign(turn), most = Math.min(1, Math.abs(turn));
  const part = (/** @type {number} */ v) => way * Math.min(most, Math.max(0, v * way)) || 0;
  return { turn: way * most || 0, sharp: part(sharp), drift: part(drift), brake };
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
 * strongest, and a streak of good taps builds a bonus. Off the beat, a tap
 * still pushes as much as a first tap.
 */
export function createPushRhythm() {
  /** @type {Side | 0} */
  let lastSide = 0;
  let lastTime = -Infinity;
  let streak = 0;
  /** Taps so far that swapped sides in time, one after another. */
  let swaps = 0;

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
        swaps = 0;
        return p.firstTap;
      }
      if (sameSide) {
        streak = 0;
        swaps = 0;
        return p.sameSide;
      }
      const score = Math.max(0, 1 - Math.abs(interval - p.idealInterval) / p.rhythmWindow);
      streak = score >= 0.5 ? streak + 1 : 0;
      const bonus = 1 + (Math.min(streak, p.rhythmStreak) / Math.max(1, p.rhythmStreak)) * (p.rhythmBonus - 1);
      swaps++;
      return Math.max(p.firstTap, score * bonus);
    },
    /**
     * True when a press now would carry on a pushing rhythm (at least left, right already).
     * @param {Side} side @param {number} time seconds @param {Tuning['push']} p
     */
    carriesOn(side, time, p) {
      return swaps > 0 && side !== lastSide && time - lastTime <= p.idealInterval + p.rhythmWindow;
    },
    reset() {
      lastSide = 0;
      lastTime = -Infinity;
      streak = 0;
      swaps = 0;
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
  return gap >= 0 && gap <= window + TINY;
}

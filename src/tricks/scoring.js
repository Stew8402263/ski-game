// Trick scoring. Pure maths, unit tested.
//   base points from spins (per 180°), flips, rolls, grabs, shifties, spin taps and
//   metres slid on rails and boxes (plus spins on them)
//   cork, rodeo, misty and off-axis tricks get a bonus; so do layout flips
//   different tricks chained on one jump (or a press chain) add ×0.5 each
//   the same trick as on your last jump scores half
//   switch takeoffs get a bonus; the landing grade scales the lot

/** @typedef {import('./naming.js').Trick} Trick */
/** @typedef {typeof import('../config/tuning.js').tuning.scoring} ScoringTuning */
/** @typedef {import('./landing.js').Grade} Grade */

/**
 * Points for one trick before multipliers.
 * @param {Trick} t @param {ScoringTuning} p
 */
export function trickPoints(t, p) {
  if (t.kind === 'shifty') return p.shiftyPoints;
  if (t.kind === 'grab') return p.grabPoints;
  if (t.kind === 'spintap') return p.spinTapPoints;
  if (t.kind === 'rail' || t.kind === 'box') {
    return (t.dist || 0) * (t.kind === 'rail' ? p.railPoints : p.boxPoints) + (t.spin / 180) * p.spinPoints;
  }
  let pts = (t.spin / 180) * p.spinPoints + t.flips * p.flipPoints + t.rolls * p.rollPoints;
  if (t.kind === 'cork' || t.kind === 'rodeo' || t.kind === 'misty' || t.kind === 'offaxis') pts *= p.offAxisBonus;
  if (t.layout) pts *= p.layoutBonus;
  return pts;
}

/**
 * Combo multiplier for this many different tricks.
 * @param {number} distinct @param {ScoringTuning} p
 */
export function comboMultiplier(distinct, p) {
  return 1 + Math.max(0, distinct - 1) * p.comboStep;
}

/** @param {Grade} g @param {ScoringTuning} p */
export function gradeFactor(g, p) {
  return g === 'Perfect' ? p.perfectFactor : g === 'Good' ? p.goodFactor : g === 'Sketchy' ? p.sketchyFactor : 0;
}

/**
 * Scores one jump.
 * @param {object} o
 * @param {Trick[]} o.tricks this jump's tricks
 * @param {string[]} o.chain names of tricks earlier in the same press chain (for the multiplier)
 * @param {string[]} o.lastJump names of tricks on the previous jump (repeats score less)
 * @param {boolean} o.switchTakeoff
 * @param {Grade} o.grade
 * @param {ScoringTuning} o.p
 * @returns {{ points: number, multiplier: number }}
 */
export function scoreJump({ tricks, chain, lastJump, switchTakeoff, grade, p }) {
  let base = 0;
  for (const t of tricks) base += trickPoints(t, p) * (lastJump.includes(t.name) ? p.repeatFactor : 1);
  const distinct = new Set([...chain, ...tricks.map((t) => t.name)]).size;
  let multiplier = comboMultiplier(distinct, p);
  if (switchTakeoff) multiplier *= p.switchBonus;
  return { points: Math.round(base * multiplier * gradeFactor(grade, p)), multiplier };
}

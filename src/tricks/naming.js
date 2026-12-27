// Trick counting and names. Pure maths, unit tested.
//   spins count in 180° steps (180, 360, 540…)
//   flips and rolls count whole turns
// A "segment" is one stretch of the same gesture in the air, with how far the
// skier turned around each of their own axes during it.

/** @typedef {typeof import('../config/tuning.js').tuning} Tuning */

/**
 * @typedef {object} Segment
 * @property {import('./air-gestures.js').AirClass | 'spintap' | 'rail' | 'grab'} cls
 * @property {number} yaw degrees turned around the skier's up axis (signed)
 * @property {number} pitch degrees around their right axis (+ = backwards)
 * @property {number} roll degrees around their back axis
 * @property {number} time seconds the gesture was held
 * @property {number} layout seconds of it spent in layout style
 * @property {number} [dist] rail slides: metres slid
 * @property {number} [feature] rail slides: which rail or box
 * @property {string} [label] rail slides: "Rail", "Long box"…; grabs: 'open' or 'tucked'
 * @property {'rail' | 'box'} [railKind]
 */

/**
 * @typedef {object} Trick
 * @property {string} name e.g. "540", "Double Backflip", "Cork 720"
 * @property {number} spin degrees of spin counted (multiple of 180)
 * @property {number} flips whole flips
 * @property {number} rolls whole rolls
 * @property {string} kind which family it is, for scoring
 * @property {boolean} layout
 * @property {number} [dist] metres slid, for rails and boxes
 */

/**
 * Whole 180° spin steps in `deg` degrees, allowing `tol` short.
 * @param {number} deg @param {number} tol
 */
export function countSpin(deg, tol) {
  return Math.floor((Math.abs(deg) + tol) / 180) * 180;
}

/**
 * Whole turns in `deg` degrees, allowing `tol` short.
 * @param {number} deg @param {number} tol
 */
export function countTurns(deg, tol) {
  return Math.floor((Math.abs(deg) + tol) / 360);
}

/** Our own names for the two grabs: poles apart, and poles together. @type {Record<string, string>} */
export const GRABS = { open: 'Wingspan', tucked: 'Cannonball' };

/** @param {number} n */
function times(n) {
  return n === 1 ? '' : n === 2 ? 'Double ' : n === 3 ? 'Triple ' : n === 4 ? 'Quad ' : `${n}× `;
}

/**
 * The trick a segment adds up to, or null if it didn't finish anything.
 * @param {Segment} seg
 * @param {Tuning['tricks']} t
 * @returns {Trick | null}
 */
export function nameSegment(seg, t) {
  const spin = countSpin(seg.yaw, t.spinTolerance);
  const flips = countTurns(seg.pitch, t.flipTolerance);
  const rolls = countTurns(seg.roll, t.flipTolerance);
  const flipWord = seg.pitch >= 0 ? 'Backflip' : 'Frontflip';
  const layout = seg.layout > seg.time / 2;
  /** @param {string} name @param {string} kind @returns {Trick} */
  const mk = (name, kind) => ({ name, spin, flips, rolls, kind, layout });
  switch (seg.cls) {
    case 'spintap': return mk('Spin Tap', 'spintap');
    case 'rail': {
      const dist = seg.dist || 0;
      if (dist < 0.5) return null;
      const name = `${Math.round(dist)}m ${seg.label || 'Rail'}${spin >= 180 ? ` ${spin}` : ''}`;
      return { ...mk(name, seg.railKind || 'rail'), dist };
    }
    case 'grab': return seg.time >= t.grabMinTime ? mk(GRABS[seg.label || 'open'], 'grab') : null;
    case 'shifty': return seg.time >= t.shiftyMinTime ? mk('Shifty', 'shifty') : null;
    case 'flip':
      if (flips >= 1) return mk(`${layout ? 'Layout ' : ''}${times(flips)}${flipWord}`, 'flip');
      return spin >= 180 ? mk(`${spin}`, 'spin') : null;
    case 'offaxis':
      if (flips >= 1) return mk(`${times(flips)}Off-axis ${flipWord}`, 'offaxis');
      return spin >= 180 ? mk(`${spin}`, 'spin') : null;
    case 'roll':
      return rolls >= 1 ? mk(`${times(rolls)}Roll`, 'roll') : null;
    case 'spin':
      return spin >= 180 ? mk(`${spin}`, 'spin') : null;
    case 'cork':
      return spin >= 180 ? mk(`Cork ${spin}`, 'cork') : null;
    case 'rodeo':
    case 'misty': {
      // The flip and the spin are one tilted turn, so it's counted whole: once round is a 360.
      const word = seg.cls === 'rodeo' ? 'Rodeo' : 'Misty';
      const round = countSpin(Math.hypot(seg.yaw, seg.pitch), t.spinTolerance);
      if (spin >= 180 || (round >= 360 && Math.abs(seg.yaw) > 90)) return { ...mk(`${word} ${round}`, seg.cls), spin: round };
      return flips >= 1 ? mk(`${times(flips)}${flipWord}`, 'flip') : null;
    }
    default: return null;
  }
}

/**
 * Two segments in a row that are the same trick the same way round count as
 * one (e.g. letting go mid-spin and carrying on).
 * @param {Segment} a @param {Segment} b
 */
export function sameTrick(a, b) {
  if (a.cls !== b.cls || a.cls === 'spintap' || a.cls === 'shifty' || a.cls === 'rail' || a.cls === 'grab') return false;
  const sign = (/** @type {Segment} */ s) => Math.sign(s.yaw) * 4 + Math.sign(s.pitch) * 2 + Math.sign(s.roll);
  return sign(a) === sign(b);
}

/**
 * The tricks from one flight's segments, merging repeats of the same gesture.
 * @param {Segment[]} segs
 * @param {Tuning['tricks']} t
 * @returns {Trick[]}
 */
export function tricksFrom(segs, t) {
  /** @type {Segment[]} */
  const merged = [];
  for (const s of segs) {
    const last = merged[merged.length - 1];
    if (last && sameTrick(last, s)) {
      last.yaw += s.yaw; last.pitch += s.pitch; last.roll += s.roll; last.time += s.time; last.layout += s.layout;
    } else {
      merged.push({ ...s });
    }
  }
  /** @type {Trick[]} */
  const out = [];
  for (const s of merged) {
    const trick = nameSegment(s, t);
    if (trick) out.push(trick);
  }
  return out;
}

/**
 * The popup text for a jump's tricks, e.g. "Switch 540 + Backflip".
 * @param {Trick[]} tricks @param {boolean} switchTakeoff
 */
export function comboName(tricks, switchTakeoff) {
  const text = tricks.map((t) => t.name).join(' + ');
  return switchTakeoff && text ? `Switch ${text}` : text;
}

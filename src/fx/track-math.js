// The shape of the mark the skis leave: two thin lines in a carve, a wide
// smear in a drift or a hard stop, broader and softer in powder, and a messy
// trench after a fall. Pure maths, so it's unit tested.

/** @param {number} v */
const clamp01 = (v) => Math.min(1, Math.max(0, v));
/** @param {number} from @param {number} to @param {number} v */
const ramp = (from, to, v) => { const f = clamp01((v - from) / (to - from)); return f * f * (3 - 2 * f); };
const DEG = Math.PI / 180;

/** @typedef {typeof import('../config/tuning.js').tuning} Tuning */

/**
 * One moment of the mark.
 * @typedef {object} Mark
 * @property {number} width of each ski's mark, metres
 * @property {number} gap between the middles of the two, metres
 * @property {number} strength 0..1 of a clean groove
 */

/**
 * How far the skis are turned across the way they're moving, radians (0 = running straight).
 * @param {{ slip: number, brake: number }} s @param {Tuning['brake']} brake
 */
export function acrossAngle(s, brake) {
  return Math.min(Math.PI / 2, Math.max(Math.abs(s.slip), s.brake * brake.skiAngle * DEG));
}

/**
 * @param {{ slip: number, skid: number, brake: number, powder: number }} s
 * @param {Tuning['tracks']} T @param {Tuning['brake']} brake
 * @param {number} stamp extra width left from a landing, metres
 * @param {Mark} out
 */
export function markFor(s, T, brake, stamp, out) {
  const across = acrossAngle(s, brake), slide = Math.sin(across) * ramp(T.smearFromDeg * DEG, T.smearFullDeg * DEG, across);
  const thin = T.carveWidth * (1 + s.powder * T.powderWiden);
  out.width = thin + slide * T.skidWidth + stamp;
  // The feet come closer together, seen along the slide, as the skis turn across it.
  out.gap = T.skiGap * Math.cos(across);
  // A smear is scraped flat rather than cut in, and powder has soft edges.
  out.strength = (1 - slide * (1 - T.skidDarkness)) * (1 - s.powder * T.powderSoft);
  return out;
}

/** How much wider the track starts where you land, metres. @param {number} impact speed into the slope, m/s @param {Tuning['tracks']} T */
export function landingStamp(impact, T) {
  return T.landWidth * ramp(1, 9, impact);
}

/** A repeatable random number, -1..1. @param {number} n @param {number} salt */
function random(n, salt) {
  const v = Math.sin(n * 12.9898 + salt * 78.233) * 43758.5453;
  return (v - Math.floor(v)) * 2 - 1;
}

/**
 * Repeatable roughness for messy marks, -1..1, flowing from lump to lump.
 * @param {number} n which piece @param {number} salt a different number for each use @param {number} [lump] pieces from one lump to the next
 */
export function rough(n, salt, lump = 4) {
  const at = n / lump, i = Math.floor(at), f = at - i, k = f * f * (3 - 2 * f);
  return random(i, salt) * (1 - k) + random(i + 1, salt) * k;
}

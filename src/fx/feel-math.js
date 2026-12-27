// Pure maths for the game feel extras: how loud a sound is at a speed, how
// many puffs a landing throws. Kept free of three.js and the browser so it can be unit tested.

/** @param {number} v */
export const clamp01 = (v) => Math.min(1, Math.max(0, v));

/**
 * 0 at or below `from`, 1 at or above `full`, curved in between
 * (curve above 1 stays quiet longer, below 1 rises sooner).
 * @param {number} speed m/s
 * @param {number} from
 * @param {number} full
 * @param {number} [curve]
 */
export function speedLevel(speed, from, full, curve = 1) {
  if (full <= from) return speed >= full ? 1 : 0;
  return Math.pow(clamp01((speed - from) / (full - from)), curve);
}

/**
 * How many puffs a landing throws up.
 * @param {number} airTime seconds in the air
 * @param {boolean} crash
 * @param {{ minCount: number, countPerSecond: number, maxCount: number, crashCount: number, minAirTime: number }} p
 */
export function puffCount(airTime, crash, p) {
  if (crash) return Math.round(p.crashCount);
  if (airTime < p.minAirTime) return 0;
  return Math.round(Math.min(p.maxCount, p.minCount + p.countPerSecond * airTime));
}

/**
 * How strongly a landing sounds (0 to 1 or a little more), from airtime.
 * @param {number} airTime
 */
export function landingLoudness(airTime) {
  return Math.min(1.2, 0.25 + 0.45 * airTime);
}

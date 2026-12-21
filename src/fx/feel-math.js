// Pure maths for the game feel extras: how loud a sound is at a speed, how
// many puffs a landing throws, how hard the camera shakes and how the shake
// dies away. Kept free of three.js and the browser so it can be unit tested.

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
 * How hard (metres) the camera shakes for a landing.
 * @param {number} airTime
 * @param {boolean} crash
 * @param {{ minAirTime: number, perSecond: number, max: number, crash: number }} sh
 */
export function shakeStrength(airTime, crash, sh) {
  if (crash) return sh.crash;
  return Math.min(sh.max, Math.max(0, (airTime - sh.minAirTime) * sh.perSecond));
}

/**
 * Shake left after `dt` seconds of dying away.
 * @param {number} amp @param {number} decay per second @param {number} dt
 */
export function decayShake(amp, decay, dt) {
  const next = amp * Math.exp(-decay * dt);
  return next < 1e-4 ? 0 : next;
}

/**
 * A wobbly offset for a shake of size `amp` at time `t`. Mixes sines at
 * unrelated rates so it never looks like a regular bounce. Each axis stays
 * within ±amp.
 * @param {number} t seconds
 * @param {number} amp metres
 * @param {number} freq shakes per second
 * @param {{ x: number, y: number, z: number }} out
 */
export function shakeOffset(t, amp, freq, out) {
  const w = t * freq * Math.PI * 2;
  out.x = amp * (0.6 * Math.sin(w * 1.13 + 1.7) + 0.4 * Math.sin(w * 2.31));
  out.y = amp * (0.7 * Math.sin(w) + 0.3 * Math.sin(w * 1.87 + 0.6));
  out.z = amp * (0.5 * Math.sin(w * 0.91 + 3.1) + 0.5 * Math.sin(w * 1.61 + 2.2));
  return out;
}

/**
 * How strongly a landing sounds (0 to 1 or a little more), from airtime.
 * @param {number} airTime
 */
export function landingLoudness(airTime) {
  return Math.min(1.2, 0.25 + 0.45 * airTime);
}

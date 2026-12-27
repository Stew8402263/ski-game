// Pure maths for the game feel extras: how loud a sound is at a speed, how
// many puffs a landing throws, how hard a landing hit, and spotting a pole
// push. Kept free of three.js and the browser so it can be unit tested.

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
 * How hard the skis came down: speed straight into the slope, m/s.
 * @param {{ x: number, y: number, z: number }} was velocity just before
 * @param {{ nx: number, ny: number, nz: number }} s the slope landed on
 */
export function impactOf(was, s) {
  return Math.max(0, -(was.x * s.nx + was.y * s.ny + was.z * s.nz));
}

/**
 * How many puffs a landing throws up: by how hard it hits, not by time in the
 * air, so a long flight onto a steep landing stays quiet.
 * @param {number} impact speed into the slope, m/s
 * @param {boolean} crash
 * @param {{ minCount: number, countPerImpact: number, maxCount: number, crashCount: number, minImpact: number }} p
 */
export function puffCount(impact, crash, p) {
  if (crash) return Math.round(p.crashCount);
  if (impact < p.minImpact) return 0;
  return Math.round(Math.min(p.maxCount, p.minCount + p.countPerImpact * (impact - p.minImpact)));
}

/**
 * How strongly a landing sounds (0 to 1 or a little more).
 * @param {number} impact speed into the slope, m/s
 */
export function landingLoudness(impact) {
  return Math.min(1.2, 0.12 + 0.09 * Math.max(0, impact));
}

/**
 * True when the last step sped the skier up along the skis faster than any
 * slope could: a pole push.
 * @param {number} before speed, m/s @param {number} after @param {number} dt seconds @param {number} gravity
 */
export function isPush(before, after, dt, gravity) {
  return (after - before) / dt > gravity * 1.15;
}

/**
 * How loud each ski sound is, 0..1: a bright hiss on firm snow, a soft hush in
 * powder, a rough scrape when sliding or braking.
 * @param {{ speed: number, skid: number, sideSpeed: number, brake: number, powder: number }} s
 * @param {{ carveFull: number }} t
 * @param {{ hiss: number, hush: number, scrape: number }} out
 */
export function snowSounds(s, t, out) {
  const pace = speedLevel(s.speed, 0.5, t.carveFull, 0.8);
  const slide = clamp01(Math.max((s.skid * s.sideSpeed) / 7, (s.brake * s.speed) / 8));
  out.hiss = pace * (1 - s.powder) * (1 - 0.5 * slide);
  out.hush = pace * s.powder;
  out.scrape = slide * (1 - 0.45 * s.powder);
  return out;
}

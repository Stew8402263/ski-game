// The test slope's shape as pure maths: height and surface direction at any
// point. No Three.js here, so physics and tests can use it directly.
//
import { kickerList, kickerHeight } from './kickers.js';

// World axes: x runs across the slope (right = +x when facing downhill),
// y is up, and downhill is -z. "Distance down the run" s is just -z.

/**
 * @typedef {object} TerrainShape
 * @property {number} length total run length in metres
 * @property {number} width groomed run width in metres
 * @property {number} halfExtent how far left/right the snow goes, metres
 * @property {(x: number, z: number) => number} heightAt
 * @property {(x: number, z: number, out: {x: number, y: number, z: number}) => {x: number, y: number, z: number}} normalAt unit vector up out of the snow
 * @property {(s: number) => number} pitchAt base pitch in degrees at distance s (positive = downhill)
 * @property {{ start: number, end: number }} bumpy where the mogul section is, as distances down the run
 * @property {number[]} rollers distances down the run of each roller
 * @property {import('./kickers.js').Kicker[]} kickers the jumps on the run
 * @property {import('../motion/state.js').Tree[]} [trees] trees, for spin taps (filled in by slope.js)
 * @property {import('./park.js').RailFeature[]} [rails] park rails and boxes (filled in by slope.js)
 */

/** @typedef {typeof import('../config/tuning.js').tuning.slope} SlopeTuning */
/** @typedef {typeof import('../config/tuning.js').tuning.jumps} JumpTuning */

const STEP = 0.5; // profile table spacing in metres
const PAD = 80; // profile extends this far before the top and after the end
const DEG = Math.PI / 180;

/** @param {number} t */
const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/**
 * Lists the run's sections in order, each with a length and pitch.
 * @param {SlopeTuning} p
 */
export function sections(p) {
  return [
    { name: 'gentle', length: p.gentleLength, angle: p.gentleAngle },
    { name: 'medium', length: p.mediumLength, angle: p.mediumAngle },
    { name: 'steep', length: p.steepLength, angle: p.steepAngle },
    { name: 'flat', length: p.flatLength, angle: 0 },
    { name: 'bumpy', length: p.bumpyLength, angle: p.bumpyAngle },
    { name: 'runout', length: p.runoutLength, angle: p.runoutAngle },
  ];
}

/**
 * Builds the slope shape from the tuning numbers.
 * @param {SlopeTuning} p
 * @param {JumpTuning} [jumps] kickers to add (none if left out)
 * @returns {TerrainShape}
 */
export function createTerrainShape(p, jumps) {
  const list = sections(p);
  /** @type {Record<string, { start: number, end: number }>} */
  const where = {};
  let total = 0;
  for (const sec of list) {
    where[sec.name] = { start: total, end: total + sec.length };
    total += sec.length;
  }

  /** Pitch before smoothing. @param {number} s */
  function rawPitch(s) {
    for (const sec of list) if (s < where[sec.name].end) return sec.angle;
    return list[list.length - 1].angle;
  }

  // Table of smoothed pitch, then height, every STEP metres.
  const sMin = -PAD;
  const count = Math.ceil((total + 2 * PAD) / STEP) + 1;
  const raw = new Float64Array(count);
  for (let i = 0; i < count; i++) raw[i] = rawPitch(sMin + i * STEP);
  const sums = new Float64Array(count + 1);
  for (let i = 0; i < count; i++) sums[i + 1] = sums[i] + raw[i];
  const half = Math.max(1, Math.round(p.blendLength / 2 / STEP));
  const pitch = new Float64Array(count);
  for (let i = 0; i < count; i++) {
    const a = Math.max(0, i - half);
    const b = Math.min(count, i + half + 1);
    pitch[i] = (sums[b] - sums[a]) / (b - a);
  }
  const height = new Float64Array(count);
  const top = Math.round(-sMin / STEP); // index of s = 0
  for (let i = top + 1; i < count; i++) {
    const mid = (pitch[i - 1] + pitch[i]) / 2;
    height[i] = height[i - 1] - Math.tan(mid * DEG) * STEP;
  }
  for (let i = top - 1; i >= 0; i--) {
    const mid = (pitch[i + 1] + pitch[i]) / 2;
    height[i] = height[i + 1] + Math.tan(mid * DEG) * STEP;
  }

  /** @param {Float64Array} table @param {number} s */
  function sample(table, s) {
    const f = Math.min(count - 1.000001, Math.max(0, (s - sMin) / STEP));
    const i = Math.floor(f);
    const t = f - i;
    return table[i] + (table[i + 1] - table[i]) * t;
  }

  // Rollers: evenly spaced bumps across the medium section.
  const med = where.medium;
  /** @type {number[]} */
  const rollers = [];
  for (let k = 0; k < p.rollerCount; k++) {
    rollers.push(med.start + ((k + 1) / (p.rollerCount + 1)) * (med.end - med.start));
  }
  const bumpy = where.bumpy;
  const halfW = p.width / 2;
  const fade = 15; // metres over which moguls fade in at each end and edge
  const kickers = jumps ? kickerList(jumps) : [];

  /** @param {number} x @param {number} z */
  function heightAt(x, z) {
    const s = -z;
    let h = sample(height, s);
    const ax = Math.abs(x);
    // Banks rise past the run's edges so you stay on the run.
    if (ax > halfW) {
      const t = (ax - halfW) / p.bankWidth;
      h += p.bankHeight * t * t;
    }
    // Rollers run all the way across.
    for (const r of rollers) {
      const d = (s - r) / p.rollerWidth;
      if (d > -3 && d < 3) h += p.rollerHeight * Math.exp(-d * d);
    }
    // Moguls: a staggered pattern of bumps and dips inside the run.
    if (s > bumpy.start && s < bumpy.end && ax < halfW) {
      const env = smooth((s - bumpy.start) / fade) * smooth((bumpy.end - s) / fade) * smooth((halfW - ax) / fade);
      const k = (2 * Math.PI) / p.mogulSpacing;
      h += p.mogulHeight * 0.5 * env * Math.sin(k * s) * Math.sin(k * x + 0.7 * Math.sin(0.11 * s));
    }
    for (const kk of kickers) h += kickerHeight(kk, x, s);
    return h;
  }

  const e = 0.25;
  return {
    length: total,
    width: p.width,
    halfExtent: halfW + p.bankWidth * 2.4,
    heightAt,
    normalAt(x, z, out) {
      const dx = (heightAt(x + e, z) - heightAt(x - e, z)) / (2 * e);
      const dz = (heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e);
      const len = Math.hypot(dx, 1, dz);
      out.x = -dx / len;
      out.y = 1 / len;
      out.z = -dz / len;
      return out;
    },
    pitchAt: (s) => sample(pitch, s),
    bumpy,
    rollers,
    kickers,
  };
}

/**
 * A plain flat-angled plane, for tests: pitch in degrees, downhill is -z.
 * @param {number} angleDeg
 * @returns {Pick<TerrainShape, 'heightAt' | 'normalAt'>}
 */
export function planeTerrain(angleDeg) {
  const k = Math.tan(angleDeg * DEG);
  const len = Math.hypot(k, 1);
  return {
    heightAt: (_x, z) => k * z,
    normalAt(_x, _z, out) {
      out.x = 0;
      out.y = 1 / len;
      out.z = -k / len;
      return out;
    },
  };
}

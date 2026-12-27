// The sums behind the puffy spray, with no drawing: which side the snow flies
// to, how much of it, where each piece is born along the skier's path, and
// how it flies. A piece's place depends only on when and where it was born,
// never on how many frames were drawn since, so 30 and 60 fps look the same.

/** @typedef {import('../../config/tuning.js').tuning['puffySpray']} PuffTuning */

/**
 * The side the skis throw snow to: the outside of the turn, seen along the way the skier travels.
 * @param {{ turnRate: number, heading: number, vx: number, vz: number }} s
 * @returns {-1 | 0 | 1} 1 = right, -1 = left, 0 = both (braking or sliding straight)
 */
export function throwSide(s) {
  if (Math.abs(s.turnRate) > 0.05) return s.turnRate > 0 ? -1 : 1;
  // Not turning, but the skis lie across the way they slide: they push snow ahead of their flat side.
  const across = s.vx * Math.cos(s.heading) + s.vz * Math.sin(s.heading);
  return Math.abs(across) > 1 ? (across > 0 ? 1 : -1) : 0;
}

/**
 * How strong the streaks behind the skis are, 0..1: fast and straight, on snow.
 * @param {{ airborne: boolean, rail: number, speed: number, fallTimer?: number }} s
 * @param {number} turning how much the turn is throwing, 0..1
 * @param {{ fastFrom: number, fastFull: number }} P
 */
export function straightAmount(s, turning, P) {
  if (s.airborne || s.rail >= 0 || (s.fallTimer ?? 0) > 0) return 0;
  const t = Math.min(1, Math.max(0, (s.speed - P.fastFrom) / Math.max(0.1, P.fastFull - P.fastFrom)));
  return t * t * (3 - 2 * t) * (1 - Math.min(1, turning * 1.5));
}

/**
 * Evenly spaced births along the path. Keeps what's left over for the next frame.
 * @param {number} spacing metres between births
 */
export function createSpacer(spacing) {
  let left = 0;
  return {
    spacing,
    /**
     * @param {number} moved metres travelled this frame
     * @param {(share: number) => void} born called for each birth, with how far along this frame's path it is (0..1)
     */
    step(moved, born) {
      let at = this.spacing - left;
      for (; at <= moved; at += this.spacing) born(at / moved);
      left = moved - (at - this.spacing);
    },
    reset() { left = 0; },
  };
}

/**
 * How far something thrown has gone after `t` seconds in thick air: it slows
 * down sideways, and sinks at a steady speed in the end.
 * @param {number} v its speed at the start @param {number} pull gravity (0 sideways) @param {number} drag per second @param {number} t
 */
export function flown(v, pull, drag, t) {
  const sink = -pull / drag;
  return sink * t + ((v - sink) * (1 - Math.exp(-drag * t))) / drag;
}

/** How big a puff is, as a share of its full size. @param {number} t seconds old @param {{ swell: number, startSize: number }} P */
export function swollen(t, P) {
  const k = 1 - Math.min(1, t / Math.max(0.01, P.swell));
  return P.startSize + (1 - P.startSize) * (1 - k * k * k) + 0.12 * Math.max(0, t - P.swell);
}

/** How much of a puff is there, 0..1: comes quickly, thins out over its last part. @param {number} share of its life gone, 0..1 */
export function presence(share) {
  if (share >= 1) return 0;
  const out = Math.max(0, (share - 0.5) / 0.5);
  return Math.min(1, share / 0.04) * (1 - out * out * (3 - 2 * out));
}

/** Repeatable numbers 0..1 for one clump. @param {number} seed */
export function dice(seed) {
  let s = (Math.imul(seed + 1, 0x9e3779b1) ^ 0x5bd1e995) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

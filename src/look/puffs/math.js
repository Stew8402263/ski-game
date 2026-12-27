// The sums behind the puffy spray, with no drawing: how much snow flies and
// how heavily, where each piece is born along the skier's path, and
// how it flies. A piece's place depends only on when and where it was born,
// never on how many frames were drawn since, so 30 and 60 fps look the same.

/** @typedef {import('../../config/tuning.js').tuning['puffySpray']} PuffTuning */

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
 * Evenly spaced births along the path. Keeps what's left over for the next
 * frame, as a share of the spacing, so the spacing may change on the way.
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
      let at = (1 - left) * this.spacing;
      for (; at <= moved; at += this.spacing) born(at / moved);
      left = Math.max(0, 1 - (at - moved) / this.spacing);
    },
    reset() { left = 0; },
  };
}

/**
 * How a clump of puffs differs from a plain turn's: each number is a ×.
 * @typedef {object} Recipe
 * @property {number} puffs how many of them @property {number} size how big @property {number} out how fast outwards @property {number} up how fast upwards
 * @property {number} lasts how long they last @property {number} solid how solid @property {number} chunks how many throw a chunk of snow
 */

/**
 * A wall of snow in a drift or hard stop, more and softer snow in powder, and a low cloud of dust from someone sliding after a fall.
 * @param {number} heavy 0..1 (sprayThrow in plume.js) @param {number} powder 0 groomed .. 1 deep powder @param {boolean} fallen
 * @param {{ wall: number, wallSize: number, wallUp: number, deep: number, deepSoft: number, dust: number }} P
 * @param {Recipe} out
 */
export function clumpRecipe(heavy, powder, fallen, P, out) {
  if (fallen) {
    Object.assign(out, { puffs: P.dust, size: 0.8 + 0.2 * powder, out: 0.45, up: 0.7, lasts: 0.8, solid: 0.6, chunks: 0.4 });
    return out;
  }
  out.puffs = (1 + P.wall * heavy) * (1 + P.deep * powder);
  out.size = (1 + P.wallSize * heavy) * (1 + 0.5 * P.deep * powder);
  out.up = (1 + P.wallUp * heavy) * (1 + 0.4 * P.deepSoft * powder);
  out.out = (1 + 0.35 * heavy) * (1 - 0.3 * P.deepSoft * powder); // light snow stops sooner
  out.lasts = 1 + 0.5 * P.deepSoft * powder;
  out.solid = 1 - 0.3 * P.deepSoft * powder;
  out.chunks = 1 - 0.35 * powder; // deep snow breaks into fewer lumps
  return out;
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

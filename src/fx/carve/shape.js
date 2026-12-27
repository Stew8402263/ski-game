// The shape a pair of skis presses into the snow: how wide, how deep, the
// ridge left between the two grooves, and how much snow is pushed up on each
// side, from what the skier is doing. Also how a track sinks away with age.
// Pure maths, no Three.js, so it's easy to test.
//
// The pair is one shape, not two on top of each other: a ridge narrower than
// the map's points would come out as a dotted line, so between the grooves it
// gets lower instead of thinner.
//
// How wide the marks are and how far apart comes from track-math.js, as for
// the ribbon that shows further away, so the two match where they meet.
import { acrossAngle, markFor } from '../track-math.js';

/** @typedef {typeof import('../../config/tuning-carve.js').carveTuning.carve} CarveTuning */
/** @typedef {typeof import('../../config/tuning.js').tuning} Tuning */

/**
 * What the skier is doing to the snow.
 * @typedef {object} Move
 * @property {number} carve how hard they carve, -1 (to the left) to 1 (to the right)
 * @property {number} smear how much the skis scrape sideways, 0 to 1
 * @property {number} push which side a skid pushes the snow to, -1 (left) to 1 (right)
 * @property {number} impact 1 = just landed hard, 0 = not
 * @property {number} powder 0 = groomed, 1 = deep
 * @property {number} fallen 1 = the body ploughs through the snow, 0 = on skis
 * @property {number} width each ski's mark, metres
 * @property {number} gap between the middles of the two, metres
 */

/**
 * The track of both skis together.
 * @typedef {object} Press
 * @property {number} half half its width, from outside to outside, metres
 * @property {number} depth 0 to 1
 * @property {number} ridge how much of the snow between the skis still stands, 0 to 1
 * @property {number} left snow pushed up on the left, 0 to 1
 * @property {number} right and on the right
 */

const clamp01 = (/** @type {number} */ v) => Math.min(1, Math.max(0, v));
const mix = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ k) => a + (b - a) * k;
const smooth = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ v) => {
  const k = clamp01((v - a) / Math.max(1e-6, b - a));
  return k * k * (3 - 2 * k);
};

/** @returns {Move} */
export const stillMove = () => ({ carve: 0, smear: 0, push: 0, impact: 0, powder: 0, fallen: 0, width: 0, gap: 0 });
const mark = { width: 0, gap: 0, strength: 0 };

/** How much the skis scrape sideways, 0 to 1: what widens the mark in markFor. @param {{ slip: number, brake: number }} s @param {Pick<Tuning, 'tracks' | 'brake'>} tuning */
function slideOf(s, { tracks: T, brake }) {
  const across = acrossAngle(s, brake), rad = Math.PI / 180;
  return Math.sin(across) * smooth(T.smearFromDeg * rad, T.smearFullDeg * rad, across);
}

/**
 * Reads the skier's state.
 * @param {Pick<import('../../motion/state.js').SkierState, 'edge' | 'slip' | 'skid' | 'brake' | 'powder' | 'heading' | 'vx' | 'vz'>} s
 * @param {number} drop how much lower the snow is on the skier's right than on their left, per metre
 * @param {number} dent extra width left from a landing, metres @param {boolean} fallen
 * @param {Pick<Tuning, 'tracks' | 'brake' | 'carve'>} tuning @param {Move} out
 */
export function readMove(s, drop, dent, fallen, tuning, out) {
  const T = tuning.tracks, C = tuning.carve;
  markFor(s, T, tuning.brake, dent, mark);
  out.width = fallen ? T.crashWidth : mark.width;
  out.gap = fallen ? 0 : mark.gap;
  out.smear = fallen ? 1 : slideOf(s, tuning);
  out.carve = Math.min(1, Math.max(-1, s.edge / (C.edgeFullDeg * (Math.PI / 180)))) * (1 - out.smear);
  out.impact = fallen ? 0 : clamp01(dent / Math.max(0.01, T.landWidth));
  out.powder = s.powder;
  out.fallen = fallen ? 1 : 0;
  // Skis turned right of the way they slide push the snow to the left (riding switch too). Snow also falls downhill.
  const speed = Math.hypot(s.vx, s.vz);
  let side = 0;
  if (speed > 0.3 && !fallen) {
    const hx = Math.sin(s.heading), hz = -Math.cos(s.heading), ahead = s.vx * hx + s.vz * hz;
    side = ((s.vx * hz - s.vz * hx) / speed) * (ahead < 0 ? -1 : 1);
  }
  out.push = Math.min(1, Math.max(-1, drop * 1.5 - side));
  return out;
}

/** Moves `now` a share `k` of the way to `to`. @param {Move} now @param {Move} to @param {number} k */
export function easeMove(now, to, k) {
  for (const key of /** @type {(keyof Move)[]} */ (Object.keys(now))) now[key] = mix(now[key], to[key], k);
}

/** What the skis (or the skier) press. @param {Move} m @param {CarveTuning} C @param {Press} out */
export function skiPress(m, C, out) {
  const hard = Math.abs(m.carve), outer = m.carve > 0 ? -1 : 1; // a turn to the right pushes to the left
  out.half = ((m.gap + m.width) / 2) * (1 + hard * C.carveWiden);
  out.depth = clamp01(mix(mix(mix(mix(C.straightDepth, 1, hard), C.skidDepth, m.smear), C.fallDepth, m.fallen), 1, m.impact));
  // Between two thin lines the snow stands as it was. Where the marks run together, powder slumps into a low ridge and a scrape leaves none.
  const room = Math.max(smooth(0, 0.12, m.gap - m.width), m.powder * C.powderRidge);
  out.ridge = room * mix(1, C.carveRidge, Math.max(hard * (1 - m.powder), m.impact)) * (1 - clamp01(m.smear * 1.5));
  const berm = mix(C.straightBerm, 1, Math.max(hard, m.smear, m.impact));
  const lean = Math.min(1, Math.max(-1, outer * hard + m.push * m.smear)) * C.outside;
  out.left = berm * (1 - Math.max(0, lean));
  out.right = berm * (1 + Math.min(0, lean));
  return out;
}

/** The shape across a track: 1 in it, 0 outside. @param {number} d metres from its middle @param {number} half @param {number} wall */
export const grooveAcross = (d, half, wall) => 1 - smooth(half - wall / 2, half + wall / 2, d);
/** And of the ridge along its middle: 1 at the top. @param {number} d @param {number} width */
export const ridgeAcross = (d, width) => 1 - smooth(width * 0.1, width * 0.5, d);
/** And of the berm beside it: steep on the inside, trailing off outside. @param {number} d @param {number} half @param {number} width */
export const bermAcross = (d, half, width) => {
  const t = (d - half) / width;
  return smooth(0, 0.35, t) * (1 - smooth(0.35, 1, t));
};
/** How far from its middle a track with its berms reaches. @param {number} half @param {number} wall @param {number} bermWidth */
export const reach = (half, wall, bermWidth) => half + Math.max(wall / 2, bermWidth);

/** What's left of a groove at an age (0 = new, 1 = the end of its life): the same as the ribbon's (look/snow.js). @param {number} age */
export const grooveLeft = (age) => clamp01(1 - age) * clamp01(1 - age * age);
/** And of its berms, which sink sooner. @param {number} age @param {CarveTuning} C */
export const bermLeft = (age, C) => grooveLeft(age) * (1 - smooth(0, C.bermLife, age));

/** The same in GLSL. */
export const shapeGlsl = /* glsl */ `
  float grooveAcross(float d, float h, float wall) { return 1.0 - smoothstep(h - wall * 0.5, h + wall * 0.5, d); }
  float ridgeAcross(float d, float width) { return 1.0 - smoothstep(width * 0.1, width * 0.5, d); }
  float bermAcross(float d, float h, float width) {
    float t = (d - h) / width;
    return smoothstep(0.0, 0.35, t) * (1.0 - smoothstep(0.35, 1.0, t));
  }`;

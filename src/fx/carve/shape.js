// The shape a pair of skis presses into the snow: how wide, how deep, the
// ridge left between the two grooves, and how much snow is pushed up on each
// side, from what the skier is doing. Also how a track sinks away with age.
// Pure maths, no Three.js, so it's easy to test.
//
// The pair is one shape, not two on top of each other: a ridge narrower than
// the map's points would come out as a dotted line, so between the grooves it
// gets lower instead of thinner.

/** @typedef {typeof import('../../config/tuning-carve.js').carveTuning.carve} CarveTuning */

/**
 * What the skier is doing to the snow.
 * @typedef {object} Move
 * @property {number} carve how hard they carve, -1 (to the left) to 1 (to the right)
 * @property {number} smear how much the skis scrape sideways, 0 to 1
 * @property {number} push which side a skid pushes the snow to, -1 (left) to 1 (right)
 * @property {number} impact 1 = just landed hard, 0 = not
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
export const stillMove = () => ({ carve: 0, smear: 0, push: 0, impact: 0 });

/**
 * Reads the skier's state.
 * @param {Pick<import('../../skier/physics.js').SkierState, 'turnRate' | 'sideSpeed' | 'brake' | 'fallTimer' | 'heading' | 'vx' | 'vz'>} s
 * @param {number} drop how much lower the snow is on the skier's right than on their left, per metre
 * @param {CarveTuning} C @param {Move} out
 */
export function readMove(s, drop, C, out) {
  const speed = Math.hypot(s.vx, s.vz);
  // How far the skis point from the way they go: hard turns slip by 20 to 30 degrees and still cut two grooves; more scrapes the snow flat.
  const slip = speed > 0.3 ? s.sideSpeed / Math.max(speed, s.sideSpeed) : 0;
  // Lying in the snow after a fall, the whole skier scrapes along.
  out.smear = s.fallTimer > 0 ? 1 : Math.max(smooth(C.skidFrom, C.skidFull, slip), clamp01(s.brake));
  out.carve = Math.min(1, Math.max(-1, s.turnRate / C.turnFull)) * clamp01(speed / C.speedFull) * (1 - out.smear);
  // Skis turned right of the way they slide push the snow to the left (riding switch too). Snow also falls downhill.
  let side = 0;
  if (speed > 0.3) {
    const hx = Math.sin(s.heading), hz = -Math.cos(s.heading), ahead = s.vx * hx + s.vz * hz;
    side = ((s.vx * hz - s.vz * hx) / speed) * (ahead < 0 ? -1 : 1);
  }
  out.push = Math.min(1, Math.max(-1, drop * 1.5 - side));
  return out;
}

/** Moves `now` a share `k` of the way to `to`. @param {Move} now @param {Move} to @param {number} k */
export function easeMove(now, to, k) {
  now.carve = mix(now.carve, to.carve, k);
  now.smear = mix(now.smear, to.smear, k);
  now.push = mix(now.push, to.push, k);
  now.impact = mix(now.impact, to.impact, k);
}

/**
 * What the two skis press.
 * @param {Move} m @param {CarveTuning} C @param {number} gap metres between the skis' middles
 * @param {number} skidWidth how much a full skid widens a groove (m) @param {Press} out
 */
export function skiPress(m, C, gap, skidWidth, out) {
  const hard = Math.abs(m.carve), outer = m.carve > 0 ? -1 : 1; // a turn to the right pushes to the left
  out.half = (gap + C.width * (1 + hard * C.carveWiden) + m.smear * skidWidth + m.impact * C.landingWiden) / 2;
  out.depth = clamp01(mix(mix(mix(C.straightDepth, 1, hard), C.skidDepth, m.smear), 1, m.impact));
  // Wide apart the ridge stands as high as the snow; skis close together leave less of it.
  const room = smooth(C.width * 0.6, C.width * 1.5, gap);
  out.ridge = room * mix(1, C.carveRidge, Math.max(hard, m.impact)) * (1 - m.smear);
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

/** What's left of a groove at an age (0 = new, 1 = the end of its life). @param {number} age @param {CarveTuning} C */
export const grooveLeft = (age, C) => 1 - smooth(C.fadeStart, 1, age);
/** And of its berms, which sink sooner. @param {number} age @param {CarveTuning} C */
export const bermLeft = (age, C) => 1 - smooth(Math.min(C.fadeStart, C.bermLife) * 0.6, C.bermLife, age);

/** The same in GLSL. */
export const shapeGlsl = /* glsl */ `
  float grooveAcross(float d, float h, float wall) { return 1.0 - smoothstep(h - wall * 0.5, h + wall * 0.5, d); }
  float ridgeAcross(float d, float width) { return 1.0 - smoothstep(width * 0.1, width * 0.5, d); }
  float bermAcross(float d, float h, float width) {
    float t = (d - h) / width;
    return smoothstep(0.0, 0.35, t) * (1.0 - smoothstep(0.35, 1.0, t));
  }`;

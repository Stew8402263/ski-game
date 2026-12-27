// The view from behind (the default): high up behind the skier, looking
// steeply down the hill, so they travel up the screen. The rig turns it
// slowly with the general direction of travel.

/** @typedef {typeof import('../config/tuning.js').tuning['camBehind']} BehindTuning */
/** @typedef {typeof import('../config/tuning.js').tuning['camFront']} FrontTuning */

/**
 * How a view frames the skier on a screen shape.
 * @typedef {object} Frame
 * @property {number} fov vertical field of view, degrees
 * @property {number} sx where the skier is drawn: 0 left .. 1 right
 * @property {number} sy 0 top .. 1 bottom
 * @property {number} slant degrees the travel runs off straight up or down the screen (+ = toward the right)
 */

/**
 * The framing for a tall or a wide screen.
 * @param {BehindTuning | FrontTuning} c @param {boolean} tall @param {Frame} out
 */
export function viewFrame(c, tall, out) {
  out.fov = tall ? c.fovTall : c.fovWide;
  out.sy = tall ? c.skierTall : c.skierWide;
  // Diagonal travel starts from the left of the middle, so there's more to see ahead.
  out.sx = tall ? 0.5 : c.skierAcross;
  out.slant = tall ? 0 : c.slantDeg;
  return out;
}

/**
 * Where the camera looks for a direction of travel: its yaw and look-down angle, radians.
 * @param {number} travel general direction, radians
 * @param {number} slopeDeg how steeply the snow drops away ahead
 * @param {number} slantDeg
 * @param {BehindTuning} c
 * @param {{ yaw: number, pitch: number }} out
 */
export function behindAim(travel, slopeDeg, slantDeg, c, out) {
  out.yaw = travel - (slantDeg * Math.PI) / 180;
  // Steeper hills get a steeper look, so the snow ahead isn't seen edge-on.
  out.pitch = (Math.min(c.maxPitchDeg, Math.max(c.minPitchDeg, c.pitchDeg + slopeDeg * c.slopeShare)) * Math.PI) / 180;
  return out;
}

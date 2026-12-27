// The view from in front: high up downhill of the skier, looking back up the
// mountain, so they travel down the screen toward you.

/**
 * @param {number} travel general direction, radians
 * @param {number} slopeDeg how steeply the snow drops away ahead of the skier (it rises behind them)
 * @param {number} slantDeg
 * @param {import('./behind-view.js').FrontTuning} c
 * @param {{ yaw: number, pitch: number }} out
 */
export function frontAim(travel, slopeDeg, slantDeg, c, out) {
  out.yaw = travel + Math.PI + (slantDeg * Math.PI) / 180;
  out.pitch = (Math.min(c.maxPitchDeg, Math.max(c.minPitchDeg, c.pitchDeg + slopeDeg * c.slopeShare)) * Math.PI) / 180;
  return out;
}

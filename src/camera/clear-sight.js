// Keeps the hill out of the camera's way: how steeply the camera must look
// down so that no snow stands between it and the skier.

/** Where along the line to look, as shares of the way from the skier to the camera. */
const SPOTS = [0.12, 0.25, 0.4, 0.55, 0.7, 0.85, 1];

/**
 * @param {(x: number, z: number) => number} groundAt
 * @param {number} x @param {number} y @param {number} z the watched point
 * @param {number} yaw the way the camera looks, radians
 * @param {number} pitch the look-down angle it wants, radians
 * @param {number} distance metres
 * @param {number} clearance metres to keep above the snow under the camera (less nearer the skier)
 * @returns {number} the look-down angle needed, radians (`pitch` when nothing is in the way)
 */
export function clearPitch(groundAt, x, y, z, yaw, pitch, distance, clearance) {
  const flat = Math.max(1, Math.cos(pitch) * distance), dx = -Math.sin(yaw) * flat, dz = Math.cos(yaw) * flat;
  let need = pitch;
  for (const f of SPOTS) {
    const over = groundAt(x + dx * f, z + dz * f) + clearance * Math.min(1, f * 1.5) - y;
    need = Math.max(need, Math.atan2(over, flat * f));
  }
  return need;
}

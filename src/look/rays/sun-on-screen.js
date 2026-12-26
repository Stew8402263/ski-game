// Where the sun is on the screen, and how much of its beams that leaves.
// Pure maths, unit tested.

/** Smoothly from 0 at `a` to 1 at `b`. @param {number} a @param {number} b @param {number} v */
export function smooth(a, b, v) {
  const t = Math.min(1, Math.max(0, (v - a) / Math.max(1e-6, b - a)));
  return t * t * (3 - 2 * t);
}

/**
 * How strong the beams are for a sun at (x, y): all of it while the sun is on
 * the screen, easing to exactly 0 once it's `reach` past an edge.
 * @param {number} x −1 (left edge) to 1 (right) @param {number} y −1 (bottom) to 1 (top) @param {number} reach
 */
export const sunFade = (x, y, reach) => 1 - smooth(0, reach, Math.max(Math.abs(x), Math.abs(y)) - 1);

/**
 * The sun's place on the screen, −1 to 1, or null when it's behind the camera.
 * @param {import('three').Camera} camera with its matrices up to date
 * @param {{ x: number, y: number, z: number }} dir towards the sun
 * @param {{ x: number, y: number }} out
 */
export function sunOnScreen(camera, dir, out) {
  const v = camera.matrixWorldInverse.elements, p = camera.projectionMatrix.elements;
  // The sun is so far off that only its direction counts.
  const x = v[0] * dir.x + v[4] * dir.y + v[8] * dir.z;
  const y = v[1] * dir.x + v[5] * dir.y + v[9] * dir.z;
  const z = v[2] * dir.x + v[6] * dir.y + v[10] * dir.z;
  if (z > -0.02) return null;
  out.x = (p[0] * x + p[8] * z) / -z;
  out.y = (p[5] * y + p[9] * z) / -z;
  return out;
}

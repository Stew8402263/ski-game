// Sunbeams: not built yet, so nothing is drawn. world-look.js makes this and
// post.js will ask it for its picture.

/**
 * @typedef {object} Rays
 * @property {boolean} active whether the beams are being drawn this frame (false must cost nothing)
 * @property {(camera: import('three').Camera, focus: import('three').Vector3, frameTime: number) => void} update each frame, after the camera and light
 */

/** @returns {Rays} */
export function createRays() {
  return { active: false, update() {} };
}

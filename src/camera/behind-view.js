// The view from behind (the default): high up behind the skier, looking
// steeply down the hill, so they travel up the screen. The rig turns it
// slowly with the general direction of travel.
import { orbitOffset, aimTilt } from './framing.js';

/**
 * @typedef {object} PoseInput
 * @property {import('three').Vector3} focus smoothed skier position
 * @property {number} yaw smoothed travel direction, radians
 * @property {number} scale zoom × layout distance scale
 * @property {number} pull extra metres from speed and big air
 * @property {number} slopeDeg how steeply the snow drops away ahead, degrees (smoothed)
 * @property {boolean} tall tall screen (upright) or wide (sideways)
 * @property {(x: number, z: number) => number} groundAt snow height
 */

/**
 * @typedef {object} Pose
 * @property {import('three').Vector3} position where the camera wants to be
 * @property {import('three').Vector3} look the point it aims at
 * @property {number} tilt extra upward tilt after aiming, radians
 * @property {number} fov vertical field of view, degrees
 */

/**
 * @param {PoseInput} p
 * @param {typeof import('../config/tuning.js').tuning['camBehind']} c
 * @param {number} aimHeight metres above the skier's feet
 * @param {Pose} out
 */
export function behindPose(p, c, aimHeight, out) {
  const fov = p.tall ? c.fovTall : c.fovWide;
  // The look-down angle is measured from the snow, like GMA's, so steep and
  // gentle slopes look the same; never past straight down.
  const pitch = Math.min(c.maxPitchDeg, c.pitchDeg + p.slopeDeg);
  const o = orbitOffset(p.yaw, pitch, c.distance * p.scale + p.pull);
  out.position.set(p.focus.x + o.x, p.focus.y + o.y, p.focus.z + o.z);
  out.look.copy(p.focus);
  out.look.y += aimHeight;
  out.tilt = aimTilt(p.tall ? c.skierTall : c.skierWide, fov);
  out.fov = fov;
  return out;
}

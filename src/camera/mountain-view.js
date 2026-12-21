// Mountain view (the default, GMA-style): high up, looking steeply down at
// the skier (the angle is measured from the snow), who sits centred and below the middle of the screen. The rig
// turns it lazily with your direction of travel and pulls it back at speed.
import { orbitOffset, aimTilt } from './framing.js';

/**
 * @typedef {object} PoseInput
 * @property {import('three').Vector3} focus smoothed skier position
 * @property {number} yaw smoothed travel direction, radians
 * @property {number} scale zoom × layout distance scale
 * @property {number} pull extra metres from speed (Mountain view only)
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
 * @param {typeof import('../config/tuning.js').tuning['mountainView']} c
 * @param {Pose} out
 */
export function mountainPose(p, c, out) {
  const fov = p.tall ? c.fovTall : c.fovWide;
  // The look-down angle is measured from the snow, like GMA's, so steep and
  // gentle slopes look the same; never past straight down.
  const pitch = Math.min(c.maxPitchDeg, c.pitchDeg + p.slopeDeg);
  const o = orbitOffset(p.yaw, pitch, c.distance * p.scale + p.pull);
  out.position.set(p.focus.x + o.x, p.focus.y + o.y, p.focus.z + o.z);
  out.look.copy(p.focus);
  out.look.y += c.aimHeight;
  out.tilt = aimTilt(p.tall ? c.skierScreenTall : c.skierScreenWide, fov);
  out.fov = fov;
  return out;
}

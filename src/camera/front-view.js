// The view from in front: high up downhill of the skier, looking back up the
// mountain, so they travel down the screen toward you.
import { orbitOffset, aimTilt } from './framing.js';

/**
 * @param {import('./behind-view.js').PoseInput} p
 * @param {typeof import('../config/tuning.js').tuning['camFront']} c
 * @param {number} aimHeight metres above the skier's feet
 * @param {import('./behind-view.js').Pose} out
 */
export function frontPose(p, c, aimHeight, out) {
  const fov = p.tall ? c.fovTall : c.fovWide;
  // Measured from the snow, which rises away from the camera here.
  const pitch = Math.min(c.maxPitchDeg, Math.max(20, c.pitchDeg - p.slopeDeg));
  const o = orbitOffset(p.yaw + Math.PI, pitch, c.distance * p.scale + p.pull);
  out.position.set(p.focus.x + o.x, p.focus.y + o.y, p.focus.z + o.z);
  out.look.copy(p.focus);
  out.look.y += aimHeight;
  out.tilt = aimTilt(p.tall ? c.skierTall : c.skierWide, fov);
  out.fov = fov;
  return out;
}

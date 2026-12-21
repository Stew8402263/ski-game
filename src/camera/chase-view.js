// Chase view: low and behind the skier, looking where you're going. It
// follows your direction of travel, so riding switch keeps it behind your path.

/**
 * @param {import('./mountain-view.js').PoseInput} p
 * @param {typeof import('../config/tuning.js').tuning['chaseView']} c
 * @param {import('./mountain-view.js').Pose} out
 */
export function chasePose(p, c, out) {
  const fx = Math.sin(p.yaw), fz = -Math.cos(p.yaw);
  const behind = c.behind * p.scale, above = c.above * p.scale;
  out.position.set(p.focus.x - fx * behind, p.focus.y + above, p.focus.z - fz * behind);
  const lx = p.focus.x + fx * c.lookAhead, lz = p.focus.z + fz * c.lookAhead;
  // Look at the snow ahead, but never above the skier, so steep drops stay in view.
  out.look.set(lx, Math.min(p.focus.y, p.groundAt(lx, lz)) + c.lookHeight, lz);
  out.tilt = 0;
  out.fov = p.tall ? c.fovTall : c.fovWide;
  return out;
}

// How the skis meet the snow: the slope averaged along the length of the
// skis, so small bumps don't make the skier jitter. Pure maths.

/** @typedef {import('../state.js').Terrain} Terrain */
/** @typedef {{ x: number, y: number, z: number }} Vec */

const a = { x: 0, y: 1, z: 0 };

/**
 * The slope's normal under the skis: the average of five spots from tail to tip.
 * @param {Terrain} terrain
 * @param {number} x @param {number} z the middle of the skis
 * @param {number} heading way the skis point
 * @param {number} length metres to average over
 * @param {Vec} out
 * @returns {Vec}
 */
export function slopeUnder(terrain, x, z, heading, length, out) {
  const fx = Math.sin(heading) * length * 0.25, fz = -Math.cos(heading) * length * 0.25;
  let nx = 0, ny = 0, nz = 0;
  for (let i = -2; i <= 2; i++) {
    terrain.normalAt(x + fx * i, z + fz * i, a);
    nx += a.x; ny += a.y; nz += a.z;
  }
  const l = Math.hypot(nx, ny, nz) || 1;
  out.x = nx / l; out.y = ny / l; out.z = nz / l;
  return out;
}

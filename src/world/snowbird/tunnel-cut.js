// The Peruvian Tunnel's entrances: the ground is only known every 8 m, so
// on its own the slope would bury the belt right at the portal. Each end
// gets a cut into the hillside instead: a level floor running in along the
// tunnel, with steep sides, ending at the portal's mouth. Pure; unit tested.

/** @typedef {Pick<import('./heightfield.js').Heightfield, 'xMin' | 'zMin' | 'cell' | 'nx' | 'nz' | 'heightAt' | 'lower'>} CutGround */
/** @typedef {{ x: number, z: number }} Spot */

/** The cut's sides rise this many metres per metre out from the floor. */
const WALL_SLOPE = 2;

/**
 * Lowers the ground into a cut that runs `length` metres from `at` towards
 * `toward` (the other end of the tunnel), its floor following the straight
 * line between the two ends. Never raises the ground, and leaves everything
 * behind `at` alone.
 * @param {CutGround} hf
 * @param {Spot} at the end of the tunnel you board or get off at
 * @param {Spot} toward the other end
 * @param {{ length: number, halfWidth: number }} o metres
 */
export function carvePortalCut(hf, at, toward, o) {
  const y0 = hf.heightAt(at.x, at.z), y1 = hf.heightAt(toward.x, toward.z);
  const L = Math.hypot(toward.x - at.x, toward.z - at.z) || 1;
  const ux = (toward.x - at.x) / L, uz = (toward.z - at.z) / L;
  const slope = (y1 - y0) / L;
  const reach = o.length + o.halfWidth + 60;
  const i0 = Math.floor((at.x - reach - hf.xMin) / hf.cell), i1 = Math.ceil((at.x + reach - hf.xMin) / hf.cell);
  const j0 = Math.floor((at.z - reach - hf.zMin) / hf.cell), j1 = Math.ceil((at.z + reach - hf.zMin) / hf.cell);
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) {
      const x = hf.xMin + i * hf.cell - at.x, z = hf.zMin + j * hf.cell - at.z;
      const t = x * ux + z * uz;
      if (t < 0) continue;
      const w = Math.abs(-x * uz + z * ux);
      const floor = y0 + slope * Math.min(t, o.length);
      hf.lower(i, j, floor + WALL_SLOPE * (Math.max(0, w - o.halfWidth) + Math.max(0, t - o.length)));
    }
  }
}

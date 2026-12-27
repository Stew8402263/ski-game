// How deep the soft snow is: groomed runs are firm, ungroomed runs are partly
// soft, and off the runs it's powder. Pure maths, from the ground's masks.

/** Softness of an ungroomed run (0 groomed .. 1 deep powder). */
const UNGROOMED = 0.5;
/** Metres outside a run where the snow has become deep powder. */
const DEEP_AFTER = 8;

/**
 * @param {{ grid: { nx: number, nz: number, cell: number, xMin: number, zMin: number }, groomMask: Uint8Array, edge: Float32Array }} ground
 * @returns {(x: number, z: number) => number} 0..1, blended smoothly between grid points
 */
export function createPowder({ grid, groomMask, edge }) {
  const { nx, nz, cell, xMin, zMin } = grid;
  const at = new Uint8Array(nx * nz);
  for (let k = 0; k < at.length; k++) {
    const p = edge[k] <= 0 ? (groomMask[k] ? 0 : UNGROOMED) : Math.min(1, 0.3 + 0.7 * (edge[k] / DEEP_AFTER));
    at[k] = Math.round(p * 255);
  }
  return (x, z) => {
    const fx = Math.min(nx - 1.001, Math.max(0, (x - xMin) / cell)), fz = Math.min(nz - 1.001, Math.max(0, (z - zMin) / cell));
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * nx + i;
    return ((at[k] * (1 - u) + at[k + 1] * u) * (1 - v) + (at[k + nx] * (1 - u) + at[k + nx + 1] * u) * v) / 255;
  };
}

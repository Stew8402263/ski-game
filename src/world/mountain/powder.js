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
  // Off the runs the snow deepens steadily from whatever the nearest run has, so crossing an edge never feels like a step.
  const inside = (/** @type {number} */ k) => (groomMask[k] ? 0 : UNGROOMED), reach = Math.ceil(DEEP_AFTER / cell);
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i;
      let p = 1;
      if (edge[k] <= 0) p = inside(k);
      else if (edge[k] < DEEP_AFTER) {
        let from = 0, near = Infinity;
        for (let b = Math.max(0, j - reach); b <= Math.min(nz - 1, j + reach); b++) {
          for (let a = Math.max(0, i - reach); a <= Math.min(nx - 1, i + reach); a++) {
            const m = b * nx + a, d = (a - i) ** 2 + (b - j) ** 2;
            if (edge[m] <= 0 && d < near) { near = d; from = inside(m); }
          }
        }
        p = from + (1 - from) * (edge[k] / DEEP_AFTER);
      }
      at[k] = Math.round(p * 255);
    }
  }
  return (x, z) => {
    const fx = Math.min(nx - 1.001, Math.max(0, (x - xMin) / cell)), fz = Math.min(nz - 1.001, Math.max(0, (z - zMin) / cell));
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * nx + i;
    return ((at[k] * (1 - u) + at[k + 1] * u) * (1 - v) + (at[k + nx] * (1 - u) + at[k + nx + 1] * u) * v) / 255;
  };
}

// Slumping: where a face is steeper than loose rock can stand, some of it
// slides to the foot of the face. Leaves natural scree slopes instead of
// razor-sharp walls. Pure maths.

/**
 * @param {import('./grid.mjs').Grid} g
 * @param {Float32Array} h changed in place @param {Float32Array} fixed protected mask, 0 to 1
 * @param {import('./settings.mjs').BakeSettings['thermal']} s
 * @returns {Float32Array} metres that slid onto each point
 */
export function slump(g, h, fixed, s) {
  const { nx, nz, cell } = g, landed = new Float32Array(h.length), change = new Float32Array(h.length);
  const steps = [1, nx + 1, nx, nx - 1, -1, -nx - 1, -nx, -nx + 1];
  const stand = steps.map((_, m) => s.talus * cell * (m % 2 ? Math.SQRT2 : 1)), over = new Float64Array(8);
  for (let pass = 0; pass < s.passes; pass++) {
    change.fill(0);
    for (let j = 1; j < nz - 1; j++) {
      for (let i = 1; i < nx - 1; i++) {
        const k = j * nx + i;
        if (fixed[k] >= 1) continue;
        let sum = 0, most = 0;
        for (let m = 0; m < 8; m++) {
          const d = h[k] - h[k + steps[m]] - stand[m];
          over[m] = d > 0 && fixed[k + steps[m]] < 1 ? d : 0;
          sum += over[m];
          if (over[m] > most) most = over[m];
        }
        if (!sum) continue;
        const move = most * 0.5 * s.rate * (1 - fixed[k]);
        change[k] -= move;
        for (let m = 0; m < 8; m++) if (over[m]) change[k + steps[m]] += (move * over[m]) / sum;
      }
    }
    for (let k = 0; k < h.length; k++) {
      const c = change[k] * (1 - fixed[k]);
      h[k] += c;
      if (c > 0) landed[k] += c;
    }
  }
  return landed;
}

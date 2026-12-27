// Cuts branching valleys: the rock slowly rises while streams wear it down.
// Every point drains to the run below it (the runs are fixed, like a river
// the mountain drains into), and the more ground drains through a spot, the
// deeper it cuts. That's what makes real mountains' ridges, spurs and
// gullies fork like a tree. Pure maths.
import { bumps } from './grid.mjs';
import { flood, wayDown } from './water.mjs';

/**
 * @param {import('./grid.mjs').Grid} g
 * @param {Float32Array} h rock heights, changed in place
 * @param {object} o
 * @param {Float32Array} o.fixed protected mask, 0 (free) to 1 (never changes)
 * @param {Float32Array} o.rise how much of the full lift each point gets, 0 to 1
 * @param {Float32Array} o.top the highest each point may be (under the gondola cable, or close to protected ground)
 * @param {Float32Array} o.low the lowest
 * @param {Float32Array} o.crags where the rock stands up in cliffs, 0 to 1
 * @param {number} o.start the lodge's grid point
 * @param {() => number} o.chance
 * @param {number} o.seed
 * @param {import('./settings.mjs').BakeSettings['valleys']} s
 */
export function cutValleys(g, h, { fixed, rise, top, low, crags, start, chance, seed }, s) {
  const { nx, nz, cell } = g, n = nx * nz;
  const before = Float32Array.from(h), area = new Float32Array(n), power = new Float32Array(n);
  // Some rock is harder than other rock, so ridges and gullies wander,
  // and it stands up in steeper crags.
  const soft = new Float32Array(n), stands = new Float32Array(n);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const v = s.hardness * bumps((i * cell) / s.hardnessSize, (j * cell) / s.hardnessSize, seed), k = j * nx + i;
    soft[k] = s.cut * Math.exp(2 * v);
    stands[k] = (s.steepest + (s.cragSteepest - s.steepest) * crags[k]) * Math.exp(-v);
  }
  for (let step = 0; step < s.steps; step++) {
    const f = flood(g, h, start, 0.02), down = wayDown(g, f.level, f.from, chance);
    area.fill(cell * cell);
    for (let m = n - 1; m > 0; m--) area[down[f.order[m]]] += area[f.order[m]];
    before.set(h);
    // From the lodge up, so each point knows how low the one below it ended.
    for (let m = 1; m < n; m++) {
      const k = f.order[m], free = 1 - fixed[k];
      if (free <= 0) continue;
      const q = down[k], far = cell * ((k - q) % nx && Math.abs(k - q) > 1 ? Math.SQRT2 : 1);
      const bite = (soft[k] * Math.max(0, area[k] - s.gathers) ** s.areaPower) / far;
      let v = (f.level[k] + s.lift * rise[k] + bite * h[q]) / (1 + bite);
      v = Math.min(v, h[q] + stands[k] * far, top[k]);
      v = Math.max(v, low[k]);
      h[k] = before[k] + (v - before[k]) * free;
    }
    // Slopes creep: tiny bumps round off.
    power.set(h);
    for (let j = 1; j < nz - 1; j++) {
      for (let i = 1; i < nx - 1; i++) {
        const k = j * nx + i, free = 1 - fixed[k];
        if (free > 0) h[k] += free * s.creep * (power[k - 1] + power[k + 1] + power[k - nx] + power[k + nx] - 4 * power[k]);
      }
    }
  }
  return h;
}

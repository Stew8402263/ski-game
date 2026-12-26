// The protected areas: everywhere the ground must stay exactly as sculpted
// from layout.js. That's the runs (with their jumps, landings, park and start)
// and a strip beside them, the gondola's stations and towers, and the
// buildings. Erosion and tree placement both use it. Pure maths, unit tested.
import { smooth } from './run-path.js';
import { toWorld } from './layout.js';

/** Metres beside a run that stay exactly as they were, then metres over which changes fade in. */
export const RUN_MARGIN = 10;
export const RUN_FADE = 24;
/** The same round towers, stations and buildings, from their middle. */
const POST_MARGIN = 10, STATION_MARGIN = 26, BUILDING_MARGIN = 16, SPOT_FADE = 16;

/**
 * @param {import('./layout.js').Layout} L
 * @param {import('./heightfield.js').Grid} g the grid `edge` is on
 * @param {ArrayLike<number>} edge metres outside the nearest run (terrain-build.js, Ground.edge)
 * @returns {(x: number, z: number) => number} 1 = protected, 0 = free to change, smoothly between
 */
export function createProtection(L, g, edge) {
  const G = L.gondola, a = toWorld(G.bottom), b = toWorld(G.top);
  const spots = [
    { ...a, r: STATION_MARGIN }, { ...b, r: STATION_MARGIN }, { ...toWorld(L.summit.at), r: STATION_MARGIN },
    ...G.towers.map((down) => ({ ...toWorld([0, down]), r: POST_MARGIN })),
    ...L.buildings.map((d) => ({ ...toWorld(d.at), r: BUILDING_MARGIN * Math.max(0.6, d.size) })),
  ];
  const at = (/** @type {number} */ i, /** @type {number} */ j) => edge[Math.max(0, Math.min(g.nz - 1, j)) * g.nx + Math.max(0, Math.min(g.nx - 1, i))];
  return (x, z) => {
    const fx = (x - g.xMin) / g.cell, fz = (z - g.zMin) / g.cell, i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    const e = (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
    let p = 1 - smooth((e - RUN_MARGIN) / RUN_FADE);
    for (const s of spots) {
      if (p >= 1) return 1;
      p = Math.max(p, 1 - smooth((Math.hypot(x - s.x, z - s.z) - s.r) / SPOT_FADE));
    }
    return p;
  };
}

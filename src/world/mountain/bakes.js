// The two saved mountains the "Softer hills" switch picks from: the soft one
// (bowls, rolling ridges, wind drifts) and the craggy one from before the deep
// powder upgrade. The runs are the same on both. The craggy one is only
// fetched when the switch is off, so it costs nothing otherwise.
import { bakedTerrain } from './baked/terrain.js';
import { savedDressing } from './dressing/saved.js';

/**
 * @typedef {object} Bakes
 * @property {import('./terrain-data.js').BakedTerrain | null} terrain
 * @property {import('./dressing/codec.js').SavedDressing | null} dressing made for that terrain
 */

/** @type {Bakes} */
const soft = { terrain: bakedTerrain, dressing: savedDressing };
/** @type {Bakes | null} */
let craggy = null;

/** Fetches what `bakesFor` will need. Call it before building the mountain. @param {{ hills?: boolean }} graphics */
export async function loadBakes(graphics) {
  if (graphics.hills !== false || craggy) return;
  const [t, d] = await Promise.all([import('./baked/terrain-craggy.js'), import('./dressing/saved-craggy.js')]);
  craggy = { terrain: t.bakedTerrain, dressing: d.savedDressing };
}

/** @param {{ hills?: boolean }} graphics @returns {Bakes} */
export function bakesFor(graphics) {
  if (graphics.hills !== false) return soft;
  if (!craggy) throw new Error('call loadBakes before building the craggy mountain');
  return craggy;
}

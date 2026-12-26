// The mountain's dressing: which trees, boulders and twigs stand where away
// from the runs, worked out ahead of time by wave function collapse
// (`node scripts/bake/dressing.mjs`) and saved. Nothing is worked out by
// chance while you play. Pure maths, no Three.js.

/**
 * What the saved dressing gives. Collisions and drawing read the same lists.
 * @typedef {object} Dressing
 * @property {import('../masks.js').TreeSet} trees every tree on the mountain, those on and beside the runs included
 * @property {import('../props.js').SpotSet} rocks
 * @property {import('../props.js').SpotSet} scrub
 * @property {Uint8Array} forestMask like the ground's: 1 = dense trees, for each point of the ground's 4 m grid
 * @property {import('../../../skier/air.js').Tree[]} obstacles boulders big enough to crash into
 */

/**
 * The saved dressing, or null if there's none or it was made for a different mountain.
 * @param {object} o
 * @param {import('../layout.js').Layout} o.layout
 * @param {import('../../../config/tuning.js').tuning['mountain']} o.T
 * @param {ReturnType<typeof import('../terrain-build.js').buildGround>} o.ground
 * @param {import('../heightfield.js').Heightfield} o.hf the final ground (sculpted only, when erosion is off)
 * @param {import('../masks.js').TreeSet} o.trees the trees as they stand without a dressing
 * @param {(x: number, z: number) => number} o.protectedAt
 * @returns {Dressing | null}
 */
export function loadDressing(o) {
  void o;
  return null;
}

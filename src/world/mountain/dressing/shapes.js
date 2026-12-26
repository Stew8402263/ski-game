// The kinds of trees and stones the dressing plants, and how big each stone
// shape is, as plain numbers. What you see (look/rocks.js, props-mesh.js) and
// what you crash into (dressing/index.js) are both built from these.

/** Kinds of tree. */
export const PINE = 0, SNOWY = 1, SNAG = 2;

/** Kinds of stone: 0 = the old ones beside the runs, drawn as they always were. */
export const OLD_STONE = 0, BOULDER = 1, CRAG = 2, STONE = 3;

/**
 * For a stone of size 1 (metres): `reach` = from its middle to its edge at
 * the snow, `wide` = the same along its long side, `tall` = how high it
 * stands out of the snow, `solid` = you crash into it.
 */
export const STONES = [
  { reach: 1, wide: 1, tall: 0.3, solid: false },
  { reach: 1, wide: 1.1, tall: 0.95, solid: true },
  { reach: 1, wide: 1.45, tall: 0.8, solid: true },
  { reach: 1, wide: 1.2, tall: 0.42, solid: false },
];

/** Stones lean with the slope this much (0 = upright, 1 = flat on it). */
export const STONE_TILT = 0.8;

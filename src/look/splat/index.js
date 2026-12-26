// The snow and rock types: which kind of ground shows where (groomed, powder,
// wind-packed, rock, forest edge), worked out once from the mountain's maps
// into textures that the snow's shader reads (look/snow.js).

/** @typedef {ReturnType<typeof createSplat>} Splat */

/**
 * @param {ReturnType<typeof import('../../world/mountain/mountain-build.js').buildMountain>} M
 * @param {typeof import('../../config/tuning.js').tuning} tuning
 */
export function createSplat(M, tuning) {
  void M; void tuning;
  return {};
}

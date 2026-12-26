// The clipmap ground's settings (world/clipmap/). Spread into the main tuning object in tuning.js.
export const clipmapTuning = {
  clipmap: {
    /** Share of each ring, at its outer edge, that blends into the next, coarser one. */
    blend: 0.15,
    /**
     * The finest ring sits round the point the camera looks at, but never
     * further ahead of the camera than this (m), plus this much more for
     * every metre the camera is above the snow. Keeps the skier inside it.
     */
    ahead: 6,
    aheadPerMetre: 1.2,
    /** The snow carries on this far past the edge of the map, metres. */
    beyond: 380,
    /** How quickly it falls away there: metres down = this × distance². */
    beyondFall: 0.001,
  },
};
/** @type {Record<string, [number, number, number, string]>} */
export const clipmapRanges = {
  'clipmap.blend': [0.02, 0.45, 0.01, 'Ring blending (share)'],
  'clipmap.ahead': [0, 20, 0.5, 'Finest ring: ahead of camera (m)'],
  'clipmap.aheadPerMetre': [0, 4, 0.1, 'Finest ring: more per metre up'],
  'clipmap.beyond': [0, 380, 10, 'Snow past the map edge (m)'],
  'clipmap.beyondFall': [0, 0.01, 0.0005, 'Snow past the edge falls'],
};
export const clipmapLabels = { clipmap: 'Clipmap ground' };

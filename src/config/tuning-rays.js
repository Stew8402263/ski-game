// The sunbeams' settings (look/rays/), used while "Sunbeams" and "Real sky and haze" are both on.
// Spread into the main tuning object in tuning.js. One shared group, and one for each sky preset.

/**
 * What each sky sets.
 * @typedef {object} RaysPreset
 * @property {number} beams strength of the beams that spread from the sun when it's on or just off the screen (0 = none)
 * @property {number} shafts strength of the soft shafts of light between the trees (0 = none)
 * @property {number} tint colour of both, multiplied by the sunlight's own
 */

export const raysTuning = {
  rays: {
    /** How far the sun may be past the screen's edge before its beams are gone (1 = half a screen). */
    offScreen: 0.7,
    /** How far round the sun the sky feeds the beams (1 = half the screen's shorter side). */
    glow: 0.35,
    /** How far beams reach from the sun: the share of the way back to it each spot gathers light from. */
    reach: 1,
    /** Makes beams stand out from the haze between them (1 = as they are). */
    crisp: 1.6,
    /** How much weaker the beams are over the sun itself (0 = no weaker). */
    core: 0.9,
    /** How much weaker a beam gets by its far end (0 = not at all, 1 = gone). */
    fall: 0.4,
    /** Beams' strength in front of snow, compared to the sky; and in front of dark things like trees, so they never hide one. */
    onSnow: 0.6,
    onDark: 0.08,
    /** Round the skier, this many metres stay clear of beams, and the beams come back over as far again. */
    skierClear: 1.6,
    /** Shafts: how long, how wide at most, and how far apart (m). The last two choose places again. */
    shaftLength: 30,
    shaftWidth: 4,
    shaftSpacing: 11,
    /** Shafts fade in from this far from the camera (m), and are gone by this far. */
    shaftNear: 9,
    shaftFar: 75,
  },
  /** @type {RaysPreset} */
  raysMorning: { beams: 0.25, shafts: 0, tint: 0xffffff },
  /** @type {RaysPreset} */
  raysMidday: { beams: 0.05, shafts: 0, tint: 0xffffff },
  /** @type {RaysPreset} */
  raysGolden: { beams: 3.6, shafts: 0.22, tint: 0xf4ffe0 },
};

/** @type {Record<string, [number, number, number, string]>} */
export const raysRanges = {
  'rays.offScreen': [0.05, 1.5, 0.05, 'Beams last until the sun is off screen by'],
  'rays.glow': [0.05, 1, 0.01, 'Size of the glow that feeds the beams'],
  'rays.reach': [0.1, 1, 0.01, 'Beam length'],
  'rays.crisp': [1, 3, 0.05, 'Crisper beams'],
  'rays.core': [0, 1, 0.01, 'Beams weaker over the sun by'],
  'rays.fall': [0, 1, 0.01, 'Beams fade along their length'],
  'rays.onSnow': [0, 1, 0.01, 'Beams in front of snow ×'],
  'rays.onDark': [0, 1, 0.01, 'Beams in front of dark things ×'],
  'rays.skierClear': [0, 6, 0.1, 'Kept clear round the skier (m)'],
  'rays.shaftLength': [5, 60, 1, 'Shaft length (m)'],
  'rays.shaftWidth': [1, 8, 0.1, 'Shaft width, at most (m, reload)'],
  'rays.shaftSpacing': [6, 60, 1, 'Metres between shafts (reload)'],
  'rays.shaftNear': [2, 40, 1, 'Shafts start this far from the camera (m)'],
  'rays.shaftFar': [40, 300, 5, 'Shafts are gone by (m)'],
};

/** @type {Record<string, string>} */
export const raysLabels = {
  rays: 'Sunbeams › Shared',
  raysMorning: 'Sunbeams › Morning',
  raysMidday: 'Sunbeams › Midday',
  raysGolden: 'Sunbeams › Golden hour',
};
for (const group of ['raysMorning', 'raysMidday', 'raysGolden']) {
  Object.assign(raysRanges, {
    [`${group}.beams`]: [0, 12, 0.05, 'Beams from the sun'],
    [`${group}.shafts`]: [0, 1, 0.01, 'Shafts between the trees'],
    [`${group}.tint`]: [0, 0xffffff, 0, 'Colour'],
  });
}

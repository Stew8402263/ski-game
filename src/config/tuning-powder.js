// The "Deep powder" folder: the few big controls for the deep powder upgrade.
// The finer settings are in tuning-carve.js (tracks), tuning-snowlook.js (the
// snow's light, colours and crystals) and tuning-grounding.js (contact shadows and spray).
// Spread into the main tuning object in tuning.js.
export const powderTuning = {
  powder: {
    /** Turns the sun round, and raises it, from where the time of day puts it (degrees; needs Real sky and haze). */
    sunTurn: 0,
    sunHigher: 0,
    /** Haze, compared to what the time of day gives (needs Real sky and haze). */
    haze: 1,
    /** How deep the powder looks: scales its soft pillows, and how far skis sink in (1 = as designed). */
    depth: 1,
    /** Ski tracks in powder: how deep the groove is pressed, and how high the snow is pushed up beside it (cm). Groomed and icy snow take a share of these. */
    carveDepth: 18,
    bermHeight: 7,
    /** Sparkle in the snow near you (× the designed amount, 0 = none). */
    sparkle: 1,
    /** Shows the triangles everything is made of (1), for checking the ground. */
    wireframe: 0,
  },
};
/** @type {Record<string, [number, number, number, string]>} */
export const powderRanges = {
  'powder.sunTurn': [-180, 180, 1, 'Sun angle: turn (°)'],
  'powder.sunHigher': [-20, 50, 1, 'Sun angle: higher (°)'],
  'powder.haze': [0, 3, 0.05, 'Haze ×'],
  'powder.depth': [0, 2, 0.05, 'Powder depth ×'],
  'powder.carveDepth': [0, 40, 1, 'Carve depth (cm)'],
  'powder.bermHeight': [0, 25, 0.5, 'Berm height (cm)'],
  'powder.sparkle': [0, 3, 0.05, 'Sparkle ×'],
  'powder.wireframe': [0, 1, 1, 'Wireframe on (1) / off (0)'],
};
export const powderLabels = { powder: 'Deep powder' };

// The physical sky and haze's settings (look/atmosphere/), used while "Real sky and haze" is on.
// Spread into the main tuning object in tuning.js. One shared group, and one for each sky preset.

/**
 * What each preset sets.
 * @typedef {object} SkyPresetTuning
 * @property {number} azimuth where the sun is: 0 = downhill, 90 = the right, degrees
 * @property {number} elevation the sun's height above the horizon, degrees (low = warmer, and longer shadows)
 * @property {number} lower the sun's and sky's colours are worked out as if the sun were this many degrees lower: a warmer evening, without shadows that never end
 * @property {number} sunlight brightness of the sunlight
 * @property {number} skylight brightness of the sky, compared to what real air would give (it fills the shade and lights the haze)
 * @property {number} balance how far the camera corrects the sun's colour back to white (0 = not at all, 1 = fully)
 * @property {number} dust dust and mist in the air, for the glow round the sun (1 = clean real air)
 * @property {number} warmth brightness of the glow round the sun, which keeps the sun's own colour whatever the white balance does (1 = real)
 * @property {number} ozone keeps a low sun's sky blue rather than green (1 = real)
 * @property {number} horizonSoft the mountain floats in the air with no land round it, so the horizon's pale band is spread softly
 *   below and above the true horizon (0 = a hard line)
 * @property {number} haze thickness of the haze, compared to the shared setting
 * @property {number} exposure the picture's overall brightness
 * @property {number} contrast the picture's contrast (1 = none added)
 */

export const skyTuning = {
  sky: {
    /** The mountain is far too small to have real haze, so 1 m here counts as this many metres of air. */
    haze: 100,
    /** Haze builds up slowly over about this far, so things nearby stay clear (m). */
    hazeNear: 80,
    /** Leans the haze from the horizon's pale colour towards the blue of the open sky (0 to 1). */
    hazeBlue: 0.2,
    /** How tight the dust's glow round the sun is (0 to 0.95). */
    glow: 0.72,
    /** How high up the mountains stand (m): higher = a deeper blue sky. */
    altitude: 3500,
    /** The sun's disc: how big (degrees across; the real sun is 0.5). */
    sunSize: 2.2,
    /** A soft halo close round the disc (0 = none). */
    halo: 0.35,
    /** Sunlight thrown back up from the snow onto things above it (0 to 1). */
    bounce: 0.2,
    /** How white the snow's brightest and how dark its darkest colours may get. */
    brightest: 0xffffff,
    darkest: 0x10161c,
  },
  /** @type {SkyPresetTuning} */
  skyMorning: { azimuth: 82, elevation: 33, lower: 0, sunlight: 2.7, skylight: 3, balance: 0.45, dust: 0.6, warmth: 1, ozone: 1.2, horizonSoft: 0.16, haze: 1, exposure: 1.15, contrast: 1 },
  /** @type {SkyPresetTuning} */
  skyMidday: { azimuth: 70, elevation: 55, lower: 0, sunlight: 2.1, skylight: 3, balance: 0.5, dust: 0.6, warmth: 1, ozone: 1.2, horizonSoft: 0.16, haze: 0.9, exposure: 1.02, contrast: 1.12 },
  /** @type {SkyPresetTuning} */
  skyGolden: { azimuth: 52, elevation: 13, lower: 7, sunlight: 4.5, skylight: 3, balance: 0.2, dust: 3, warmth: 5, ozone: 0.8, horizonSoft: 0.09, haze: 0.85, exposure: 1.18, contrast: 1 },
};

/** @type {Record<string, [number, number, number, string]>} */
export const skyRanges = {
  'sky.haze': [0, 200, 1, 'Haze: 1 m counts as (m of air)'],
  'sky.hazeNear': [0, 400, 5, 'Haze builds up over (m)'],
  'sky.hazeBlue': [0, 1, 0.01, 'Haze leans to blue'],
  'sky.glow': [0, 0.95, 0.01, 'Glow tightness'],
  'sky.altitude': [0, 6000, 100, 'Height above the sea (m)'],
  'sky.sunSize': [0, 8, 0.1, 'Sun disc size (°)'],
  'sky.halo': [0, 2, 0.01, 'Halo round the sun'],
  'sky.bounce': [0, 1, 0.01, 'Light bounced up from the snow'],
  'sky.brightest': [0, 0xffffff, 0, 'Brightest colour'],
  'sky.darkest': [0, 0xffffff, 0, 'Darkest colour'],
};
for (const group of ['skyMorning', 'skyMidday', 'skyGolden']) {
  Object.assign(skyRanges, {
    [`${group}.azimuth`]: [0, 360, 1, 'Sun direction (°, 90 = from the right)'],
    [`${group}.elevation`]: [3, 85, 0.5, 'Sun height (°)'],
    [`${group}.lower`]: [0, 15, 0.5, 'Colours as if the sun were lower by (°)'],
    [`${group}.sunlight`]: [0, 8, 0.05, 'Sunlight'],
    [`${group}.skylight`]: [0, 6, 0.05, 'Sky light (1 = real)'],
    [`${group}.balance`]: [0, 1, 0.01, 'White balance'],
    [`${group}.dust`]: [0, 6, 0.1, 'Dust (glow round the sun)'],
    [`${group}.warmth`]: [0, 12, 0.1, 'Warm glow round the sun'],
    [`${group}.ozone`]: [0, 4, 0.1, 'Ozone (less green in the sky)'],
    [`${group}.horizonSoft`]: [0, 0.6, 0.01, 'Horizon softness'],
    [`${group}.haze`]: [0, 4, 0.05, 'Haze ×'],
    [`${group}.exposure`]: [0, 2, 0.01, 'Brightness'],
    [`${group}.contrast`]: [0.5, 1.5, 0.01, 'Contrast'],
  });
}

export const skyLabels = {
  sky: 'Sky › Shared',
  skyMorning: 'Sky › Morning',
  skyMidday: 'Sky › Midday',
  skyGolden: 'Sky › Golden hour',
};

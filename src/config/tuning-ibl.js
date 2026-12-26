// The settings for light taken from the sky (look/ibl/), used while "Light from the sky" is on.
// Spread into the main tuning object in tuning.js. One shared group, one for each sky preset, and one for the plain sky.

/**
 * What each sky sets. The sun and sky multiply what the sky's own settings (or the Look sliders) give.
 * @typedef {object} IblPreset
 * @property {number} sun sunlight ×
 * @property {number} sunTint sunlight's colour is multiplied by this: it takes the lavender out of sunlit snow
 * @property {number} sky soft light from the sky ×
 * @property {number} bounce share of the sunlit snow's light that lights things from the side and below (1 = as if the whole ground were in the sun)
 * @property {number} lean leans the soft light towards the sun: shows ripples in the shade (0 = none)
 * @property {number} exposure the picture's brightness ×
 * @property {number} snowContrast contrast within bright snow only (0 = none, minus = calmer)
 * @property {number} higher raises or lowers the sun, degrees (physical sky only)
 * @property {number} ozone added ozone: less green in the sky (physical sky only)
 */

export const iblTuning = {
  ibl: {
    /** How bright snow must be (0 to 1) for the snow contrast to start, and the brightness it leaves alone. */
    snowFrom: 0.36,
    snowAt: 0.72,
    /** Above this brightness the picture eases off towards white instead of hitting it (0 to 1). */
    ease: 0.7,
    /** The skier gets this much more soft light than the rest, so the jacket glows against the snow. */
    skierLight: 1.4,
    /** The goggles: reflection seen straight on (0 to 1), its blur, the sun's glint, and the lens colour. */
    goggles: 0.75,
    gogglesBlur: 0,
    gogglesGlint: 3,
    gogglesColor: 0x6e98ff,
    /** Ice: reflection looking straight down on it, looking along it, and its blur (0 to 1). */
    ice: 0.22,
    iceEdge: 0.75,
    iceBlur: 0.45,
    /** How much of the sky's colour the far mountains have in reflections (0 to 1). */
    farHaze: 0.5,
  },
  /** @type {IblPreset} */
  iblMorning: { sun: 1, sunTint: 0xfffee4, sky: 1, bounce: 0.65, lean: 0.35, exposure: 1.12, snowContrast: 0.3, higher: 0, ozone: 0 },
  /** @type {IblPreset} */
  iblMidday: { sun: 1, sunTint: 0xfffee4, sky: 0.95, bounce: 0.65, lean: 0.45, exposure: 1.12, snowContrast: 0.6, higher: -6, ozone: 0 },
  /** @type {IblPreset} */
  iblGolden: { sun: 1, sunTint: 0xf8ffd4, sky: 0.95, bounce: 0.65, lean: 0.3, exposure: 1.06, snowContrast: -0.35, higher: 0, ozone: 0.5 },
  /** @type {IblPreset} */
  iblPlain: { sun: 1, sunTint: 0xffffff, sky: 1, bounce: 0.4, lean: 0.4, exposure: 1, snowContrast: 0.2, higher: 0, ozone: 0 },
};

/** @type {Record<string, [number, number, number, string]>} */
export const iblRanges = {
  'ibl.snowFrom': [0.05, 0.9, 0.01, 'Snow contrast starts at brightness'],
  'ibl.snowAt': [0.3, 1, 0.01, 'Snow contrast pivots at brightness'],
  'ibl.ease': [0.3, 0.98, 0.01, 'Eases towards white from'],
  'ibl.skierLight': [0.5, 3, 0.05, 'Skier: soft light ×'],
  'ibl.goggles': [0, 1, 0.01, 'Goggles: reflection'],
  'ibl.gogglesBlur': [0, 1, 0.01, 'Goggles: blur'],
  'ibl.gogglesGlint': [0, 10, 0.1, "Goggles: sun's glint"],
  'ibl.gogglesColor': [0, 0xffffff, 0, 'Goggles: lens colour'],
  'ibl.ice': [0, 1, 0.01, 'Ice: reflection from above'],
  'ibl.iceEdge': [0, 1, 0.01, 'Ice: reflection looking along it'],
  'ibl.iceBlur': [0, 1, 0.01, 'Ice: blur'],
  'ibl.farHaze': [0, 1, 0.01, 'Reflected mountains: sky colour'],
};
/** @type {Record<string, string>} */
export const iblLabels = {
  ibl: 'Light from the sky › Shared',
  iblMorning: 'Light from the sky › Morning',
  iblMidday: 'Light from the sky › Midday',
  iblGolden: 'Light from the sky › Golden hour',
  iblPlain: 'Light from the sky › Plain sky',
};
for (const group of ['iblMorning', 'iblMidday', 'iblGolden', 'iblPlain']) {
  Object.assign(iblRanges, {
    [`${group}.sun`]: [0, 2, 0.01, 'Sunlight ×'],
    [`${group}.sunTint`]: [0, 0xffffff, 0, 'Sunlight tint'],
    [`${group}.sky`]: [0, 2, 0.01, 'Sky light ×'],
    [`${group}.bounce`]: [0, 1, 0.01, 'Light bounced up from the snow'],
    [`${group}.lean`]: [0, 1, 0.01, 'Sky light leans to the sun'],
    [`${group}.exposure`]: [0.3, 2, 0.01, 'Brightness ×'],
    [`${group}.snowContrast`]: [-0.8, 2, 0.05, 'Contrast in bright snow'],
    [`${group}.higher`]: [-20, 20, 0.5, 'Sun higher by (°)'],
    [`${group}.ozone`]: [-2, 4, 0.1, 'More ozone (less green sky)'],
  });
}

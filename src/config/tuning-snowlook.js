// Settings for the soft powder look, the way carved tracks are lit, and GMA's
// colours (src/look/splat/powder.js, src/look/ibl/gma.js), used while "Powder
// snow", "Carved tracks" or "GMA colours" is on. The big controls (depth,
// carving, sparkle) are in tuning-powder.js.
// Spread into the main tuning object in tuning.js.

/**
 * What GMA colours change in one time of day.
 * @typedef {object} GmaPreset
 * @property {number} sunlight sunlight ×
 * @property {number} sunTint sunlight's tint: with the sunlight, it sets the colour of sunny snow
 * @property {number} skylight sky light ×
 * @property {number} skyTint the soft light's tint: with the sky light, it sets the colour of the shade
 * @property {number} lean leans the soft light towards the sun: shows relief in the shade
 * @property {number} airTint tint of the sky and haze as you see them (they light nothing)
 * @property {number} airLight their brightness ×
 * @property {number} haze haze ×
 * @property {number} hazeColor the haze's own colour, before the grade
 * @property {number} dust dust in the air: a paler, greyer sky and haze (replaces the sky's own)
 * @property {number} higher raises or lowers the sun, degrees
 * @property {number} exposure the picture's brightness
 * @property {number} snowContrast extra contrast within bright snow
 */

export const snowlookTuning = {
  snowlook: {
    /** Soft powder: wind ripples and the fine crust on them (cm), broad mounds (cm, × Powder depth), and grains right up close (steepness). */
    ripples: 1.9,
    crust: 0.85,
    mounds: 14,
    /** The mounds go smooth from this many metres a pixel, so far hillsides aren't hatched. */
    moundsFade: 0.06,
    grain: 0.25,
    /** How far sunlight creeps round soft shapes into their dark side (0 = not at all). */
    creep: 0.3,
    /** Lighter crests and darker hollows (0 = none), and how brightly the sun glows through ridges and berms seen against it. */
    crest: 0.12,
    against: 0.5,
    /** Glints: how bright, and in how many places (0 to 1). */
    glints: 0.9,
    glintShare: 0.14,
    /** Fallen needles under trees: how strongly they show (0 to 1). */
    needles: 0.4,
    /** Corduroy: the lines' height (cm) and metres between them; how much of the crust groomed snow keeps; the ridge between passes (cm), and how much of the passes' light and dark stays. */
    corduroy: 1.5,
    corduroySpacing: 0.3,
    groomedCrust: 0.45,
    passRidge: 1.6,
    passTone: 0.35,
    /** The whitest snow may get with Powder snow on and GMA colours off. */
    whitest: 0xf4f6fd,

    /** Carved tracks: how steep their walls look (1 = as deep as they are), and how fine a pixel must be (m) before they start to fade. */
    carveSteep: 1,
    carveFade: 0.16,
    /** How much of the depth shows on groomed, icy and forest snow (powder = 1). */
    carveGroomed: 0.3,
    carveIce: 0.12,
    carveForest: 0.7,
    /** The colour of the shade at the bottom of a groove (white = none), and how much lighter a berm's top is. */
    grooveShade: 0xdfe6f2,
    bermLight: 0.05,

    /** GMA colours: icy and groomed snow, much closer to the powder than the plain look's. */
    iceColor: 0xdfe9f4,
    groomedColor: 0xf6f8ff,
  },
  gma: {
    /** The brightest and darkest colours the picture may reach. */
    brightest: 0xf0ecf8,
    darkest: 0x1b2420,
    /** The skier gets this much more soft light than the rest. */
    skierLight: 1.6,
    /** How bright snow must be (0 to 1) for the snow contrast to start, and the brightness it leaves alone. */
    snowFrom: 0.12,
    snowAt: 0.3,
    /** How far the haze leans from the horizon's colour to its own, `hazeColor` in each time of day (0 to 1). */
    hazeOwn: 0.75,
    /** How far the most distant mountains melt into the sky behind them (0 to 1). */
    airMelt: 0.6,
  },
  /** @type {GmaPreset} */
  gmaMorning: { sunlight: 0.53, sunTint: 0xffe8e6, skylight: 1.11, skyTint: 0xd5f9ff, lean: 0.35, airTint: 0xffd6b0, airLight: 1.65, haze: 1, hazeColor: 0x7b88b1, dust: 2.4, higher: -4, exposure: 0.8, snowContrast: 0 },
  /** @type {GmaPreset} */
  gmaMidday: { sunlight: 0.81, sunTint: 0xfff2d5, skylight: 1.94, skyTint: 0xe3fffe, lean: 0.45, airTint: 0xffdcb4, airLight: 1.5, haze: 1, hazeColor: 0x98a6c8, dust: 1.6, higher: -4, exposure: 0.8, snowContrast: 0 },
  /** @type {GmaPreset} */
  gmaGolden: { sunlight: 1.18, sunTint: 0xfff8e5, skylight: 0.9, skyTint: 0xc6daff, lean: 0.3, airTint: 0xffe4d2, airLight: 1.45, haze: 1, hazeColor: 0xcab3a9, dust: 3, higher: 0, exposure: 0.8, snowContrast: 0 },
};
/** @type {Record<string, [number, number, number, string]>} */
export const snowlookRanges = {
  'snowlook.ripples': [0, 8, 0.05, 'Wind ripples height (cm)'],
  'snowlook.crust': [0, 2, 0.01, 'Fine crust height (cm)'],
  'snowlook.mounds': [0, 60, 1, 'Broad mounds height (cm)'],
  'snowlook.moundsFade': [0.01, 1, 0.01, 'Mounds go smooth from (m a pixel)'],
  'snowlook.grain': [0, 1, 0.01, 'Grains up close'],
  'snowlook.creep': [0, 0.8, 0.01, 'Sunlight creeps round shapes'],
  'snowlook.crest': [0, 0.5, 0.01, 'Lighter crests, darker hollows'],
  'snowlook.against': [0, 3, 0.05, 'Glow of ridges against the sun'],
  'snowlook.glints': [0, 3, 0.05, 'Glints: brightness'],
  'snowlook.glintShare': [0, 1, 0.01, 'Glints: how many'],
  'snowlook.needles': [0, 1, 0.01, 'Fallen needles'],
  'snowlook.corduroy': [0, 3, 0.05, 'Corduroy height (cm)'],
  'snowlook.corduroySpacing': [0.08, 0.5, 0.01, 'Corduroy spacing (m)'],
  'snowlook.groomedCrust': [0, 1, 0.01, 'Crust on groomed snow'],
  'snowlook.passRidge': [0, 10, 0.1, 'Ridge between groomer passes (cm)'],
  'snowlook.passTone': [0, 1, 0.01, 'Groomer passes: light and dark (×)'],
  'snowlook.whitest': [0, 0xffffff, 0, 'Whitest snow (GMA colours off)'],
  'snowlook.carveSteep': [0, 2, 0.05, 'Carved walls: steepness'],
  'snowlook.carveFade': [0.02, 1, 0.01, 'Carved tracks fade from (m a pixel)'],
  'snowlook.carveGroomed': [0, 1, 0.01, 'Carving on groomed snow'],
  'snowlook.carveIce': [0, 1, 0.01, 'Carving on icy snow'],
  'snowlook.carveForest': [0, 1, 0.01, 'Carving under trees'],
  'snowlook.grooveShade': [0, 0xffffff, 0, 'Shade in the groove'],
  'snowlook.bermLight': [0, 0.5, 0.01, 'Lighter berm tops'],
  'snowlook.iceColor': [0, 0xffffff, 0, 'GMA colours: icy snow'],
  'snowlook.groomedColor': [0, 0xffffff, 0, 'GMA colours: groomed snow'],
  'gma.brightest': [0, 0xffffff, 0, 'Brightest colour'],
  'gma.darkest': [0, 0xffffff, 0, 'Darkest colour'],
  'gma.skierLight': [0.5, 3, 0.05, 'Skier: soft light ×'],
  'gma.snowFrom': [0.02, 0.9, 0.01, 'Snow contrast starts at brightness'],
  'gma.snowAt': [0.05, 1, 0.01, 'Snow contrast pivots at brightness'],
  'gma.hazeOwn': [0, 1, 0.01, 'Haze: own colour'],
  'gma.airMelt': [0, 1, 0.01, 'Far mountains melt into the sky'],
};
for (const group of ['gmaMorning', 'gmaMidday', 'gmaGolden']) {
  Object.assign(snowlookRanges, {
    [`${group}.sunlight`]: [0, 2, 0.01, 'Sunlight ×'],
    [`${group}.sunTint`]: [0, 0xffffff, 0, 'Sunlight tint (sunny snow)'],
    [`${group}.skylight`]: [0, 2, 0.01, 'Sky light ×'],
    [`${group}.skyTint`]: [0, 0xffffff, 0, 'Sky light tint (shade)'],
    [`${group}.lean`]: [0, 1, 0.01, 'Sky light leans to the sun'],
    [`${group}.airTint`]: [0, 0xffffff, 0, 'Sky and haze tint'],
    [`${group}.airLight`]: [0, 4, 0.05, 'Sky and haze brightness ×'],
    [`${group}.haze`]: [0, 4, 0.05, 'Haze ×'],
    [`${group}.hazeColor`]: [0, 0xffffff, 0, 'Haze colour'],
    [`${group}.dust`]: [0, 6, 0.1, 'Dust (paler, greyer sky and haze)'],
    [`${group}.higher`]: [-20, 20, 0.5, 'Sun higher by (°)'],
    [`${group}.exposure`]: [0.3, 2, 0.01, 'Brightness'],
    [`${group}.snowContrast`]: [-0.8, 2, 0.05, 'Contrast in bright snow'],
  });
}
/** @type {Record<string, string>} */
export const snowlookLabels = {
  snowlook: 'Deep powder snow',
  gma: 'GMA colours › Shared',
  gmaMorning: 'GMA colours › Morning',
  gmaMidday: 'GMA colours › Midday',
  gmaGolden: 'GMA colours › Golden hour',
};

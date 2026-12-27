// The snow and rock types' settings (look/splat/), used while "Snow and rock types" is on.
// Spread into the main tuning object in tuning.js. The first group decides
// where each type lies and is worked out once, when the game starts; the rest are live.
export const splatTuning = {
  splat: {
    /** Slopes from this many degrees start to show rock, and from the second are nearly all rock. */
    rockFromDeg: 37,
    rockFullDeg: 64,
    /** Rock starts this many degrees earlier where the snow is thin or on a ridge. */
    rockThinDeg: 7,
    /** Wind-packed, icy snow: how much of the wild ridges and of the steep, ungroomed runs has it (0 to 1). */
    iceWild: 0.5,
    iceRuns: 0.5,
    /** Forest floor reaches this far round each tree, metres × the tree's size. */
    treeReach: 4.5,

    /** Each type's colour (× the snow's own colour). */
    groomedColor: 0xe8f0ff,
    powderColor: 0xffffff,
    iceColor: 0xc6ebf0,
    forestColor: 0xecebe6,
    needleColor: 0x8a7a62,
    /** Jumps: bluer than the snow round them, so you see them coming. */
    jumpColor: 0xb9d0f0,
    /** The rock's colour, its lightest and darkest facets (0 = all alike), and how rough it is. */
    rockColor: 0x7d6f72,
    rockContrast: 0.8,
    rockRelief: 3,
    /** Metres across one repeat of the rock's facets, and how much bigger the big shapes are. */
    rockTile: 11,
    rockBig: 5.3,
    /** How ragged the line between rock and snow is (0 = follows the slope smoothly). */
    rockRagged: 1.1,
    /** Powder: height of its soft pillows (cm), and metres across one repeat of them. */
    pillows: 45,
    pillowTile: 13,
    /** Wind ripples on each type (× the ripples under Snow & tracks). */
    powderRipple: 0.28,
    iceRipple: 0.12,
    forestRipple: 0.5,
    /** Wind streaks cut into the ice (× the fine streaks under Snow & tracks). */
    iceStreaks: 3,
    /** Corduroy (× its height under Snow & tracks). */
    corduroy: 1.15,
    /** Groomer passes: width of one (m), how much lighter every second one is, and the ridge between them (cm). */
    passWidth: 5,
    passTone: 0.08,
    passRidge: 3,
    /** Large, soft patches of lighter and darker snow (0 = none), and metres across one repeat. */
    patches: 0.12,
    patchTile: 131,
    /** Sunlight glinting off the ice, and twinkling in the powder near you (0 = none). */
    iceShine: 0.3,
    sparkle: 0.8,
  },
};
/** @type {Record<string, [number, number, number, string]>} */
export const splatRanges = {
  'splat.rockFromDeg': [25, 60, 1, 'Rock starts at (°, after restart)'],
  'splat.rockFullDeg': [35, 75, 1, 'All rock from (°, after restart)'],
  'splat.rockThinDeg': [0, 20, 1, 'Earlier where snow is thin (°, after restart)'],
  'splat.iceWild': [0, 1, 0.05, 'Icy snow on ridges (after restart)'],
  'splat.iceRuns': [0, 1, 0.05, 'Icy snow on steep runs (after restart)'],
  'splat.treeReach': [0, 10, 0.5, 'Forest floor round trees (m, after restart)'],
  'splat.groomedColor': [0, 0xffffff, 0, 'Groomed snow'],
  'splat.powderColor': [0, 0xffffff, 0, 'Powder'],
  'splat.iceColor': [0, 0xffffff, 0, 'Icy snow'],
  'splat.forestColor': [0, 0xffffff, 0, 'Forest snow'],
  'splat.needleColor': [0, 0xffffff, 0, 'Fallen needles'],
  'splat.rockColor': [0, 0xffffff, 0, 'Rock'],
  'splat.jumpColor': [0, 0xffffff, 0, 'Jumps'],
  'splat.rockContrast': [0, 1, 0.01, 'Rock: light and dark facets'],
  'splat.rockRelief': [0, 8, 0.1, 'Rock: roughness'],
  'splat.rockTile': [4, 40, 0.5, 'Rock: pattern size (m)'],
  'splat.rockBig': [2, 12, 0.1, 'Rock: big shapes (× the pattern)'],
  'splat.rockRagged': [0, 1.5, 0.05, 'Rock: how ragged its edge is'],
  'splat.pillows': [0, 100, 1, 'Powder pillows height (cm)'],
  'splat.pillowTile': [4, 40, 0.5, 'Powder pillows pattern size (m)'],
  'splat.powderRipple': [0, 2, 0.05, 'Ripples on powder (×)'],
  'splat.iceRipple': [0, 2, 0.02, 'Ripples on icy snow (×)'],
  'splat.forestRipple': [0, 2, 0.05, 'Ripples on forest snow (×)'],
  'splat.iceStreaks': [0, 8, 0.1, 'Streaks in icy snow (×)'],
  'splat.corduroy': [0, 4, 0.1, 'Corduroy height (×)'],
  'splat.passWidth': [2, 12, 0.5, 'Groomer pass width (m)'],
  'splat.passTone': [0, 0.3, 0.01, 'Groomer passes: light and dark'],
  'splat.passRidge': [0, 15, 0.5, 'Ridge between passes (cm)'],
  'splat.patches': [0, 0.5, 0.01, 'Large light and dark patches'],
  'splat.patchTile': [30, 400, 1, 'Large patches pattern size (m)'],
  'splat.iceShine': [0, 2, 0.05, 'Icy snow: sun glint'],
  'splat.sparkle': [0, 2, 0.05, 'Powder: sparkle'],
};
/** @type {Record<string, string>} */
export const splatLabels = { splat: 'Snow and rock types' };

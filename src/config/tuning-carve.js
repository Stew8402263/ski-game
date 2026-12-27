// Settings for the pressed-in ski tracks (src/fx/carve/), used while "Carved tracks" is on.
// How deep and high they are in centimetres is under Deep powder (tuning-powder.js);
// here are their shapes. How far apart the two skis are is under Look › Snow & tracks,
// how long a track lasts and how much a skid widens it under Ski tracks.
// Spread into the main tuning object in tuning.js.
export const carveTuning = {
  carve: {
    /** One ski's groove going straight: how wide (m), and how deep (× the carve depth). */
    width: 0.26,
    straightDepth: 0.65,
    /** How far the groove's walls lean out (m). The map can't show anything steeper than about 0.12. */
    wall: 0.13,
    /** How much snow is pushed up beside it going straight (× the berm height), and how wide that spreads (m). */
    straightBerm: 0.5,
    bermWidth: 0.36,
    /** The ridge left between the two skis: how wide (m), how much snow is pushed up along it (× the berm height), and how much of it a full carve leaves standing (0 = none, 1 = all). */
    ridgeWidth: 0.32,
    ridge: 0.4,
    carveRidge: 0.5,
    /** A carved turn: turning this fast (radians a second) at this speed (m/s) presses a groove all the way down. */
    turnFull: 1.5,
    speedFull: 9,
    /** How much wider the grooves get in a full carve (× their width). */
    carveWiden: 0.45,
    /** How much of the snow goes to the outside of a turn, or the lower side of a skid (0 = even, 1 = all of it). */
    outside: 0.75,
    /** Skis sliding sideways scrape the snow flat: where that starts and where it's full (0 = straight ahead, 1 = fully sideways), and how deep it scrapes (× the carve depth). */
    skidFrom: 0.4,
    skidFull: 0.85,
    skidDepth: 0.45,
    /** Metres over which the groove changes from one kind to another. */
    ease: 1.2,
    /** Tracks start and end over this far (m), as at a jump. */
    soft: 0.5,
    /** Landing from this long in the air (s) presses a full-depth mark, this much wider (m). */
    landingAir: 1.2,
    landingWiden: 0.16,
    /** Crumbly edges: how uneven (0 = smooth), and the size of the crumbs (m). */
    rough: 0.45,
    roughSize: 0.3,
    /** Fading: the share of a track's life it stays crisp, and the share by which the pushed-up snow has sunk away. */
    fadeStart: 0.3,
    bermLife: 0.85,
  },
};
/** @type {Record<string, [number, number, number, string]>} */
export const carveRanges = {
  'carve.width': [0.1, 0.6, 0.01, 'Groove width, going straight (m)'],
  'carve.straightDepth': [0, 1, 0.01, 'Groove depth, going straight ×'],
  'carve.wall': [0.06, 0.4, 0.01, 'Groove walls lean out (m)'],
  'carve.straightBerm': [0, 1, 0.01, 'Berms, going straight ×'],
  'carve.bermWidth': [0.12, 1, 0.01, 'Berm width (m)'],
  'carve.ridgeWidth': [0.15, 0.6, 0.01, 'Ridge between the skis: width (m)'],
  'carve.ridge': [0, 1, 0.01, 'Ridge between the skis: raised by ×'],
  'carve.carveRidge': [0, 1, 0.01, 'Ridge left standing in a full carve ×'],
  'carve.turnFull': [0.2, 4, 0.05, 'Turn rate for a full carve'],
  'carve.speedFull': [1, 30, 0.5, 'Speed for a full carve (m/s)'],
  'carve.carveWiden': [0, 2, 0.05, 'Carving widens the groove by ×'],
  'carve.outside': [0, 1, 0.01, 'Snow pushed to the outside'],
  'carve.skidFrom': [0, 0.95, 0.01, 'Sliding sideways: scraping starts at'],
  'carve.skidFull': [0.05, 1, 0.01, 'Sliding sideways: full scrape at'],
  'carve.skidDepth': [0, 1, 0.01, 'Skid depth ×'],
  'carve.ease': [0.1, 5, 0.1, 'Groove changes shape over (m)'],
  'carve.soft': [0.1, 2, 0.05, 'Tracks start and end over (m)'],
  'carve.landingAir': [0.2, 4, 0.1, 'Air time for the deepest landing (s)'],
  'carve.landingWiden': [0, 0.6, 0.01, 'Landing mark wider by (m)'],
  'carve.rough': [0, 1, 0.01, 'Crumbly edges'],
  'carve.roughSize': [0.13, 1.5, 0.01, 'Crumb size (m)'],
  'carve.fadeStart': [0, 0.95, 0.01, 'Stays crisp for this share of its life'],
  'carve.bermLife': [0.1, 1, 0.01, 'Berms are gone by this share of its life'],
};
export const carveLabels = { carve: 'Deep powder tracks' };

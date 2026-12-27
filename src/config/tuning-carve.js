// Settings for the pressed-in ski tracks (src/fx/carve/), used while "Carved tracks" is on.
// How deep and high they are in centimetres is under Deep powder (tuning-powder.js);
// here are their shapes. How wide the marks are (in a carve, a drift, powder, a hard
// landing or a fall), how far apart, and how long they last is under Ski tracks, the
// same for these and for the flat ones shown further away.
// Spread into the main tuning object in tuning.js.
export const carveTuning = {
  carve: {
    /** How deep a groove is going straight (× the carve depth). */
    straightDepth: 0.65,
    /** How far the groove's walls lean out (m). The map can't show anything steeper than about 0.12. */
    wall: 0.13,
    /** How much snow is pushed up beside it going straight (× the berm height), and how wide that spreads (m). */
    straightBerm: 0.5,
    bermWidth: 0.26,
    /** The ridge left between the two skis: how wide (m), how much snow is pushed up along it (× the berm height), and how much of it a full carve leaves standing (0 = none, 1 = all). */
    ridgeWidth: 0.3,
    ridge: 0.4,
    carveRidge: 0.55,
    /** A carved turn: skis tipped this far (degrees) press a groove all the way down, and this much wider (×). */
    edgeFullDeg: 50,
    carveWiden: 0.18,
    /** Deep powder: how much softer the walls and wider the berms are (×), and the slumped ridge left between the skis (0 = none, 1 = as high as the snow). */
    powderSoft: 0.5,
    powderRidge: 0.65,
    /** How much of the snow goes to the outside of a turn, or the lower side of a skid (0 = even, 1 = all of it). */
    outside: 0.8,
    /** Skis sliding sideways scrape the snow flat; a fall ploughs a rough trench: how deep each goes (× the carve depth). */
    skidDepth: 0.45,
    fallDepth: 0.7,
    /** Metres over which the groove changes from one kind to another. */
    ease: 0.7,
    /** Tracks start and end over this far (m), as at a jump. */
    soft: 0.5,
    /** Crumbly edges: how uneven (0 = smooth), and the size of the crumbs (m). */
    rough: 0.7,
    roughSize: 0.24,
    /** The pushed-up snow sinks away sooner than the grooves: gone by this share of a track's life. */
    bermLife: 0.85,
  },
};
/** @type {Record<string, [number, number, number, string]>} */
export const carveRanges = {
  'carve.straightDepth': [0, 1, 0.01, 'Groove depth, going straight ×'],
  'carve.wall': [0.06, 0.4, 0.01, 'Groove walls lean out (m)'],
  'carve.straightBerm': [0, 1, 0.01, 'Berms, going straight ×'],
  'carve.bermWidth': [0.12, 1, 0.01, 'Berm width (m)'],
  'carve.ridgeWidth': [0.15, 0.6, 0.01, 'Ridge between the skis: width (m)'],
  'carve.ridge': [0, 1, 0.01, 'Ridge between the skis: raised by ×'],
  'carve.carveRidge': [0, 1, 0.01, 'Ridge left standing in a full carve ×'],
  'carve.edgeFullDeg': [10, 80, 1, 'Edge angle for a full carve (°)'],
  'carve.carveWiden': [0, 1, 0.01, 'Carving widens the track by ×'],
  'carve.powderSoft': [0, 1.5, 0.05, 'Powder: softer by ×'],
  'carve.powderRidge': [0, 1, 0.01, 'Powder: ridge between the skis ×'],
  'carve.outside': [0, 1, 0.01, 'Snow pushed to the outside'],
  'carve.skidDepth': [0, 1, 0.01, 'Skid depth ×'],
  'carve.fallDepth': [0, 1, 0.01, 'Trench after a fall: depth ×'],
  'carve.ease': [0.1, 5, 0.1, 'Groove changes shape over (m)'],
  'carve.soft': [0.1, 2, 0.05, 'Tracks start and end over (m)'],
  'carve.rough': [0, 1, 0.01, 'Crumbly edges'],
  'carve.roughSize': [0.13, 1.5, 0.01, 'Crumb size (m)'],
  'carve.bermLife': [0.1, 1, 0.01, 'Berms are gone by this share of its life'],
};
export const carveLabels = { carve: 'Deep powder tracks' };

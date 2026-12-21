// The mountain's layout: every run, link, jump, cliff, tree island, park
// piece, hidden spot, building and the gondola, each with a name. To move
// something, change its numbers here; the ground, trees, piste map and tests
// all rebuild from this file. Nothing else stores where things are.
//
// Positions are [across, down] in metres, as on the piste map seen from the
// lodge looking up: across = 0 under the gondola, + to the right, − to the
// left; down = 0 at the summit, growing towards the lodge.
//
// Points on a run are [across, down, height, half width]: height is metres
// above the lodge, half width is from the middle of the run to its edge.
// Where runs meet, they share the same point and height.
//
// `along` is metres down that run from its first point.

/**
 * @typedef {'forest' | 'rock' | 'bowl'} EdgeKind forest = a bank thick with trees, rock = steep rock walls, bowl = smooth, open sides to ride up
 */

/**
 * @typedef {object} RunDef
 * @property {string} name
 * @property {'easy' | 'trees' | 'steep' | 'link' | 'hidden'} kind
 * @property {boolean} groomed corduroy snow
 * @property {EdgeKind} edge what holds you in on both sides
 * @property {number[][]} points [across, down, height, half width]
 * @property {{ name: string, along: number, drop: number, run: number }[]} [cliffs] a sheer drop of `drop` metres over `run` metres
 * @property {{ along: number, height: number, width: number }[]} [rollers] smooth bumps right across the run
 * @property {{ name: string, along: number, offset: number, height: number, length: number, width: number }[]} [jumps] natural snow ramps; offset = metres to the right of the middle going down
 * @property {{ name: string, along: number, offset: number, length: number, width: number }[]} [islands] clumps of trees in the run
 */

/** @typedef {typeof layout} Layout */

export const layout = {
  name: 'Juniper Peak',

  /** The edges of the map block, metres. */
  bounds: { left: -400, right: 360, top: -120, bottom: 1000 },

  /** Where a run starts and the gondola drops you off: facing the three-way split. */
  summit: { name: 'Summit', at: [0, 6] },

  /** @type {RunDef[]} */
  runs: [
    {
      name: 'Homeward', kind: 'easy', groomed: true, edge: 'forest',
      points: [
        [0, 0, 240, 20], [-95, 62, 219, 18], [-215, 145, 189, 17], [-268, 245, 166, 17],
        [-215, 345, 143, 17], [-105, 402, 119, 17], [-20, 460, 100, 20], [52, 530, 81, 19],
        [42, 620, 62, 16], [12, 710, 42, 15], [18, 800, 20, 15], [0, 885, 7, 18],
      ],
      rollers: [
        { along: 175, height: 0.9, width: 8 }, { along: 205, height: 0.9, width: 8 },
        { along: 470, height: 1, width: 9 }, { along: 505, height: 1, width: 9 },
        { along: 905, height: 0.9, width: 8 }, { along: 935, height: 0.9, width: 8 },
      ],
    },
    {
      name: 'Timber Run', kind: 'trees', groomed: false, edge: 'forest',
      points: [
        [0, 0, 240, 18], [12, 95, 213, 15], [-45, 185, 185, 15], [-72, 280, 157, 17],
        [-35, 375, 127, 15], [-20, 460, 100, 18], [-98, 545, 78, 15], [-130, 650, 55, 18],
        [-85, 765, 28, 16], [0, 885, 7, 18],
      ],
      jumps: [
        { name: 'Stump Jump', along: 150, offset: 0, height: 0.9, length: 7, width: 9 },
        { name: 'Windlip', along: 345, offset: 4, height: 1.3, length: 9, width: 10 },
        { name: 'Log Pile', along: 625, offset: 0, height: 1.2, length: 8, width: 9 },
        { name: 'Last Hop', along: 830, offset: 0, height: 1, length: 7, width: 10 },
      ],
      islands: [
        { name: 'First Pines', along: 264, offset: 0, length: 34, width: 8 },
        { name: 'The Twins', along: 552, offset: -1, length: 22, width: 7 },
        { name: 'Owl Trees', along: 432, offset: 0, length: 26, width: 7 },
        { name: 'Middle Wood', along: 705, offset: 0, length: 44, width: 9 },
        { name: 'Low Pines', along: 775, offset: 2, length: 26, width: 7 },
      ],
    },
    {
      name: 'The Plunge', kind: 'steep', groomed: false, edge: 'rock',
      points: [
        [0, 0, 240, 18], [60, 47, 226, 16], [118, 122, 186, 17], [142, 208, 148, 16],
        [152, 262, 117, 17], [156, 340, 101, 16], [135, 450, 87, 15], [110, 540, 76, 20],
        [108, 600, 65, 22], [108, 660, 52, 22], [108, 720, 38.5, 22], [106, 775, 26.5, 20],
        [70, 842, 14.5, 18], [0, 885, 7, 18],
      ],
      cliffs: [{ name: 'The Cliff', along: 280, drop: 10, run: 5 }],
    },
    {
      name: 'Cat Track', kind: 'link', groomed: true, edge: 'forest',
      points: [
        [12, 95, 213, 10], [26, 160, 196, 10], [56, 235, 172, 9], [92, 310, 145, 10],
        [118, 385, 113, 11], [135, 450, 87, 13],
      ],
    },
    {
      name: 'The Hollow', kind: 'hidden', groomed: false, edge: 'bowl',
      points: [[-45, 185, 185, 8], [-76, 240, 168, 8], [-114, 288, 151, 9], [-150, 328, 138, 17], [-146, 372, 127, 13], [-105, 402, 119, 14]],
    },
    {
      name: 'The Keyhole', kind: 'hidden', groomed: false, edge: 'rock',
      points: [[118, 122, 186, 8], [156, 160, 170, 7], [204, 204, 151, 7], [240, 258, 132, 8], [250, 318, 116, 8], [236, 380, 105, 8], [190, 425, 96, 9], [135, 450, 87, 12]],
    },
  ],

  /** Places where you can switch runs (shown on the piste map). */
  junctions: [
    { name: 'Crossroads', at: [-20, 460] },
    { name: 'Lower Meadow', at: [80, 550] },
  ],

  /**
   * The park, on the last straight of The Plunge. It runs straight down the
   * hill (rails only work that way). `at` is metres down from its start.
   */
  park: {
    name: 'Juniper Park',
    start: [108, 575],
    jumps: { across: -6, smallAt: 30, mediumAt: 92, largeAt: 165 },
    rails: { across: 14, boxAt: 22, railAt: 72, longRailAt: 138,
      /** A little snow ramp leads up to each one, its lip this far before the start. */
      ramp: { height: 0.55, length: 5, width: 3.2, gap: 1.2 } },
  },

  /** Hidden spots: finding one shows a card and pins it on the map. */
  secrets: [
    { id: 'hollow', name: 'The Hollow', at: [-148, 330], radius: 20, text: 'An old cabin in a secret bowl. Ride up the sides!' },
    { id: 'keyhole', name: 'The Keyhole', at: [249, 305], radius: 16, text: 'A slot in the rock that sneaks round the cliff.' },
  ],

  /** Rocky peaks outside the runs, for the skyline: height is metres added at the middle. */
  peaks: [
    { name: 'The Horn', at: [-55, -75], height: 42, radius: 42 },
    { name: 'Little Horn', at: [70, -60], height: 26, radius: 34 },
    { name: 'West Tooth', at: [-165, 235], height: 16, radius: 34 },
    { name: 'East Tooth', at: [70, 385], height: 18, radius: 40 },
  ],

  /** Buildings: `facing` is a spot the front door looks at. */
  buildings: [
    { name: 'The Lodge', at: [-33, 903], facing: [0, 872], size: 1.25 },
    { name: 'Ski School', at: [31, 902], facing: [0, 872], size: 0.8 },
    { name: 'Old Cabin', at: [-177, 345], facing: [-150, 330], size: 0.42 },
  ],

  /** The one lift. Towers stand at these distances down from the summit, clear of the runs. */
  gondola: { name: 'Juniper Gondola', bottom: [0, 893], top: [0, -20], towers: [165, 330, 575, 790] },
};

/**
 * Layout position to world position: x = metres across the other way (right
 * when skiing down), z = minus the distance down.
 * @param {number[]} at [across, down]
 */
export function toWorld(at) {
  return { x: at[0] === 0 ? 0 : -at[0], z: at[1] === 0 ? 0 : -at[1] };
}

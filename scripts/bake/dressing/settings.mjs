// The numbers behind the dressing. Change one, then run
// `node scripts/bake/dressing.mjs` to plant the mountain again.

/** The kinds of tile, in the order they're saved. The last three are fixed ground: a run, its banks with trees, its banks without. */
export const TILES = /** @type {const} */ (['open', 'sparse', 'glade', 'dense', 'edge', 'rocks', 'cliff', 'kicker', 'clearing', 'run', 'bank', 'bare']);
/** @typedef {(typeof TILES)[number]} TileName */

/** @typedef {typeof dressingSettings} DressingSettings */

export const dressingSettings = {
  /** Seeds tried, first to last, until a layout passes every check. */
  seed: 11,
  seeds: 40,
  /** Metres along a tile's side. A whole number of ground points, and it must divide the map. */
  tile: 20,
  backtracks: 3000,

  /** What may sit beside what (either way round, corners too). */
  beside: /** @type {[TileName, TileName[]][]} */ ([
    ['open', ['open', 'sparse', 'edge', 'rocks', 'cliff', 'kicker', 'run', 'bank', 'bare']],
    ['sparse', ['sparse', 'glade', 'dense', 'edge', 'rocks', 'cliff', 'kicker', 'run', 'bank', 'bare']],
    ['glade', ['glade', 'dense', 'edge', 'kicker', 'clearing', 'run', 'bank', 'bare']],
    ['dense', ['dense', 'edge', 'clearing', 'bank']],
    ['edge', ['edge', 'rocks', 'cliff', 'run', 'bank', 'bare']],
    ['rocks', ['rocks', 'cliff', 'kicker', 'run', 'bank', 'bare']],
    ['cliff', ['cliff', 'run', 'bank', 'bare']],
    ['kicker', ['kicker', 'run', 'bank', 'bare']],
    ['clearing', ['clearing']],
    ['run', ['run', 'bank', 'bare']],
    ['bank', ['bank', 'bare']],
    ['bare', ['bare']],
  ]),
  /** Neighbours that go well together: how many times likelier one is beside the other. */
  likes: /** @type {[TileName, TileName, number][]} */ ([
    ['open', 'open', 2.6], ['sparse', 'sparse', 1.5], ['glade', 'glade', 1.9], ['dense', 'dense', 2.6], ['rocks', 'rocks', 1.8], ['cliff', 'cliff', 2.2],
    ['open', 'bank', 0.35], ['dense', 'bank', 1.3], ['glade', 'bank', 1.4], ['cliff', 'rocks', 1.5], ['edge', 'edge', 0.7], ['clearing', 'clearing', 0.02],
  ]),

  /** Which spots suit what. */
  land: {
    /** Trees thin out over this many metres of height, wandering up and down by `treeLineWander`. */
    treeLine: 210, treeLineFade: 26, treeLineWander: 14,
    /** Trees thin out over these slopes, degrees; cliff bands need at least this. */
    treeSteep: 41, treeTooSteep: 47, cliffSteep: 41,
    /** How likely rock gardens are where the snow lies deep too. */
    rocky: 0.2,
    /** How wooded the mountain is, between the big patches (0 = hardly, 1 = mostly). */
    wooded: 0.6,
    /** Metres across for the big patches of forest and open snow. */
    patch: 130,
    /** How close to a line its theme is felt, metres, and how strongly. */
    themeReach: 34, themePull: 9,
  },

  explore: { seed: 7, every: 22, tries: 20, rounds: 3 },
  /** The off-run lines the dressing is planned around. */
  lines: { count: 10, apart: 22, share: 0.45, leastFree: 75,
    /** Share of robots that must get down it without too much trouble before anything is planted. */
    follow: 0.8 },

  kickers: {
    count: 8, apart: 45,
    /** Likely spots tried, sharpest first. The snow is soft and round, so most of them hardly throw you: many are needed. */
    tries: 1900,
    /** Speed at the lip in the tests, m/s, and metres of straight run-in. */
    speeds: [10, 13, 15.5], runIn: 22,
    /** Air time wanted, seconds, and the steepest and flattest landing, degrees. */
    leastAir: 0.5, mostAir: 1.7, landing: [12, 43],
    /** Metres kept clear to each side, and past the landing. */
    clear: 5, after: 22,
    /** The two small trees that mark it: metres to each side of the lip. */
    gate: 6.2,
  },

  /**
   * What grows on each tile. area = square metres for each clump of trees, clump = the
   * most trees in one, gap = metres between clumps' trunks, size = smallest and
   * biggest tree, snag = share of dead ones; stones = square metres for each group of
   * boulders, crags = the same for rows of rock across the slope, twigs = the same for twigs.
   */
  grow: /** @type {Record<TileName, { area: number, clump: number, gap: number, size: number[], snag: number, stones: number, crags: number, twigs: number }>} */ ({
    open: { area: 6000, clump: 3, gap: 14, size: [0.8, 1.5], snag: 0.15, stones: 9000, crags: 0, twigs: 5000 },
    sparse: { area: 430, clump: 4, gap: 11, size: [0.7, 1.65], snag: 0.06, stones: 4500, crags: 0, twigs: 1500 },
    glade: { area: 142, clump: 2, gap: 7.8, size: [0.95, 1.65], snag: 0.02, stones: 0, crags: 0, twigs: 1800 },
    dense: { area: 56, clump: 2, gap: 6, size: [0.75, 1.6], snag: 0.03, stones: 0, crags: 0, twigs: 0 },
    edge: { area: 95, clump: 4, gap: 6.4, size: [0.5, 1.3], snag: 0.05, stones: 5000, crags: 0, twigs: 900 },
    rocks: { area: 1500, clump: 2, gap: 12, size: [0.6, 1.2], snag: 0.35, stones: 270, crags: 1500, twigs: 700 },
    cliff: { area: 0, clump: 1, gap: 9, size: [0.55, 0.9], snag: 0.4, stones: 800, crags: 210, twigs: 0 },
    kicker: { area: 900, clump: 2, gap: 12, size: [0.6, 1.3], snag: 0.05, stones: 2000, crags: 0, twigs: 2000 },
    clearing: { area: 0, clump: 1, gap: 9, size: [0.8, 1.2], snag: 0, stones: 0, crags: 0, twigs: 1500 },
    run: { area: 0, clump: 1, gap: 9, size: [0.8, 1.2], snag: 0, stones: 0, crags: 0, twigs: 0 },
    bank: { area: 85, clump: 2, gap: 5, size: [0.8, 1.6], snag: 0.03, stones: 0, crags: 0, twigs: 0 },
    bare: { area: 2000, clump: 2, gap: 9, size: [0.7, 1.3], snag: 0.1, stones: 5000, crags: 0, twigs: 0 },
  }),
  plant: {
    /** The tiles' edges wander by this many metres, in bumps this big, so no grid shows. */
    wander: 13, wanderSize: 46,
    /** Thicker and thinner patches inside a tile: how much, and metres across. */
    patchy: 0.75, patchSize: 27,
    /** Beside protected ground, over this many metres, trees stand as thick as they do inside it. */
    blend: 24,
    /** Trunks of a clump stand this far apart, metres. */
    clumpGap: [1.9, 3.4],
    /** Kept clear to each side of the off-run lines, metres. */
    lane: 3.2,
    /** And this much more to the edge of a boulder. */
    rockLane: 1.2,
    /** Boulders: radius in metres of big ones (you crash) and of little ones, how many little ones go with each, metres between groups and to the nearest trunk. */
    boulder: [1.15, 2.5], stone: [0.3, 0.75], stonesEach: 4, boulderGap: 8.5, boulderToTree: 4,
    /** Rows of crags: radius of each, how many, metres between rows, and the way through between two in a row. */
    crag: [1.3, 2.7], cragsEach: [2, 4], cragGap: 9, cragWay: [2.2, 4],
    /** Snow-laden trees: share of them high up, from this height (metres) to the tree line. */
    snowy: 0.6, snowyFrom: 90,
  },

  checks: {
    /** Room a skier needs, metres to each side: in glades, and to get through anywhere else. */
    gladeRoom: 2.7, room: 1.3,
    /** Shares that must be reachable, and lead back to a run. */
    glade: 0.93, wayIn: 0.93, wayOut: 0.985,
    /** Skiers who only know "downhill", dropped this many metres apart all over: each must reach the lodge within this many seconds. */
    drops: [45, 31], dropLimit: 235,
    /** Most crashes into new trees and boulders for each skier on a line, on average. */
    crashes: 0.25,
  },
};

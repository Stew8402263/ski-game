// Every number the terrain bake uses, in one place. Distances are metres.
// After changing one: node scripts/bake/terrain.mjs, then the mountain checks.

export const bakeSettings = {
  /** The same seed always gives exactly the same mountain. */
  seed: 1809,
  /** Grid spacing for the big valleys, for the droplets, and for the saved maps. */
  valleyCell: 2,
  dropletCell: 1,

  /** Extra rock heaved up away from the runs, before any water touches it: ridges `size` metres apart with tops `rounded` off (0 = knife edges). */
  relief: { height: 16, size: 150, layers: 2, rounded: 0.12, detail: 0, detailSize: 14, smooth: 14 },

  /**
   * Rivers and gullies: how branching valleys get cut over thousands of
   * years. `cut` is how fast water cuts, `areaPower` how much more a big
   * stream cuts than a trickle, and `gathers` how many square metres of slope
   * it takes before water starts cutting (so faces stay clean above the
   * gullies). `lift` is how fast the rock rises (each step), `creep` how much
   * slopes round off, `steepest` the steepest face that stands up (rise per
   * metre; `cragSteepest` in the crags), and `hardness` how much that and the cutting vary from place to place.
   *
   * The ground may only move so far from its sculpted shape: up by `leash`
   * metres per metre away from anything protected (more and more further out,
   * `leashGrows`), so towers don't end up in craters; and down only from
   * `sinkFrom` metres away (`sinkGrows`), because the ground beside a run has
   * to hold you in, by `deepest` at the most.
   */
  valleys: { steps: 140, cut: 0.05, areaPower: 0.46, gathers: 140, lift: 0.46, creep: 0.14, steepest: 0.62, cragSteepest: 1.15,
    hardness: 0.32, hardnessSize: 75, leash: 0.15, leashGrows: 0.009,
    sinkFrom: 20, sinkGrows: 0.005, deepest: 32 },

  /** Combs out bumps shallower than `keep` metres (over about `size` metres), so faces are clean and the real ridges and gullies stay crisp; `keepAfter` is the same, after the raindrops. */
  tidy: { size: 5, keep: 0.7, keepAfter: 0.45 },

  /** Raindrops rolling downhill, digging where they run fast and dropping soil where they slow down. */
  droplets: {
    count: 60000, life: 70, inertia: 0.12, capacity: 3.2, leastSlope: 0.02, erode: 0.05, deposit: 0.2,
    evaporate: 0.018, gravity: 4, brush: 3, mostSpeed: 6,
  },

  /** Patches that keep their crags: metres across, how rare (`from`, 0 = half the mountain, 1 = none), how quickly they start, metres clear of the runs, and how much of the snow stays off them. */
  crags: { size: 130, from: 0.1, edge: 0.22, clear: 40, keep: 0.85 },

  /** Deep snow, laid in layers (pillow.mjs): starts `from` metres outside protected ground, in full `over` metres further on. */
  pillow: { from: 4, over: 26, layers: [{ round: 4.5, wide: 24, fill: 0.42 }, { round: 4, wide: 12, fill: 0.5 }] },

  /** Wind drifts (drifts.mjs), biggest first: metres long, wide and high, how far they lean over, and how far apart the groups of them are. They fade out on slopes from `fadeFrom` to `fadeTo` degrees; `smooth` (metres) keeps their edges wide enough for the grid. */
  drifts: {
    windFromDeg: 326, fadeFrom: 32, fadeTo: 42, smooth: 1.2,
    layers: [{ long: 60, wide: 15, high: 0.9, lean: 0.3, patch: 130 }, { long: 30, wide: 8, high: 0.45, lean: 0.25, patch: 70 }],
  },

  /** Faces steeper than `talus` (rise per metre) slump a little each pass. */
  thermal: { passes: 40, talus: 1.15, rate: 0.35 },

  /** Snow. `average` is the depth the sculpted ground already includes, so runs don't sit in a trench; `deep` times that lies on open ground. */
  snow: {
    average: 1, deep: 2.1, holdDeg: 36, bareDeg: 56, bareShare: 0.12, hollowGain: 0.22, hollowSmall: 5, hollowWide: 16,
    windFromDeg: 326, windReach: 48, windGain: 0.25, most: 2.55, smooth: 1.6,
  },

  /** The saved change: gentle smoothing so nothing jolts the skier, the least slope down to the lodge, and metres over which changes grow from nothing. */
  finish: { smooth: 1.1, drainSlope: 0.11, fadeIn: 10 },

  /** How far the snow stays below the gondola cable: the clearance the cable was hung with, plus a bit. */
  cable: { clearance: 9.5, halfWidth: 8, sideSlope: 0.7 },
};

/** @typedef {typeof bakeSettings} BakeSettings */

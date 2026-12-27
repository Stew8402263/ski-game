// The mountain: how its ground, trees, boulders and gondola are built and
// drawn. Where things are lives in world/mountain/layout.js. Spread into the
// main tuning object in tuning.js.

export const mountainTuning = {
  mountain: {
    /** Metres between ground points. */
    gridCell: 4,
    /** Banked turns: rise per metre for a bend, × the bend's tightness (1 ÷ radius), and the most. */
    bankPerCurve: 14,
    bankMax: 0.16,
    /** Everywhere can slide down to the lodge on at least this slope (rise per metre). The skier stops below 0.05. */
    drainSlope: 0.1,
    /** Lumpiness of the wild ground outside the runs, metres. */
    roughness: 4,
    /** Ridges and gullies far from the runs: height and width, metres. */
    ridgeHeight: 16,
    ridgeSize: 110,
    /** The forest beside a run starts this many metres past its edge and ends at this many. */
    treeGap: 2,
    treeBand: 46,
    /** Snow steeper than this many degrees shows rock. */
    rockDeg: 40,
    /** How green the snow looks in forests from far away (0 to 1). */
    forestTint: 0.3,
    /** Metres between possible tree spots. */
    treeSpacing: 7,
    // Metres between the trees in the clumps you ski around.
    islandTreeGap: 4.5,
    /** Chance of a tree at each spot in a forest (0 to 1). */
    forestDensity: 0.75,
    /** No trees on slopes steeper than this, degrees. */
    treeSlopeDeg: 46,
    /** Tree sizes, the height of a size 1 tree (m), and how much taller big ones grow (1 = in step with size). */
    treeMinSize: 0.8,
    treeMaxSize: 1.6,
    treeHeight: 6.5,
    treeHeightCurve: 1.7,
    /** Trees keep this many metres clear of the gondola line. */
    liftClear: 9,
    /** Trees are drawn within this many metres of the camera. */
    treeDrawRadius: 320,
    /** Trees within the first distance get full detail and within the second medium (both cast shadows); farther ones are very simple. */
    treeNearRadius: 45,
    treeDetailRadius: 110,
    /** Most trees drawn at once. */
    treeMaxDrawn: 4000,
    /** Hitting a tree within this many metres × its size of its trunk crashes you. */
    treeHitRadius: 0.5,
    /** Full-detail ground within this many metres; then half, quarter, eighth detail. */
    lod1: 180,
    lod2: 450,
    lod3: 1200,
    /** Riding the gondola: metres per second (fast, so rides stay short). */
    rideSpeed: 35,
    /** The other cabins move at this speed, metres per second. */
    cabinSpeed: 6,
    /** Metres between cabins. */
    cabinSpacing: 70,
    /** Ski within this many metres of the bottom station to board. */
    boardRadius: 14,
    /** Lift tower height, metres. */
    towerHeight: 14,
    /** Places within this many metres of you count as found on the piste map. */
    exploreRadius: 36,
    /** The camera draws this far, metres. */
    viewDistance: 8000,
    /** Boulders: metres between possible spots, chance of one on steep rocky ground and in open snow. */
    rockSpacing: 11,
    cliffRocks: 0.35,
    openRocks: 0.03,
    /** Boulders are drawn within this many metres of the camera. */
    rockDrawRadius: 200,
    /** A rock between the camera and the skier isn't drawn while it's this near their line, metres past its own size, unless it's this near the skier. */
    rockViewRoom: 0.5,
    rockViewKeep: 1.5,
    /** Dead twigs: metres between possible spots beside the runs, the chance of a clump, and how far off they're drawn. */
    scrubSpacing: 9,
    scrubChance: 0.14,
    scrubDrawRadius: 110,
  },
};

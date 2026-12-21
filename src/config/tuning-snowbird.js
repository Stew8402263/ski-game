// The Snowbird mountain and its terrain park. Spread into the main tuning
// object in tuning.js.

export const snowbirdTuning = {
  snowbird: {
    /** Groomed runs from OpenStreetMap are drawn this many metres either side of their line. */
    runHalfWidth: 16,
    /** Snow steeper than this many degrees shows rock. */
    rockDeg: 40,
    /** How green the snow looks in forests from far away (0 to 1). */
    forestTint: 0.3,
    /** Metres between possible tree spots. */
    treeSpacing: 11,
    /** Chance of a tree in a forest area (0 to 1). */
    forestDensity: 0.55,
    /** Chance of a tree outside forests, below the tree line. */
    openDensity: 0.05,
    /** No trees above this height, metres above sea level. */
    treeLine: 2950,
    /** No trees on slopes steeper than this, degrees. */
    treeSlopeDeg: 38,
    /** Tree sizes (1 ≈ 6 m tall). */
    treeMinSize: 0.7,
    treeMaxSize: 1.5,
    /** Trees are drawn within this many metres of the camera. */
    treeDrawRadius: 420,
    /** Trees within this many metres get full detail; farther ones are simpler. */
    treeDetailRadius: 160,
    /** Most trees drawn at once. */
    treeMaxDrawn: 4000,
    /** Hitting a tree within this many metres × its size of its trunk crashes you. */
    treeHitRadius: 0.5,
    /** Full-detail ground within this many metres; then half, quarter, eighth detail. */
    lod1: 350,
    lod2: 900,
    lod3: 2000,
    /** Haze: starts and is complete at these distances, metres. */
    fogNear: 500,
    fogFar: 5000,
    /** Riding a lift: metres per second (fast, so rides stay short). */
    rideSpeed: 35,
    /** Magic carpets and the Peruvian Tunnel: metres per second. */
    carpetSpeed: 9,
    /** You step off this many metres past the top of a magic carpet or the tunnel. */
    carpetExit: 8,
    /** The Peruvian Tunnel's portals stand at the end of a cut this long and this many metres either side of its middle. */
    tunnelCut: 14,
    tunnelCutHalfWidth: 4,
    /** In the tunnel the screen goes dark over this many metres past each portal. */
    tunnelFade: 12,
    /** Cabins on the other lifts move at this speed, metres per second. */
    cabinSpeed: 6,
    /** Metres between cabins. */
    cabinSpacing: 70,
    /** Ski within this many metres of a bottom station to board. */
    boardRadius: 14,
    /** Lift towers: spacing and height, metres. */
    towerSpacing: 180,
    towerHeight: 14,
    /** You get off this many metres past the top station. */
    exitDistance: 25,
    /** Places within this many metres of you count as found on the piste map. */
    exploreRadius: 150,
    /** The camera draws this far, metres. */
    viewDistance: 8000,
    /** Boulders: metres between possible spots, chance of one on steep rocky ground and in open snow. */
    rockSpacing: 14,
    cliffRocks: 0.3,
    openRocks: 0.015,
    /** Boulders are drawn within this many metres of the camera. */
    rockDrawRadius: 450,
    /** Lodges round lift stations up to this many metres above the lowest station, and how many per station. */
    lodgeBaseRise: 120,
    lodgesPerStation: 3,
  },
  snowbirdPark: {
    /** Where the park starts: metres east and south of the map centre (Gad Valley, near Mid-Gad). */
    x: -1100,
    z: -780,
    /** Kicker positions, metres down the park from its start (0 = none). */
    smallAt: 45,
    mediumAt: 120,
    largeAt: 215,
    /** Kicker line and rail line across the park, metres. */
    kickerX: 0,
    railX: -14,
    /** Rail and box positions, metres down the park. */
    boxAt: 20,
    railAt: 70,
    longBoxAt: 130,
    longRailAt: 190,
  },
};

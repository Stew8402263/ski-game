// Every feel number lives here. The tuning panel (src/ui/tuning-panel.js)
// shows each number listed in `ranges` as a slider and edits this object live.

export const tuning = {
  physics: {
    /** Simulation steps per second (fixed, separate from drawing). */
    stepsPerSecond: 120,
    /** Most physics steps run in one frame, so a long pause can't freeze the game. */
    maxStepsPerFrame: 12,
    /** Gravity in metres per second squared. */
    gravity: 9.81,
  },
  controls: {
    /** Seconds a press takes to reach full turning, so quick taps barely steer. */
    turnRampTime: 0.4,
    /** Points a finger must drag outward for a sharp turn. */
    sharpDragDist: 40,
    /** Points a finger must pull down to start braking. */
    brakeDragDist: 35,
    /** Points pulled down for full braking. */
    brakeFullDist: 110,
    /** Braking strength the moment a pull-down starts (0 to 1). */
    brakeMinStrength: 0.35,
    /** A press shorter than this (seconds) counts as a tap. */
    tapMaxTime: 0.28,
    /** A tap may move at most this many points. */
    tapMaxMove: 18,
  },
  turning: {
    /** Turn rate when pressing and holding, radians per second. */
    turnRate: 2.3,
    /** Turn rate for a sharp turn (drag outward), radians per second. */
    sharpTurnRate: 4,
    /** How much turning slows at speed. Rate is divided by (1 + speed × this). */
    speedFalloff: 0.02,
  },
  carving: {
    /** Skis this many degrees off your travel direction still carve (no speed lost). */
    carveSlipDeg: 10,
    /** Extra degrees over which a carve blends into a full skid. */
    skidBlendDeg: 10,
    /** How fast a carve bends your path toward the skis (per second). */
    carveGrip: 7,
    /** How fast a skid still bends your path (per second). */
    skidGrip: 5,
    /** Sideways friction while skidding. Higher = skids scrub more speed. */
    skidFriction: 0.3,
  },
  speed: {
    /** Snow friction (ski on snow). Stops you on the flat. */
    friction: 0.05,
    /** Air drag. Higher = lower top speed. */
    drag: 0.005,
    /** Speed when starting at the top, metres per second. */
    restartSpeed: 0,
    /** Below this speed (m/s) carving and skidding are skipped. */
    minSpeed: 0.3,
  },
  pushing: {
    /** Speed added by a perfect-rhythm pole push, metres per second. */
    impulse: 1.4,
    /** Pushing fades out completely at this speed (m/s). */
    maxSpeed: 9,
    /** The best time between taps, seconds. */
    idealInterval: 0.37,
    /** Taps this far (seconds) from the ideal rhythm give nothing. */
    rhythmWindow: 0.22,
    /** Strength of the first tap, before a rhythm exists (0 to 1). */
    firstTapStrength: 0.4,
    /** Strength of a tap on the same side as the last one (0 to 1). */
    sameSideStrength: 0.2,
    /** Strength multiplier once you've found the rhythm. */
    rhythmBonus: 1.6,
    /** Good taps in a row needed for the full rhythm bonus. */
    rhythmStreak: 4,
  },
  braking: {
    /** Slowing at full pull-down, metres per second squared. */
    decel: 9,
    /** Turn toward the braking side, radians per second (0 = none). */
    turnRate: 0.3,
  },
  edgeCatch: {
    /** 1 = edge catches on, 0 = off. */
    enabled: 1,
    /** No edge catches on slopes gentler than this, degrees. */
    minSlopeDeg: 18,
    /** Sideways skid speed (m/s) that catches an edge at the minimum slope. */
    sideSpeed: 11,
    /** On a 45° slope the catch speed shrinks to this fraction. */
    steepFactor: 0.6,
    /** Only catches when the skis point across or up the hill (−1 to 1). */
    maxDownhillDot: 0.35,
    /** Seconds lying in the snow after a catch. */
    fallDuration: 1.5,
    /** Slowing while fallen, metres per second squared. */
    fallDecel: 9,
  },
  skier: {
    /** Capsule radius and middle length in metres. */
    radius: 0.28,
    bodyLength: 0.8,
    /** How much the skier leans into turns. */
    leanFactor: 0.04,
    /** How quickly the body swings into a lean (higher = snappier). */
    leanRate: 16,
    /** Most lean, degrees. */
    maxLeanDeg: 35,
    /** How far the skis twist sideways at full braking, degrees. */
    brakeTwistDeg: 60,
  },
  spray: {
    /** Snow puffs per second at a full skid. */
    rate: 300,
    /** Seconds each puff lasts. */
    lifetime: 1,
    /** Puff size in metres. */
    size: 0.6,
    /** How fast puffs fly out, metres per second. */
    speed: 3,
  },
  slope: {
    /** Groomed run width in metres. */
    width: 70,
    /** Section lengths (m) and pitches (degrees) from top to bottom. */
    gentleLength: 150,
    gentleAngle: 8,
    mediumLength: 250,
    mediumAngle: 17,
    steepLength: 200,
    steepAngle: 28,
    flatLength: 150,
    bumpyLength: 220,
    bumpyAngle: 12,
    runoutLength: 80,
    /** Negative = uphill at the end. */
    runoutAngle: -5,
    /** Metres over which one pitch blends into the next. */
    blendLength: 30,
    /** Rolling bumps across the medium section. */
    rollerCount: 3,
    rollerHeight: 1.2,
    rollerWidth: 6,
    /** Moguls in the bumpy section. */
    mogulHeight: 0.8,
    mogulSpacing: 7,
    /** The snow rises this high (m) this far (m) past each edge of the run. */
    bankHeight: 6,
    bankWidth: 25,
    /** Distance between marker poles in metres. */
    markerSpacing: 25,
  },
  mountainView: {
    /** Look-down angle to the snow in degrees (90 = straight down). GMA: about 55–70. */
    pitchDeg: 60,
    /** Never look down more steeply than this (degrees from flat). */
    maxPitchDeg: 85,
    /** Metres either side of the skier used to measure the slope for the angle. */
    slopeSampleDist: 12,
    /** Distance from the skier in metres at far zoom. GMA: roughly 20–30. */
    distance: 24,
    /** How far down the screen the skier sits (0 top, 0.5 middle, 1 bottom), tall screens. GMA: 0.60–0.70. */
    skierScreenTall: 0.64,
    /** Same, for the inner screen sideways. */
    skierScreenWide: 0.6,
    /** Aim this many metres above the skier's feet. */
    aimHeight: 0.8,
    /** Vertical field of view in degrees on tall and on wide screens. */
    fovTall: 50,
    fovWide: 40,
    /** How quickly it turns with your direction (per second). GMA: about 0.5–0.75. */
    turnFollowRate: 0.6,
    /** How quickly it catches up with the skier side to side (per second). */
    followRate: 6,
    /** How quickly it follows the skier up and down (per second). Lower = smoother over bumps. */
    heightRate: 3,
    /** Above this speed (m/s) the camera starts pulling back. */
    speedPullStart: 12,
    /** Extra metres of distance per m/s above that speed. */
    speedPullPerMs: 0.5,
    /** Most extra distance at speed, metres. */
    speedPullMax: 8,
    /** How quickly the pull-back changes (per second). */
    speedPullRate: 1,
    /** Near zoom: distance × this (tap the skier). */
    nearScale: 0.55,
  },
  chaseView: {
    /** Distance behind the skier in metres. */
    behind: 10,
    /** Height above the skier in metres. */
    above: 5,
    /** How far ahead of the skier the camera looks, in metres. */
    lookAhead: 6,
    /** Aim this many metres above the snow ahead. */
    lookHeight: 1,
    /** Vertical field of view in degrees on tall and on wide screens. */
    fovTall: 70,
    fovWide: 55,
    /** How quickly it swings round after a turn (per second). */
    turnFollowRate: 4,
    /** How quickly it catches up with the skier (per second). */
    followRate: 8,
    /** How quickly it follows the skier up and down (per second). */
    heightRate: 6,
    /** Near zoom: distance × this (tap the skier). */
    nearScale: 0.6,
  },
  camera: {
    /** Distance scale per screen layout, so the skier stays a comfortable size. */
    scaleOuterUpright: 1,
    scaleInnerUpright: 1,
    scaleInnerSideways: 1,
    /** How quickly the zoom changes after tapping the skier (per second). */
    zoomRate: 6,
    /** A tap this close to the skier (points) toggles zoom instead of pushing. */
    tapRadius: 45,
    /** The tap target sits this many metres above the skier's feet. */
    tapAimHeight: 0.8,
    /** The camera never gets closer to the snow than this, metres. */
    groundClearance: 2,
    /** Below this speed (m/s) the camera follows the skis, not the travel direction. */
    minTravelSpeed: 1,
    /** If the skier moves further than this in one frame (metres), jump instead of gliding. */
    snapDistance: 50,
  },
  layout: {
    /**
     * Screens whose short side is at least this many points count as the
     * inner screen. Measured on the phone: outer short side 382 (upright)
     * or 466 (sideways), inner 669, so this sits between 466 and 669.
     */
    innerMinShortSide: 565,
    /**
     * Inner screen sideways: the crease runs up and down, this fraction of
     * the game area's width from the left. Measured: game area 867 pt wide,
     * full screen 951 pt with the status strip on the right, so 475.5 / 867.
     */
    foldSideways: 0.548,
    /**
     * Inner screen upright: the crease runs side to side, this fraction of
     * the game area's height from the top. Measured: game area 869 pt tall
     * below an 82 pt status strip, so (951 / 2 - 82) / 869.
     */
    foldUpright: 0.453,
    // The two fold fractions above are only a fallback: the fold is normally
    // worked out from the real screen size (see foldLine in core/layout.js).
    /** Keep buttons and HUD at least this many points away from the fold line. */
    foldClearance: 24,
  },
  render: {
    /** Highest pixel ratio used, to keep big screens fast. */
    maxPixelRatio: 2,
  },
  world: {
    skyColor: 0x9fd3f5,
    snowColor: 0xf4f8fc,
    bankColor: 0xdfe8f2,
    fogNear: 60,
    fogFar: 420,
  },
  debug: {
    /** How many times per second the debug overlay text updates. */
    overlayUpdatesPerSecond: 4,
  },
};

/** @typedef {typeof tuning} Tuning */

/** The values above, before any saved changes are applied. */
export const tuningDefaults = /** @type {Tuning} */ (JSON.parse(JSON.stringify(tuning)));

/**
 * Tuning panel sliders: 'group.key' → [min, max, step, label].
 * Each group becomes a folder; the order here is the order on screen.
 * @type {Record<string, [number, number, number, string]>}
 */
export const ranges = {
  'controls.turnRampTime': [0, 1, 0.01, 'Turn ramp-in (s)'],
  'controls.sharpDragDist': [10, 150, 1, 'Sharp turn drag (pt)'],
  'controls.brakeDragDist': [10, 150, 1, 'Brake pull start (pt)'],
  'controls.brakeFullDist': [20, 300, 1, 'Brake pull full (pt)'],
  'controls.brakeMinStrength': [0, 1, 0.01, 'Brake starting strength'],
  'controls.tapMaxTime': [0.05, 0.5, 0.01, 'Tap max time (s)'],
  'controls.tapMaxMove': [2, 60, 1, 'Tap max move (pt)'],

  'turning.turnRate': [0.2, 5, 0.05, 'Turn rate'],
  'turning.sharpTurnRate': [0.5, 10, 0.1, 'Sharp turn rate'],
  'turning.speedFalloff': [0, 0.2, 0.005, 'Slower turns at speed'],

  'carving.carveSlipDeg': [1, 45, 0.5, 'Carve angle limit (°)'],
  'carving.skidBlendDeg': [1, 45, 0.5, 'Carve → skid blend (°)'],
  'carving.carveGrip': [0.5, 20, 0.1, 'Carve grip'],
  'carving.skidGrip': [0, 10, 0.1, 'Skid grip'],
  'carving.skidFriction': [0, 2, 0.01, 'Skid friction'],

  'physics.gravity': [3, 20, 0.01, 'Gravity'],
  'speed.friction': [0, 0.3, 0.001, 'Snow friction'],
  'speed.drag': [0, 0.03, 0.0001, 'Air drag'],
  'speed.restartSpeed': [0, 20, 0.5, 'Start speed (m/s)'],
  'speed.minSpeed': [0, 2, 0.05, 'Min speed for carving'],

  'pushing.impulse': [0, 5, 0.05, 'Push strength (m/s)'],
  'pushing.maxSpeed': [1, 25, 0.5, 'Push fades out at (m/s)'],
  'pushing.idealInterval': [0.1, 1, 0.01, 'Ideal tap rhythm (s)'],
  'pushing.rhythmWindow': [0.02, 0.6, 0.01, 'Rhythm window (s)'],
  'pushing.firstTapStrength': [0, 1, 0.01, 'First tap strength'],
  'pushing.sameSideStrength': [0, 1, 0.01, 'Same-side tap strength'],
  'pushing.rhythmBonus': [1, 3, 0.05, 'Rhythm bonus'],
  'pushing.rhythmStreak': [1, 10, 1, 'Taps for full bonus'],

  'braking.decel': [0, 20, 0.1, 'Brake power'],
  'braking.turnRate': [0, 2, 0.05, 'Turn toward brake side'],

  'edgeCatch.enabled': [0, 1, 1, 'Edge catches on (1) / off (0)'],
  'edgeCatch.minSlopeDeg': [0, 45, 0.5, 'Min slope (°)'],
  'edgeCatch.sideSpeed': [1, 30, 0.5, 'Skid speed to catch (m/s)'],
  'edgeCatch.steepFactor': [0.1, 1, 0.01, 'Steep slope factor'],
  'edgeCatch.maxDownhillDot': [-1, 1, 0.01, 'Skis across hill limit'],
  'edgeCatch.fallDuration': [0.2, 5, 0.1, 'Time down (s)'],
  'edgeCatch.fallDecel': [0, 30, 0.5, 'Slowing while down'],

  'skier.leanFactor': [0, 0.15, 0.005, 'Lean into turns'],
  'skier.maxLeanDeg': [0, 60, 1, 'Max lean (°)'],
  'skier.leanRate': [1, 40, 0.5, 'Lean speed'],
  'skier.brakeTwistDeg': [0, 90, 1, 'Ski twist when braking (°)'],

  'spray.rate': [0, 400, 5, 'Spray amount'],
  'spray.lifetime': [0.1, 2, 0.05, 'Spray lifetime (s)'],
  'spray.size': [0.05, 1.5, 0.05, 'Spray puff size'],
  'spray.speed': [0, 10, 0.1, 'Spray speed'],

  'slope.width': [20, 150, 1, 'Run width (m)'],
  'slope.gentleLength': [20, 500, 5, 'Gentle length'],
  'slope.gentleAngle': [0, 20, 0.5, 'Gentle pitch (°)'],
  'slope.mediumLength': [20, 600, 5, 'Medium length'],
  'slope.mediumAngle': [5, 30, 0.5, 'Medium pitch (°)'],
  'slope.steepLength': [20, 500, 5, 'Steep length'],
  'slope.steepAngle': [15, 45, 0.5, 'Steep pitch (°)'],
  'slope.flatLength': [0, 400, 5, 'Flat length'],
  'slope.bumpyLength': [20, 500, 5, 'Bumpy length'],
  'slope.bumpyAngle': [0, 30, 0.5, 'Bumpy pitch (°)'],
  'slope.runoutLength': [10, 300, 5, 'Runout length'],
  'slope.runoutAngle': [-15, 10, 0.5, 'Runout pitch (°)'],
  'slope.blendLength': [2, 80, 1, 'Pitch blend (m)'],
  'slope.rollerCount': [0, 8, 1, 'Rollers'],
  'slope.rollerHeight': [0, 4, 0.1, 'Roller height (m)'],
  'slope.rollerWidth': [2, 20, 0.5, 'Roller width (m)'],
  'slope.mogulHeight': [0, 2.5, 0.05, 'Mogul height (m)'],
  'slope.mogulSpacing': [3, 15, 0.5, 'Mogul spacing (m)'],
  'slope.bankHeight': [0, 20, 0.5, 'Edge bank height (m)'],
  'slope.bankWidth': [5, 60, 1, 'Edge bank width (m)'],

  'mountainView.pitchDeg': [20, 89, 1, 'Look-down angle to snow (°)'],
  'mountainView.maxPitchDeg': [45, 90, 1, 'Steepest look-down (°)'],
  'mountainView.slopeSampleDist': [2, 40, 1, 'Slope measured over (m)'],
  'mountainView.distance': [5, 60, 0.5, 'Distance (m)'],
  'mountainView.skierScreenTall': [0.3, 0.9, 0.01, 'Skier height on screen, upright'],
  'mountainView.skierScreenWide': [0.3, 0.9, 0.01, 'Skier height on screen, sideways'],
  'mountainView.aimHeight': [0, 3, 0.1, 'Aim above feet (m)'],
  'mountainView.fovTall': [20, 100, 1, 'Field of view, upright'],
  'mountainView.fovWide': [20, 100, 1, 'Field of view, sideways'],
  'mountainView.turnFollowRate': [0.1, 5, 0.05, 'Turn follow rate'],
  'mountainView.followRate': [0.5, 20, 0.5, 'Follow rate'],
  'mountainView.heightRate': [0.5, 20, 0.5, 'Up-down follow rate'],
  'mountainView.speedPullStart': [0, 30, 0.5, 'Pull back above (m/s)'],
  'mountainView.speedPullPerMs': [0, 2, 0.05, 'Pull back per m/s (m)'],
  'mountainView.speedPullMax': [0, 30, 0.5, 'Most pull back (m)'],
  'mountainView.speedPullRate': [0.1, 5, 0.1, 'Pull back speed'],
  'mountainView.nearScale': [0.2, 1, 0.01, 'Near zoom distance ×'],

  'chaseView.behind': [2, 30, 0.5, 'Behind (m)'],
  'chaseView.above': [0.5, 20, 0.5, 'Above (m)'],
  'chaseView.lookAhead': [0, 30, 0.5, 'Look ahead (m)'],
  'chaseView.lookHeight': [0, 5, 0.1, 'Aim above snow (m)'],
  'chaseView.fovTall': [20, 100, 1, 'Field of view, upright'],
  'chaseView.fovWide': [20, 100, 1, 'Field of view, sideways'],
  'chaseView.turnFollowRate': [0.2, 10, 0.1, 'Turn follow rate'],
  'chaseView.followRate': [0.5, 20, 0.5, 'Follow rate'],
  'chaseView.heightRate': [0.5, 20, 0.5, 'Up-down follow rate'],
  'chaseView.nearScale': [0.2, 1, 0.01, 'Near zoom distance ×'],

  'camera.scaleOuterUpright': [0.5, 2, 0.01, 'Distance ×, outer screen'],
  'camera.scaleInnerUpright': [0.5, 2, 0.01, 'Distance ×, inner upright'],
  'camera.scaleInnerSideways': [0.5, 2, 0.01, 'Distance ×, inner sideways'],
  'camera.zoomRate': [0.5, 20, 0.5, 'Zoom speed'],
  'camera.tapRadius': [10, 150, 1, 'Skier tap size (pt)'],
  'camera.tapAimHeight': [0, 3, 0.1, 'Skier tap centre above feet (m)'],
  'camera.groundClearance': [0.5, 10, 0.5, 'Ground clearance (m)'],
  'camera.minTravelSpeed': [0, 5, 0.1, 'Follow skis below (m/s)'],
  'camera.snapDistance': [5, 200, 1, 'Jump instead of glide over (m)'],
};

/** Folder names for the tuning panel, by group. */
export const groupLabels = {
  controls: 'Controls',
  turning: 'Turning',
  carving: 'Carving & skidding',
  physics: 'Gravity',
  speed: 'Speed & drag',
  pushing: 'Pushing (get speed)',
  braking: 'Braking',
  edgeCatch: 'Edge catch',
  skier: 'Skier look',
  spray: 'Snow spray',
  slope: 'Test slope',
  mountainView: 'Mountain view camera',
  chaseView: 'Chase view camera',
  camera: 'Camera framing & zoom',
};

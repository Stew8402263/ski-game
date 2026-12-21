// Every feel number lives here. The tuning panel (src/ui/tuning-panel.js)
// shows each number listed in `ranges` as a slider and edits this object live.
// Slider ranges and folder names live in tuning-ranges.js and are re-exported here.
export { ranges, groupLabels } from './tuning-ranges.js';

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
  air: {
    /** Two thumbs pressed this close together (seconds) count as a jump. */
    jumpPairTime: 0.12,
    /** Upward speed a jump adds anywhere, metres per second. */
    popSpeed: 3.5,
    /** Extra jump speed when timed right at a lip, metres per second. */
    lipPopSpeed: 4,
    /** A jump this many seconds before reaching a lip still gets some lip bonus. */
    lipWindow: 0.3,
    /** A jump this many seconds after flying off a lip still pops (a little late). */
    lateWindow: 0.12,
    /** A sharp drop in the snow's pitch of at least this many degrees counts as a lip. */
    lipBreakDeg: 12,
    /** How hard it is to leave the ground over a crest (1 = real physics, higher = stickier). */
    stickiness: 1.5,
    /** How quickly the skis tilt to match the slope below while flying (per second). */
    levelRate: 4,
  },
  tricks: {
    /** Points a thumb must drag in the air for a full-strength trick. */
    dragDist: 70,
    /** Drags smaller than this fraction of that do nothing (0 to 1). */
    deadZone: 0.3,
    /** A thumb counts as up/down only if that part is this many times its sideways part. */
    diagonalRatio: 0.8,
    /** Flip speed at full drag, degrees per second. */
    flipRate: 420,
    /** Spin speed with one thumb at full drag, degrees per second (both thumbs = double). */
    spinRate: 330,
    /** Roll speed at full drag, degrees per second. */
    rollRate: 380,
    /** Cork spin: how much of a flip one thumb up/down adds while spinning (0 to 1). */
    corkTilt: 0.45,
    /** Off-axis flip: spin speed added by dragging sideways while flipping (0 to 1). */
    offAxisSpin: 0.6,
    /** Tucked flip (thumbs inward) spins this much faster (0.3 = 30%). */
    tuckBoost: 0.3,
    /** Layout flip (thumbs outward) spins this much slower. */
    layoutSlow: 0.2,
    /** How quickly a trick reaches full speed (per second). */
    spinUp: 10,
    /** How quickly rotation dies away after letting go (per second). */
    releaseDamping: 8,
    /** Letting go levels the skis for landing only when within this many degrees. */
    assistDeg: 55,
    /** Align landing (hold both still): how quickly you line up with the landing (per second). */
    alignRate: 3.5,
    /** Align landing also stops rotation this quickly (per second). */
    alignDamping: 9,
    /** Long jump: arms out makes gravity this much weaker (0.3 = 30%). */
    longJumpFloat: 0.3,
    /** Arms in makes gravity this much stronger, to land sooner. */
    longJumpSink: 0.6,
    /** Shifty: how far the skis twist, degrees. */
    shiftyDeg: 55,
    /** Shifty counts as a trick when held at least this long, seconds. */
    shiftyMinTime: 0.25,
    /** Spins count in 180° steps; this many degrees short still counts. */
    spinTolerance: 40,
    /** Flips and rolls count whole turns; this many degrees short still counts. */
    flipTolerance: 70,
    /** Press: holding both up/down as you land holds a press this many seconds, chaining your combo. */
    pressTime: 2.5,
    /** Spin tap: how close a tree must be (metres beyond its branches) to tap it. */
    spinTapReach: 0.8,
    /** Spin tap: added spin, degrees per second. */
    spinTapRate: 720,
    /** Switching back to forwards (pull a side down) takes this long on screen, seconds. */
    switchBackTime: 0.25,
    /** Seconds the trick names stay on screen. */
    popupTime: 2,
  },
  scoring: {
    /** Points for each 180° of spin. */
    spinPoints: 10,
    /** Points for each whole flip. */
    flipPoints: 30,
    /** Points for each whole roll. */
    rollPoints: 25,
    /** Points for a shifty. */
    shiftyPoints: 5,
    /** Points for each metre slid on a rail. */
    railPoints: 4,
    /** Points for each metre slid on a box. */
    boxPoints: 3,
    /** Points for a spin tap. */
    spinTapPoints: 20,
    /** Cork, rodeo, misty and off-axis tricks score this many times more. */
    offAxisBonus: 1.3,
    /** Layout flips score this many times more. */
    layoutBonus: 1.2,
    /** Each extra different trick on a jump (or press chain) adds this to the multiplier. */
    comboStep: 0.5,
    /** Switch takeoffs score this many times more. */
    switchBonus: 1.25,
    /** The same trick as on your last jump scores this fraction. */
    repeatFactor: 0.5,
    /** Landing grade multipliers. */
    perfectFactor: 1.2,
    goodFactor: 1,
    sketchyFactor: 0.5,
  },
  rails: {
    /** You land on a rail or box if you come down within this many metres of its edge. */
    catchMargin: 0.35,
    /** Landing on with the skis more than this many degrees off the bar (forwards or switch) knocks you off. */
    landDeg: 30,
    /** Landing tilted more than this many degrees knocks you off. */
    tiltDeg: 40,
    /** Sliding friction on a bar (lower = faster). */
    friction: 0.04,
    /** Slowest speed you keep when landing on a bar, metres per second. */
    minSpeed: 3,
    /** How fast balance drifts away from the middle on its own (per second). */
    instability: 1.1,
    /** Side-to-side wobble that you have to correct. */
    wobble: 0.5,
    /** Wobbles per second. */
    wobbleRate: 0.7,
    /** How hard holding a side pushes your balance back. */
    control: 2.2,
    /** Landing off-centre starts you this tipped (0 to 1). */
    offCentre: 0.5,
    /** Spin on the bar (drag a side outward), degrees per second. */
    spinRate: 400,
    /** Spinning on the bar makes you this much more unsteady. */
    spinUnsteady: 0.6,
    /** Falling off drops you this many metres to the side. */
    fallOffset: 0.9,
    /** How far the skier leans at the edge of balance, degrees. */
    leanDeg: 30,
  },
  trees: {
    /** Fraction of your speed kept when hitting a tree (0 = stop dead). */
    keepSpeed: 0.1,
  },
  landing: {
    /** Skis within this many degrees of lined up = Perfect. */
    perfectDeg: 10,
    /** Within this many degrees = Good. */
    goodDeg: 22,
    /** Within this many degrees = Sketchy. More than this is a crash. */
    sketchyDeg: 40,
    /** Hops shorter than this (seconds) aren't graded and never crash. */
    minAirTime: 0.35,
    /** Speed added by a Perfect landing, metres per second. */
    perfectBoost: 1.5,
    /** Fraction of your speed lost on a Sketchy landing. */
    sketchySpeedLoss: 0.25,
    /** Seconds the skier wobbles after a Sketchy landing. */
    wobbleTime: 0.7,
    /** Seconds tumbling and lying in the snow after a crash. */
    crashDuration: 2.5,
    /** Slowing while tumbling, metres per second squared. */
    crashDecel: 6,
    /** No edge catches for this many seconds after landing. */
    edgeGrace: 0.5,
    /** Seconds the landing grade stays on screen. */
    popupTime: 1.3,
  },
  rewind: {
    /** Each tap of Rewind goes back this many seconds. */
    seconds: 3,
    /** How much history is kept, seconds. */
    historySeconds: 30,
    /** Snapshots saved per second. */
    snapshotsPerSecond: 20,
    /** How long the quick reverse playback takes, seconds. */
    playbackTime: 0.35,
  },
  skier: {
    /** Body length in metres (sets how high the skier bounces when tumbling). */
    bodyLength: 0.8,
    /** How much the skier leans into turns. */
    leanFactor: 0.04,
    /** How quickly the body swings into a lean (higher = snappier). */
    leanRate: 16,
    /** Most lean, degrees. */
    maxLeanDeg: 35,
    /** How far the skis twist sideways at full braking, degrees. */
    brakeTwistDeg: 60,
    /** How far the skier rocks after a Sketchy landing, degrees. */
    wobbleDeg: 14,
    /** Wobbles per second after a Sketchy landing. */
    wobbleRate: 3,
    /** Riding switch, the head turns to look back this many degrees. */
    headTurnDeg: 140,
    /** Skis tip this many degrees during a press. */
    pressTiltDeg: 12,
    /** How fast the skier cartwheels when crashing, turns per metre travelled. */
    tumbleSpin: 0.12,
    /** Shadow under the skier: size (m), darkness (0 to 1), and how fast it fades with height. */
    shadowSize: 0.7,
    shadowOpacity: 0.25,
    shadowFade: 0.15,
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
  park: {
    /** Where the park line runs across the run, metres (negative = left). */
    x: -20,
    /** Each feature's start (metres down the run, 0 = none) and length. */
    boxAt: 160,
    boxLength: 14,
    railAt: 240,
    railLength: 18,
    longBoxAt: 290,
    longBoxLength: 24,
    longRailAt: 470,
    longRailLength: 28,
    /** Box and rail top heights above the snow, metres. */
    boxHeight: 0.45,
    railHeight: 0.7,
    /** Box and rail widths, metres. */
    boxWidth: 0.9,
    railWidth: 0.12,
  },
  jumps: {
    /** Where each kicker's lip is, metres down the run (0 = no kicker). */
    smallAt: 110,
    /** Lip height and ramp length in metres. */
    smallHeight: 1,
    smallLength: 6,
    mediumAt: 370,
    mediumHeight: 1.8,
    mediumLength: 9,
    largeAt: 470,
    largeHeight: 3,
    largeLength: 13,
    /** Kicker width in metres. */
    width: 12,
    /** How far across the run the kickers sit, metres (0 = middle). */
    offsetX: 0,
    /** Back face length = lip height × this. Smaller = steeper drop behind the lip. */
    backScale: 1.2,
  },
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
    /** If the frame rate stays below this, the pixel ratio steps down to keep things smooth. */
    lowFps: 50,
    /** Never drop the pixel ratio below this. */
    minPixelRatio: 1,
  },
  look: {
    /** The low sun: compass direction it shines from (degrees) and height above the horizon (degrees). */
    sunAzimuthDeg: 235,
    sunElevationDeg: 27,
    /** Sunlight and sky-light brightness. */
    sunIntensity: 3.3,
    skyIntensity: 1.9,
    /** Shadows are drawn in a square this many metres either side of the view's centre. */
    shadowRange: 75,
    /** Shadow sharpness: texture size in pixels (bigger = crisper but slower). */
    shadowMapSize: 2048,
    /** The shadow square sits this many metres ahead of the skier, towards the top of the screen. */
    shadowAhead: 18,
    /** Trees within this many metres of the view's centre cast shadows. */
    treeShadowRadius: 110,
    /** Snow surface: fine grain, groomed corduroy lines, wind ripples, old ski tracks (0 = off). */
    grain: 0.06,
    corduroy: 0.06,
    corduroySpacing: 0.4,
    ripples: 0.03,
    oldTracks: 0.22,
    /** Falling snow: flakes, their size in points, how fast they fall (m/s). */
    flakes: 350,
    flakeSize: 3.5,
    fallSpeed: 1.2,
    /** Big soft out-of-focus snowflakes close to the camera. */
    bokehCount: 18,
    bokehSize: 70,
    bokehOpacity: 0.14,
    /** Tilt-shift: blur at the top and edges of the screen, in points (0 = off), and how much of the middle stays sharp (0 to 1). */
    tiltShiftBlur: 2.5,
    tiltShiftClear: 0.55,
  },
  world: {
    skyColor: 0x9fd3f5,
    snowColor: 0xf4f8fc,
    bankColor: 0xdfe8f2,
    kickerColor: 0xc9d9f0,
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


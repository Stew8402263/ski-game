// Every number for how the skiing, tricks, touches and camera feel, in one
// place. Metres, seconds and degrees unless it says otherwise. The sliders
// are in tuning-feel-ranges.js. The names are all new for version 0.20.0, so
// slider changes saved for the old skiing can't leak into this one.
//
// `knobs` are the ten big sliders in the pause menu: 1 = as designed. Physics
// and camera code multiply their own numbers by them, nowhere else.

export const feelTuning = {
  knobs: {
    /** Tighter turns above 1. */
    turnSharpness: 1,
    /** Turns build and settle more slowly above 1. */
    turnSmoothness: 1,
    /** Skis hold their line harder above 1, slide more below. */
    grip: 1,
    /** Drifts scrub off more speed above 1. */
    driftSlowdown: 1,
    /** Faster straight down above 1. */
    topSpeed: 1,
    /** Jumps pop higher above 1. */
    jumpHeight: 1,
    /** Spins, flips and rolls turn faster above 1. */
    spinSpeed: 1,
    /** Landings forgive bigger mistakes above 1. */
    landingForgiveness: 1,
    /** The camera sits higher and further away above 1. */
    cameraHeight: 1,
    /** The camera swings round sooner above 1. */
    cameraTurnSpeed: 1,
  },
  sim: {
    /** Simulation steps per second (fixed, separate from drawing). */
    stepsPerSecond: 120,
    /** Most steps run in one frame, so a long pause can't freeze the game. */
    maxStepsPerFrame: 12,
    /** Gravity, metres per second squared. */
    gravity: 9.81,
    /** Speed when starting at the top. */
    startSpeed: 0,
  },

  // --- Skiing on snow (src/motion/snow/) ---
  glide: {
    /** The slope is averaged over this length under the skis, so small bumps don't jitter. */
    skiLength: 2.2,
    /** Snow friction on groomed runs and in powder. */
    friction: 0.045,
    powderFriction: 0.075,
    /** Air drag. Higher = lower top speed. Powder adds this many times more. */
    drag: 0.0048,
    powderDrag: 1.35,
    /** Seconds for the snow to change from groomed to powder under you. */
    powderEase: 0.35,
    /** Below this speed (m/s) the skis don't skid. */
    minSpeed: 0.3,
    /** The legs soak up bumps: you only take off if the snow drops further than this (m) below your path within this long (s). */
    legReach: 0.2,
    legTime: 0.25,
    /** Slowing when sliding tails first, metres per second squared. */
    backHold: 6,
  },
  turn: {
    /** Turn rate of a held (gentle) turn, a sharp turn and a drift, radians per second. */
    gentleRate: 2,
    sharpRate: 3.8,
    driftRate: 4.4,
    /** Turning slows at speed: the rate is divided by (1 + speed × this). */
    speedWidens: 0.02,
    /** Seconds for a turn to build, to settle after letting go, and for a drift to settle. */
    buildTime: 0.32,
    settleTime: 0.2,
    driftSettle: 0.45,
    /** Seconds the skis themselves lag behind, so they swing round instead of snapping. */
    swingTime: 0.14,
    /** The furthest the skis point off the direction of travel: gentle turn, sharp turn and drift, degrees. */
    gentleSlip: 20,
    sharpSlip: 38,
    driftAngle: 62,
    /** How firmly they're held at that angle (per second). */
    angleHold: 6,
    /** The edges: sideways push they give before sliding at all, metres per second squared. */
    carveHold: 8,
    sharpHold: 7,
    driftHold: 1.5,
    /** How much harder they push for each m/s of sideways slide (per second), and the most they ever give. */
    carveGrip: 7,
    sharpGrip: 5.5,
    driftGrip: 1.1,
    mostGrip: 42,
    /** Share of the bent-away speed the skis give back (1 = loses nothing). */
    carveKeep: 0.97,
    sharpKeep: 0.8,
    driftKeep: 0.85,
    /** Extra slowing from sliding sideways in a sharp turn and in a drift, metres per second squared, fading out below a speed (m/s). */
    sharpScrub: 1,
    driftScrub: 7.5,
    scrubFade: 5,
    /** Slip angles where a skid starts to show and is full, degrees, and the sideways speed it needs (m/s). */
    skidFrom: 2,
    skidFull: 38,
    skidSpeed: 1.5,
    /** In powder: grip and turn rate are multiplied by these, and turns build and settle this many times slower. */
    powderGrip: 0.65,
    powderTurn: 0.85,
    powderSlow: 1.25,
    /** The most the skis tip onto their edges (degrees), and how long that takes (seconds). */
    mostEdge: 65,
    edgeTime: 0.12,
  },
  brake: {
    /** Slowing at a full pull-down, metres per second squared. */
    decel: 9,
    /** Seconds for the brake to bite, and to let go so you start off smoothly. */
    biteTime: 0.12,
    releaseTime: 0.3,
    /** Braking turns the skis sideways by up to this much on screen and in the tracks, degrees. */
    skiAngle: 60,
  },
  push: {
    /** Speed added by a full-strength pole push, m/s. */
    impulse: 1.4,
    /** Pushing fades to nothing at this speed (m/s). */
    fadeSpeed: 11,
    /** Stopped facing up the hill, each push steps the skis round toward downhill: how hard (radians per second), below a speed (m/s). */
    stepRound: 4,
    stepBelow: 6,
    /** The best time between taps, and how far off it still helps, seconds. */
    idealInterval: 0.37,
    rhythmWindow: 0.22,
    /** Strength of the first tap, and of tapping the same side twice (0 to 1). */
    firstTap: 0.4,
    sameSide: 0.2,
    /** Strength multiplier in full rhythm, and how many good taps that takes. */
    rhythmBonus: 1.6,
    rhythmStreak: 4,
  },
  bump: {
    /** Hitting something slower than this (m/s, straight into it) only nudges you round it. */
    softSpeed: 6,
    /** Faster than this, and fairly straight on, crashes you. Between the two you lose a lot more speed. */
    crashSpeed: 11,
    /** How straight on a crash has to be: share of the speed going into it (1 = dead centre). Glancing blows never crash. */
    crashStraight: 0.7,
    /** Speed lost rubbing past, for each m/s straight into it: a light touch, and a hard knock. */
    rub: 0.35,
    hardRub: 0.6,
    /** Share of the speed into it that bounces back, and that carries you round it. */
    bounce: 0.15,
    slideRound: 0.4,
    /** Leaning on something, you shuffle round it at least this fast, m/s. */
    shuffle: 1,
    /** How quickly a knock swings the skis round the thing, radians per second. */
    swing: 5,
    /** Things closer together than this (m) count as one: there's no squeezing between them. */
    gap: 0.5,
    /** Dead ends narrower than this (m) between things in one clump are closed off. */
    pocket: 3,
    /** Share of the speed kept in a tree crash. */
    crashKeep: 0.15,
  },

  // --- Jumps, tricks, landings and crashes (src/motion/air/) ---
  jump: {
    /** Upward speed a jump adds anywhere, and extra when timed right at a lip, m/s. */
    pop: 3.2,
    lipPop: 3.4,
    /** A jump this many seconds before a lip still gets some lip bonus. */
    lipWindow: 0.3,
    /** A sharp drop in the snow's pitch of at least this many degrees counts as a lip. */
    lipBreakDeg: 12,
    /** A jump still works this long after leaving a lip (late), and is remembered this long before it can happen (early), seconds. */
    lateWindow: 0.1,
    earlyWindow: 0.1,
    /** Spin carried into the air from a held turn: share of the turn rate. */
    spinBoost: 0.5,
    /** Both poles outward makes gravity this much weaker; inward this much stronger. */
    spreadFloat: 0.18,
    pullSink: 0.3,
  },
  rotate: {
    /** Points a thumb must drag for a full-strength trick, and the share that does nothing. */
    dragDist: 70,
    deadZone: 0.3,
    /** A thumb counts as up/down only if that part is this many times its sideways part. */
    diagonalRatio: 0.8,
    /** Full speeds, degrees per second: holding one pole, dragging it outward, both poles sideways, flips and rolls. */
    holdSpin: 300,
    dragSpin: 400,
    bothSpin: 560,
    flipRate: 390,
    rollRate: 380,
    /** How quickly a trick builds, and how quickly it slows once let go (per second). */
    buildRate: 6,
    releaseRate: 5,
    /** Dragging outward starts the spin this many times faster. */
    dragKick: 1.8,
    /** Cork: flip mixed in by one thumb up/down. Off-axis: spin mixed in while flipping (0 to 1). */
    corkTilt: 0.45,
    offAxisSpin: 0.6,
    /** Tucked flips turn this much faster, layouts this much slower. */
    tuckBoost: 0.3,
    layoutSlow: 0.2,
    /** Letting go levels the skis for landing within this many degrees, this quickly (per second). */
    assistDeg: 55,
    levelRate: 4,
    /** Holding both poles still lines you up with the landing (per second), stopping rotation (per second). */
    alignRate: 3.5,
    alignStop: 9,
    /** Shifty: how far the skis twist, degrees. */
    shiftyDeg: 55,
    /** Spin tap: reach beyond a tree's branches (m) and added spin (degrees per second). */
    tapReach: 0.8,
    tapRate: 720,
    /** Press: holding both up/down as you land keeps the combo this many seconds. */
    pressTime: 2.5,
    /** Pulling down in switch turns you forwards, over this long on screen. */
    switchBackTime: 0.25,
  },
  land: {
    /** Skis within this many degrees of lined up = Perfect, Good, Sketchy. Past the last is a crash. */
    perfectDeg: 14,
    goodDeg: 30,
    sketchyDeg: 52,
    /** Speed straight into the slope (m/s) that makes a landing sketchy, and that crashes. */
    hardImpact: 14,
    crashImpact: 20,
    /** Hops shorter than this (seconds) aren't graded and never crash. */
    minAirTime: 0.35,
    /** Speed added by a Perfect landing (m/s), and share lost on a Sketchy one. */
    perfectBoost: 0.8,
    sketchyLoss: 0.25,
    /** The skis ease round to the way you're going over about this long. */
    easeTime: 0.25,
    /** Seconds of wobble after a Sketchy landing. */
    wobbleTime: 0.7,
    /** Seconds the landing grade stays on screen. */
    popupTime: 1.3,
  },
  fall: {
    /** Seconds from a crash to being back on your skis, once you've stopped sliding. */
    getUpTime: 1.2,
    /** Longest a crash can last. */
    maxTime: 5,
    /** Slowing while tumbling on the snow, metres per second squared. */
    decel: 5,
    /** Bounce kept when hitting the snow (0 to 1). */
    bounce: 0.35,
    /** Crashes faster than this (m/s) knock the skis off. */
    skisOffSpeed: 9,
    /** How fast the body tumbles, turns per metre travelled. */
    tumble: 0.12,
    /** The crash Rewind goes back to this many seconds before it. */
    rewindBefore: 1.6,
  },
  bars: {
    /** You land on a rail or box if you come down within this many metres of its edge. */
    catchMargin: 0.4,
    /** Skis further than this off the bar, or tilted more than this, get knocked off (degrees). */
    landDeg: 35,
    tiltDeg: 42,
    friction: 0.04,
    minSpeed: 3,
    /** Balance: how fast it drifts, its wobble, and how hard holding a side corrects it. */
    instability: 1.1,
    wobble: 0.5,
    wobbleRate: 0.7,
    control: 2.2,
    offCentre: 0.5,
    /** Spin on the bar (degrees per second), and how much more unsteady it makes you. */
    spinRate: 400,
    spinUnsteady: 0.6,
    /** Falling off drops you this many metres to the side. */
    fallOffset: 0.9,
    leanDeg: 30,
  },

  // --- The two poles (src/input/) ---
  touch: {
    /** Seconds a press takes to reach a full gentle turn. It starts at once; quick taps barely steer. */
    turnBuild: 0.25,
    /** Points to drag outward for a sharp turn, and inward for a drift. */
    sharpDrag: 34,
    driftDrag: 34,
    /** Points over which a sharp turn or drift grows to full strength. */
    dragBlend: 30,
    /** Points to pull down before braking starts, and for full braking. */
    brakeDrag: 32,
    brakeFull: 105,
    /** Braking strength the moment it starts (0 to 1). */
    brakeStart: 0.35,
    /** A press shorter than this (seconds) that moves less than this (points) is a tap. */
    tapTime: 0.28,
    tapMove: 18,
    /** Two thumbs landing this close together (seconds) jump. */
    jumpPair: 0.08,
    /** A finger held through take-off or landing does nothing until it has moved this many points more, or lifts. */
    reArmDrag: 24,
  },

  // --- The camera (src/camera/) ---
  camBehind: {
    /** Look-down angle to the snow (90 = straight down), and the steepest it may get from flat. */
    pitchDeg: 60,
    maxPitchDeg: 85,
    /** Distance from the skier, metres. */
    distance: 24,
    /** How far down the screen the skier sits (0 top, 1 bottom): tall and wide screens. */
    skierTall: 0.64,
    skierWide: 0.6,
    /** On wide screens, travel runs this many degrees off straight up the screen, for extra view. */
    slantDeg: 8,
    fovTall: 50,
    fovWide: 40,
  },
  camFront: {
    /** The view from downhill, looking back up the mountain. Same meanings as above. */
    pitchDeg: 52,
    maxPitchDeg: 80,
    distance: 26,
    skierTall: 0.34,
    skierWide: 0.38,
    slantDeg: 14,
    fovTall: 50,
    fovWide: 40,
  },
  camMove: {
    /** How quickly the camera turns with your general direction (per second). */
    turnRate: 0.6,
    /** Single turns shorter than about this (seconds) are averaged away. */
    turnAverage: 1.2,
    /** How quickly it follows the skier across and up and down (per second). */
    followRate: 6,
    heightRate: 3,
    /** Metres either side of the skier used to measure the slope. */
    slopeSample: 12,
    /** Easing out: extra metres per m/s above a speed, the most, and how quickly. */
    pullFrom: 12,
    pullPerSpeed: 0.5,
    pullMax: 8,
    pullRate: 1,
    /** Easing out in big air: extra metres per metre of height, and the most. */
    airPull: 0.6,
    airPullMax: 10,
    /** Aim this many metres above the skier's feet. */
    aimHeight: 0.8,
    /** Near zoom (tap the skier): distance × this, and how quickly it changes (per second). */
    nearScale: 0.55,
    zoomRate: 6,
    /** Distance × per screen layout. */
    scaleOuterUpright: 1,
    scaleInnerUpright: 1,
    scaleInnerSideways: 1,
    /** How quickly the framing glides to a new screen shape (per second). */
    reframeRate: 5,
    /** A tap this close to the skier (points) zooms instead of pushing; the target sits this far above the feet (m). */
    tapRadius: 45,
    tapHeight: 0.8,
    /** The camera never gets closer to the snow than this, metres. */
    clearance: 2,
    /** Below this speed (m/s) it looks along the skis, not the travel. */
    minSpeed: 1,
    /** Moving further than this in one frame (metres) cuts instead of gliding. */
    snapDistance: 50,
  },

  // --- How the body moves (src/skier/skier.js) ---
  body: {
    /** Leaning into turns: the most (degrees), per sideways pull, and how quickly (per second). */
    maxLeanDeg: 48,
    leanFactor: 0.06,
    leanRate: 9,
    /** Knees: how far they fold (metres) for each m/s of landing impact, the most, and the spring back (per second) and its damping (0 to 1). */
    squashPerImpact: 0.045,
    squashMax: 0.42,
    springRate: 11,
    springDamping: 0.75,
    /** How much of the ground's bumps the knees soak up (0 to 1). */
    absorb: 0.7,
    /** Sketchy landing: how far it rocks (degrees) and wobbles per second. */
    wobbleDeg: 14,
    wobbleRate: 3,
    /** Riding switch, the head looks back this many degrees. A press tips the skis this many. */
    headTurnDeg: 140,
    pressTiltDeg: 12,
    /** The round shadow straight below in the air: size (m), darkness (0 to 1), and how it fades with height. */
    shadowSize: 0.7,
    shadowOpacity: 0.32,
    shadowFade: 0.06,
  },
};

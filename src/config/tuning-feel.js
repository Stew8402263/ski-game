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
    /** The slope is averaged over this ski length, so small bumps don't jitter. */
    skiLength: 1.7,
    /** Snow friction on groomed runs and in powder. */
    friction: 0.045,
    powderFriction: 0.075,
    /** Air drag. Higher = lower top speed. */
    drag: 0.0048,
    /** Below this speed (m/s) the skis don't carve or skid. */
    minSpeed: 0.3,
    /** How hard it is to leave the ground over a crest (1 = real physics). */
    stickiness: 1.5,
  },
  turn: {
    /** Turn rate of a held (gentle) turn, a sharp turn and a drift, radians per second. */
    gentleRate: 1.75,
    sharpRate: 2.9,
    driftRate: 3.6,
    /** Turning slows at speed: the rate is divided by (1 + speed × this). */
    speedWidens: 0.02,
    /** Seconds for a turn to build, and to settle after letting go. */
    buildTime: 0.22,
    settleTime: 0.16,
    /** A drift swings the skis this far past the direction of travel, degrees. */
    driftAngle: 62,
    /** How hard sideways grip bends your path toward the skis (per second): carving, skidding and drifting. */
    carveGrip: 7,
    sharpGrip: 4.5,
    driftGrip: 1.6,
    /** Share of the bent-away speed a clean carve gives back (1 = loses nothing). */
    carveKeep: 0.97,
    sharpKeep: 0.72,
    driftKeep: 0,
    /** Extra slowing from sliding sideways in a sharp turn and in a drift, metres per second squared. */
    sharpScrub: 1.2,
    driftScrub: 7,
    /** Slip angles where a skid starts to show and is full, degrees. */
    skidFrom: 10,
    skidFull: 32,
    /** In powder: grip and turn rate are multiplied by these. */
    powderGrip: 0.65,
    powderTurn: 0.85,
  },
  brake: {
    /** Slowing at a full pull-down, metres per second squared. */
    decel: 9,
    /** Seconds for the brake to bite and to let go. */
    biteTime: 0.12,
    /** Below this speed a held brake stops you dead and holds you there, even on a slope. */
    holdSpeed: 0.6,
    /** Braking turns the skis sideways by up to this much on screen and in the tracks, degrees. */
    skiAngle: 60,
  },
  push: {
    /** Speed added by a full-strength pole push, m/s. */
    impulse: 1.4,
    /** Pushing fades to nothing at this speed (m/s). */
    fadeSpeed: 9,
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
    /** Faster than this crashes you. Between the two you lose a lot of speed. */
    crashSpeed: 11,
    /** Share of the speed along the obstacle that survives a light touch. */
    keep: 0.75,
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
    /** Look-down angle on level ground (90 = straight down), the share of the hill's steepness added to it, and its limits. */
    pitchDeg: 48,
    slopeShare: 0.4,
    minPitchDeg: 38,
    maxPitchDeg: 78,
    /** Distance from the skier, metres. */
    distance: 32,
    /** How far down the screen the skier sits (0 top, 1 bottom): tall and wide screens, and at most in a big jump. */
    skierTall: 0.64,
    skierWide: 0.64,
    skierAir: 0.76,
    /** On wide screens: how far across the skier sits (0 left, 1 right), and how many degrees off straight up the screen travel runs. Together they show more of what's ahead. */
    skierAcross: 0.44,
    slantDeg: 12,
    fovTall: 50,
    fovWide: 44,
  },
  camFront: {
    /** The view from downhill, looking back up the mountain. Same meanings as above. */
    pitchDeg: 43,
    slopeShare: 0,
    minPitchDeg: 32,
    maxPitchDeg: 78,
    distance: 41,
    skierTall: 0.27,
    skierWide: 0.3,
    skierAir: 0.17,
    skierAcross: 0.44,
    slantDeg: 14,
    fovTall: 50,
    fovWide: 44,
  },
  camMove: {
    /** Single turns shorter than about this (seconds) are averaged away. */
    turnAverage: 0.8,
    /** How quickly the camera then turns with that general direction (per second), and how much sooner after a real change of direction (0 = no sooner). */
    turnRate: 0.9,
    turnCatchUp: 0.8,
    /** How quickly it follows the skier across and up and down (per second). It doesn't trail behind: lower only means smoother. */
    followRate: 7,
    heightRate: 3.5,
    /** Metres either side of the skier used to measure the slope, and how quickly the look-down angle follows it (per second). */
    slopeSample: 14,
    slopeRate: 1.5,
    /** Easing out with speed: extra metres per m/s above a speed, the most, and how quickly. */
    pullFrom: 10,
    pullPerSpeed: 0.6,
    pullMax: 8,
    pullRate: 1.4,
    /** Easing out with height in the air: extra metres per metre up, and the most. */
    airPull: 0.6,
    airHeightMax: 6,
    /** Fitting the landing on screen: at most this many metres further out, how near the screen's edge the landing may be (share of the screen), and how quickly it eases out and back (per second). */
    airPullMax: 26,
    airMargin: 0.1,
    airRate: 5,
    airBackRate: 1.8,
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
    reframeRate: 6,
    /** A tap this close to the skier (points) zooms instead of pushing; the target sits this far above the feet (m). */
    tapRadius: 45,
    tapHeight: 0.8,
    /** The camera stays this far above the snow (metres), and rises this quickly over a hill in the way (per second). */
    clearance: 3,
    raiseRate: 3,
    /** Below this speed (m/s) there's no real direction, so it holds the last one. */
    minSpeed: 1,
    /** Moving further than this in one frame (metres) cuts instead of gliding. */
    snapDistance: 50,
  },

  // --- How the body moves (src/skier/) ---
  body: {
    /** Leaning against the sideways pull: the most (degrees), radians per m/s² for a small pull, and how quickly (per second; lower = heavier). */
    maxLeanDeg: 48,
    leanFactor: 0.056,
    leanRate: 11,
    /** The back stays this much more upright than the legs in a carve (share of the lean), and how far back you brace when slowing hard (radians per m/s²). */
    angulate: 0.3,
    braceFactor: 0.022,
    /** Sliding sideways, the chest still turns this much toward the way you're going (share of the skis' angle). */
    faceTravel: 0.55,
    /** Knees: how far they fold (metres) for each m/s of landing impact, the deepest bend, and the spring back (per second) and its damping (0 to 1). */
    squashPerImpact: 0.045,
    squashMax: 0.36,
    springRate: 11,
    springDamping: 0.75,
    /** How much of the snow's bumps the knees soak up (0 to 1), and which bumps count (higher = only sharp ones). */
    absorb: 0.8,
    absorbRate: 7,
    /** How quickly the arms and back change pose (per second), and a landing or getting up eases straight. */
    poseRate: 9,
    settleRate: 10,
    /** The small tuck when running straight: how deep (0 to 1), and from which speed (m/s). */
    tuck: 0.8,
    tuckFrom: 11,
    /** How far the arms swing on a pole push (radians). */
    pushSwing: 1.5,
    /** Flips and tumbles turn about a point this far above the skis (metres), and a fallen skier lies with it this high. */
    middleHeight: 0.75,
    lyingHeight: 0.3,
    /** Sketchy landing: how far it rocks (degrees) and wobbles per second. */
    wobbleDeg: 14,
    wobbleRate: 3,
    /** Riding switch, the head looks back this many degrees. A press tips the skis this many. */
    headTurnDeg: 140,
    pressTiltDeg: 12,
    /** The round shadow straight below in the air: size (m), darkness (0 to 1), and how quickly it pales with height. */
    shadowSize: 0.75,
    shadowOpacity: 0.55,
    shadowFade: 0.12,
  },
};

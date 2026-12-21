// Camera views, framing, screen layouts, performance, the look and the debug
// overlay. Spread into the main tuning object in tuning.js.

export const viewTuning = {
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
    /** How much the pixel ratio drops each time the frame rate is too low. */
    pixelRatioStep: 0.25,
    /**
     * Most frames drawn per second. 120 matches the iPhone's ProMotion screen
     * (if Safari allows it); 60 saves battery. Physics is 120 steps a second either way.
     */
    maxFps: 120,
    /**
     * If the frame rate stays under this share of the cap (above 60 fps), the
     * game caps itself at the fallback below: a steady 60 beats a shaky 90.
     */
    highFpsShare: 0.85,
    /** The frame cap used once 120 fps has proved too much. */
    fallbackFps: 60,
    /** The frame rate is checked over windows this many seconds long. */
    checkSeconds: 2,
    /** Slow checks in a row before anything steps down (one slow check can just be loading). */
    slowChecks: 2,
    /** Seconds after starting before checks begin, so loading hiccups don't count. */
    warmupSeconds: 4,
    /** 1 = when the game is slow, turn off the edge blur before lowering the resolution. 0 = never. */
    dropBlur: 1,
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

// Feel numbers for the camera (src/camera/) and how the body moves (src/skier/).
// Part of tuning-feel.js; sliders in tuning-feel-ranges.js.
export const camTuning = {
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
    airRate: 6.5,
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
    raiseRate: 4.5,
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
    tuck: 0.6,
    tuckFrom: 11,
    /** How far the arms swing on a pole push (radians). */
    pushSwing: 1.5,
    /** Flips turn about a point this far above the skis (metres). */
    middleHeight: 0.75,
    /** Sketchy landing: how far it rocks (degrees) and wobbles per second. */
    wobbleDeg: 14,
    wobbleRate: 3,
    /** Riding switch, the head looks back this many degrees. A press tips the skis this many. */
    headTurnDeg: 140,
    pressTiltDeg: 12,
    /** The round shadow straight below in the air: size (m), darkness (0 to 1), and how quickly it pales with height. */
    shadowSize: 0.75,
    shadowOpacity: 0.6,
    shadowFade: 0.07,
  },
};

// Every feel number lives here. The lil-gui tuning panel (Milestone 2) will
// read and edit this object.

export const tuning = {
  physics: {
    /** Simulation steps per second (fixed, separate from drawing). */
    stepsPerSecond: 120,
    /** Most physics steps run in one frame, so a long pause can't freeze the game. */
    maxStepsPerFrame: 12,
    /** Gravity in metres per second squared. */
    gravity: 9.81,
  },
  slope: {
    /** Slope angle in degrees. Steeper = faster. */
    angleDeg: 18,
    /** Slope length in metres. */
    length: 1200,
    /** Slope width in metres. */
    width: 60,
    /** Distance between marker poles in metres. */
    markerSpacing: 25,
  },
  skier: {
    /** Snow friction coefficient (ski on snow). */
    friction: 0.04,
    /** Air drag factor. Higher = lower top speed. */
    drag: 0.004,
    /** Speed after returning to the top, metres per second. */
    restartSpeed: 0,
    /** Capsule radius and middle length in metres. */
    radius: 0.35,
    bodyLength: 1.0,
  },
  camera: {
    /** Distance behind the skier, along the slope, in metres. */
    behind: 9,
    /** Height above the skier in metres. */
    above: 4.5,
    /** How far ahead of the skier the camera looks, in metres. */
    lookAhead: 6,
    /** How quickly the camera catches up (higher = snappier). */
    followRate: 6,
    /** Field of view in degrees on tall screens and on wide screens. */
    fovTall: 70,
    fovWide: 55,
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
    fogNear: 60,
    fogFar: 420,
  },
  debug: {
    /** How many times per second the debug overlay text updates. */
    overlayUpdatesPerSecond: 4,
  },
};

// Screen layouts, performance and the debug overlay (the camera is in tuning-feel.js).
// Spread into the main tuning object in tuning.js.

export const viewTuning = {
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
    pixelRatioStep: 0.1,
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
  world: {
    snowColor: 0xf4f8fc,
    bankColor: 0xdfe8f2,
    kickerColor: 0xc9d9f0,
  },
  debug: {
    /** How many times per second the debug overlay text updates. */
    overlayUpdatesPerSecond: 4,
  },
};

// Keeps the game smooth on the phone. No Three.js here, so it can be unit tested.
// Frame cap: draws at most render.maxFps frames a second (120 on a ProMotion
// screen when Safari allows it). Quality ladder: if the frame rate can't keep
// up, it steps down one notch at a time, never back up during a session:
//   1. over 60 fps can't stay smooth -> cap at render.fallbackFps (60)
//   2. still under render.lowFps  -> turn off the edge blur (an expensive screen effect)
//   3. still under render.lowFps  -> lower the pixel ratio a notch, down to render.minPixelRatio

/**
 * How much earlier than the exact frame interval a frame may be drawn. Screen
 * refreshes don't arrive perfectly on time, so a 60 fps cap on a 120 Hz screen
 * would otherwise skip frames it should draw.
 */
const FRAME_SLACK = 0.8;

/**
 * True when enough time has passed to draw another frame under the cap.
 * @param {number} sinceLastDraw seconds since the last drawn frame
 * @param {number} maxFps the cap (0 or less: no cap, draw every screen refresh)
 */
export function frameDue(sinceLastDraw, maxFps) {
  if (!(maxFps > 0)) return true;
  return sinceLastDraw >= FRAME_SLACK / maxFps;
}

/**
 * @typedef {object} RenderTuning
 * @property {number} maxFps
 * @property {number} fallbackFps
 * @property {number} highFpsShare
 * @property {number} lowFps
 * @property {number} minPixelRatio
 * @property {number} pixelRatioStep
 * @property {number} checkSeconds
 * @property {number} slowChecks
 * @property {number} warmupSeconds
 * @property {number} dropBlur 1 = turn the edge blur off before lowering the pixel ratio
 */

/** @typedef {'fps' | 'blur' | 'ratio' | null} QualityChange */

/**
 * Watches the frame rate in windows of render.checkSeconds and steps quality
 * down when it is too low. Reads the tuning object live, so slider changes count.
 * @param {RenderTuning} r tuning.render
 */
export function createQualityGovernor(r) {
  let cap = Infinity, time = 0, frames = 0, warm = 0;
  let fpsDropped = false, blurOff = false;
  let lastFps = 0, strikes = 0;
  return {
    /**
     * Call once per drawn frame.
     * @param {number} frameTime seconds since the last drawn frame
     * @param {number} pixelRatio the ratio in use now
     * @param {boolean} [blurOn] whether the edge blur is showing now
     * @returns {QualityChange} what just stepped down, or null
     */
    sample(frameTime, pixelRatio, blurOn = false) {
      if (frameTime > 0.5) { time = 0; frames = 0; return null; } // paused or hidden
      if (warm < r.warmupSeconds) { warm += frameTime; return null; } // loading hiccups
      time += frameTime; frames++;
      if (time < r.checkSeconds) return null;
      const fps = frames / time;
      lastFps = fps;
      time = 0; frames = 0;
      const fpsCap = this.fpsCap;
      const tooSlowForCap = fpsCap > r.fallbackFps && fps < fpsCap * r.highFpsShare;
      // One slow window can be a loading hiccup (a lift arrival, a teleport): wait for a few in a row.
      strikes = tooSlowForCap || fps < r.lowFps ? strikes + 1 : 0;
      if (strikes < r.slowChecks) return null;
      strikes = 0;
      if (tooSlowForCap) { fpsDropped = true; return 'fps'; }
      if (r.dropBlur && blurOn && !blurOff) { blurOff = true; return 'blur'; }
      if (pixelRatio <= r.minPixelRatio + 1e-3) return null;
      cap = Math.max(r.minPixelRatio, pixelRatio - r.pixelRatioStep);
      return 'ratio';
    },
    /** Pixel-ratio cap to use, or Infinity for none. */
    get cap() { return cap; },
    /** Frame cap to use now (0: none). */
    get fpsCap() {
      const want = r.maxFps > 0 ? r.maxFps : Infinity;
      const v = fpsDropped ? Math.min(want, r.fallbackFps) : want;
      return v === Infinity ? 0 : v;
    },
    /** False once the edge blur has been turned off to save time. */
    get blurAllowed() { return !blurOff; },
    /** One line for the debug overlay. */
    describe() {
      const c = this.fpsCap;
      return `cap ${c || 'none'}${fpsDropped ? '↓' : ''}  blur ${blurOff ? 'off↓' : 'ok'}  ratio ${cap === Infinity ? 'ok' : '≤' + cap}  (${lastFps.toFixed(0)} fps)`;
    },
  };
}

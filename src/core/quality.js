// Keeps the frame rate up on the phone by drawing fewer pixels when needed.
// No Three.js here, so it can be unit tested.

/**
 * Keeps the frame rate up: if the average frame rate stays under
 * `lowFps` for two seconds, the pixel ratio steps down a notch (never
 * below `minPixelRatio`). Returns the cap to use, or Infinity for none.
 * @param {{ lowFps: number, minPixelRatio: number }} r tuning.render
 */
export function createQualityGovernor(r) {
  let cap = Infinity, time = 0, frames = 0;
  return {
    /**
     * @param {number} frameTime seconds since the last frame
     * @param {number} pixelRatio the ratio in use now
     * @returns {boolean} true when the cap just changed
     */
    sample(frameTime, pixelRatio) {
      if (frameTime > 0.5) { time = 0; frames = 0; return false; } // paused or hidden
      time += frameTime; frames++;
      if (time < 2) return false;
      const fps = frames / time;
      time = 0; frames = 0;
      if (fps >= r.lowFps || pixelRatio <= r.minPixelRatio + 1e-3) return false;
      cap = Math.max(r.minPixelRatio, pixelRatio - 0.25);
      return true;
    },
    get cap() { return cap; },
  };
}

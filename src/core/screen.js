// Screen manager: reads the live screen size, safe areas and pixel ratio,
// and tells the rest of the game when they change (fold, unfold, rotate).
// Changes are applied on the next frame and never reload the game.

/**
 * @typedef {object} ScreenInfo
 * @property {number} width CSS pixels
 * @property {number} height CSS pixels
 * @property {number} devicePixelRatio what the browser reports
 * @property {number} pixelRatio what we render at (capped)
 * @property {string} layout placeholder name; real detection is Milestone 1
 * @property {{ top: number, right: number, bottom: number, left: number }} safe
 */

/**
 * Picks a layout name from the viewport. Placeholder until Milestone 1.
 * @param {number} width
 * @param {number} height
 */
export function pickLayout(width, height) {
  return height >= width ? 'tall' : 'wide';
}

/**
 * @param {{ maxPixelRatio: number }} opts
 */
export function createScreen(opts) {
  const probe = /** @type {HTMLElement} */ (document.getElementById('safe-probe'));
  let dirty = true;
  /** @type {Array<(info: ScreenInfo) => void>} */
  const listeners = [];
  /** @type {ScreenInfo} */
  let info = measure();

  function markDirty() { dirty = true; }

  /** @returns {ScreenInfo} */
  function measure() {
    const vv = window.visualViewport;
    const width = Math.round(vv ? vv.width : window.innerWidth) || 1;
    const height = Math.round(vv ? vv.height : window.innerHeight) || 1;
    const dpr = window.devicePixelRatio || 1;
    const cs = getComputedStyle(probe);
    const px = (/** @type {string} */ v) => parseFloat(v) || 0;
    return {
      width,
      height,
      devicePixelRatio: dpr,
      pixelRatio: Math.min(dpr, opts.maxPixelRatio),
      layout: pickLayout(width, height),
      safe: {
        top: px(cs.paddingTop), right: px(cs.paddingRight),
        bottom: px(cs.paddingBottom), left: px(cs.paddingLeft),
      },
    };
  }

  window.addEventListener('resize', markDirty);
  window.addEventListener('orientationchange', markDirty);
  window.visualViewport?.addEventListener('resize', markDirty);
  if ('ResizeObserver' in window) new ResizeObserver(markDirty).observe(document.documentElement);

  return {
    /** Current screen info. */
    get info() { return info; },
    /** @param {(info: ScreenInfo) => void} fn called whenever the screen changes */
    onChange(fn) { listeners.push(fn); },
    /** Call once per frame. Re-measures if anything changed. */
    update() {
      if (!dirty) return;
      dirty = false;
      const next = measure();
      const changed = next.width !== info.width || next.height !== info.height ||
        next.pixelRatio !== info.pixelRatio || next.layout !== info.layout ||
        next.safe.top !== info.safe.top || next.safe.right !== info.safe.right ||
        next.safe.bottom !== info.safe.bottom || next.safe.left !== info.safe.left;
      info = next;
      if (changed) for (const fn of listeners) fn(info);
    },
    /** Forces every listener to run once with the current info. */
    emit() { for (const fn of listeners) fn(info); },
  };
}

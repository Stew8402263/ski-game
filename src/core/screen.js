// Screen manager: reads the live screen size, safe areas and pixel ratio,
// picks the layout, and tells the rest of the game when they change (fold,
// unfold, rotate). Changes are applied on the next frame and never reload.
import { pickLayout, foldLine } from './layout.js';

/**
 * @typedef {object} ScreenInfo
 * @property {number} width viewport, CSS pixels
 * @property {number} height viewport, CSS pixels
 * @property {number} screenWidth whole device screen as the browser reports it
 * @property {number} screenHeight
 * @property {number} devicePixelRatio what the browser reports
 * @property {number} pixelRatio what we render at (capped)
 * @property {import('./layout.js').LayoutName} layout
 * @property {import('./layout.js').FoldLine} fold
 * @property {number} turn how far the phone is rotated, in degrees (0, 90, 180, 270)
 * @property {boolean} standalone opened from the Home Screen icon
 * @property {{ top: number, right: number, bottom: number, left: number }} safe
 */

/** Extra re-measures after the phone turns, in milliseconds (not a feel number). */
const SETTLE_CHECKS_MS = [150, 400, 900];

/** True when running as a Home Screen app rather than in a Safari tab. */
function isStandalone() {
  const nav = /** @type {any} */ (navigator);
  return nav.standalone === true || window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches;
}

/**
 * @param {{ maxPixelRatio: number, layout: { innerMinShortSide: number, foldSideways: number, foldUpright: number } }} opts
 */
export function createScreen(opts) {
  const probe = /** @type {HTMLElement} */ (document.getElementById('safe-probe'));
  const root = document.documentElement;
  let dirty = true;
  /** Lower pixel-ratio limit for a layout, from the quality level (core/quality.js). @type {(layout: import('./layout.js').LayoutName, full: number) => number} */
  let capFor = (_layout, full) => full;
  /** @type {Array<(info: ScreenInfo, prev: ScreenInfo | null) => void>} */
  const listeners = [];
  /** @type {ScreenInfo} */
  let info = measure();
  applyToPage(info);

  function markDirty() { dirty = true; }

  /** @returns {ScreenInfo} */
  function measure() {
    const vv = window.visualViewport;
    const width = Math.round(vv ? vv.width : window.innerWidth) || 1;
    const height = Math.round(vv ? vv.height : window.innerHeight) || 1;
    const dpr = window.devicePixelRatio || 1;
    const cs = getComputedStyle(probe);
    const px = (/** @type {string} */ v) => parseFloat(v) || 0;
    const screen = window.screen;
    const layout = pickLayout(width, height, opts.layout), full = Math.min(dpr, opts.maxPixelRatio);
    const safe = {
      top: px(cs.paddingTop), right: px(cs.paddingRight),
      bottom: px(cs.paddingBottom), left: px(cs.paddingLeft),
    };
    return {
      width,
      height,
      screenWidth: screen.width,
      screenHeight: screen.height,
      devicePixelRatio: dpr,
      pixelRatio: Math.min(full, capFor(layout, full)),
      layout,
      fold: foldLine(layout, width, height, opts.layout, safe.top),
      turn: screen.orientation ? screen.orientation.angle : 0,
      standalone: isStandalone(),
      safe,
    };
  }

  /** Lets CSS react to the layout too, e.g. html[data-layout="inner-sideways"]. @param {ScreenInfo} i */
  function applyToPage(i) {
    root.dataset.layout = i.layout;
  }

  window.addEventListener('resize', markDirty);
  // iPhone sometimes reports the old size right after a turn or fold and
  // never sends another resize, so look again a few times as it settles.
  const settle = () => { markDirty(); for (const ms of SETTLE_CHECKS_MS) setTimeout(markDirty, ms); };
  window.addEventListener('orientationchange', settle);
  screen.orientation?.addEventListener('change', settle);
  window.visualViewport?.addEventListener('resize', markDirty);
  if ('ResizeObserver' in window) new ResizeObserver(markDirty).observe(root);

  return {
    /** Current screen info. */
    get info() { return info; },
    /** @param {(info: ScreenInfo, prev: ScreenInfo | null) => void} fn called whenever the screen changes */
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
      const prev = info;
      info = next;
      if (changed) {
        applyToPage(info);
        for (const fn of listeners) fn(info, prev);
      }
    },
    /** Caps the pixel ratio below the usual limit (to keep the frame rate up), layout by layout. @param {typeof capFor} fn */
    capWith(fn) { capFor = fn; dirty = true; },
    /** Looks at the screen again on the next frame, e.g. when the cap has changed. */
    recheck() { dirty = true; },
    /** Forces every listener to run once with the current info. */
    emit() { for (const fn of listeners) fn(info, null); },
  };
}

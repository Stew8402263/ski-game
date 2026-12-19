// Debug overlay: screen size, pixel ratio, layout, safe areas, fps and version.
// A three-finger tap shows or hides it (the D key does too, on a computer).

/**
 * @param {{ version: string, updatesPerSecond: number }} opts
 */
export function createDebugOverlay(opts) {
  const el = /** @type {HTMLElement} */ (document.getElementById('debug-overlay'));
  const tag = /** @type {HTMLElement} */ (document.getElementById('version-tag'));
  tag.textContent = 'v' + opts.version;

  let visible = false;
  /** @type {Set<number>} */
  const down = new Set();
  let toggledThisGesture = false;

  let frames = 0;
  let fpsTime = 0;
  let fps = 0;
  let sinceText = Infinity;

  function toggle() {
    visible = !visible;
    el.style.display = visible ? 'block' : 'none';
    sinceText = Infinity;
  }

  window.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return;
    down.add(e.pointerId);
    if (down.size >= 3 && !toggledThisGesture) {
      toggledThisGesture = true;
      toggle();
    }
  });
  const up = (/** @type {PointerEvent} */ e) => {
    down.delete(e.pointerId);
    if (down.size === 0) toggledThisGesture = false;
  };
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'd' || e.key === 'D') toggle();
  });

  return {
    /** Forget held touches, e.g. after the screen changes shape. */
    cancelTouches() {
      down.clear();
      toggledThisGesture = false;
    },
    /**
     * Call once per drawn frame.
     * @param {number} frameTime seconds
     * @param {import('../core/screen.js').ScreenInfo} info
     */
    update(frameTime, info) {
      frames++;
      fpsTime += frameTime;
      if (fpsTime >= 0.5) {
        fps = frames / fpsTime;
        frames = 0;
        fpsTime = 0;
      }
      if (!visible) return;
      sinceText += frameTime;
      if (sinceText < 1 / opts.updatesPerSecond) return;
      sinceText = 0;
      const s = info.safe;
      el.textContent =
        `version  ${opts.version}\n` +
        `screen   ${info.width} × ${info.height} pt\n` +
        `pixels   ${Math.round(info.width * info.devicePixelRatio)} × ${Math.round(info.height * info.devicePixelRatio)}\n` +
        `ratio    ${info.devicePixelRatio} (render ${info.pixelRatio})\n` +
        `layout   ${info.layout}\n` +
        `safe     T${s.top} R${s.right} B${s.bottom} L${s.left}\n` +
        `fps      ${fps.toFixed(0)}`;
    },
  };
}

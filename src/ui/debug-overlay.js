// Debug overlay: screen size, pixel ratio, layout, safe areas, fps, version,
// plus any extra lines the game adds (speed, what each pole is doing).
// A three-finger tap shows or hides it (the D key does too, on a computer).

/**
 * @param {{ version: string, updatesPerSecond: number, innerMinShortSide: number, extra?: () => string }} opts
 */
export function createDebugOverlay(opts) {
  const el = /** @type {HTMLElement} */ (document.getElementById('debug-overlay'));
  const foldEl = /** @type {HTMLElement} */ (document.getElementById('fold-line'));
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
  /** @type {import('../core/screen.js').ScreenInfo | null} */
  let lastInfo = null;

  function toggle() {
    visible = !visible;
    el.style.display = visible ? 'block' : 'none';
    if (!visible) foldEl.style.display = 'none';
    else if (lastInfo) draw(lastInfo); // shows at once, even while paused
    sinceText = Infinity;
  }

  /** Draws a faint line where the inner screen folds. @param {import('../core/screen.js').ScreenInfo} info */
  function drawFold(info) {
    const f = info.fold;
    if (!f) { foldEl.style.display = 'none'; return; }
    foldEl.style.display = 'block';
    if (f.axis === 'x') {
      Object.assign(foldEl.style, { left: f.position - 1 + 'px', top: '0px', width: '2px', height: '100%' });
    } else {
      Object.assign(foldEl.style, { left: '0px', top: f.position - 1 + 'px', width: '100%', height: '2px' });
    }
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
      draw(info);
    },
    /**
     * Redraws now, e.g. after the screen changes while the game is paused.
     * @param {import('../core/screen.js').ScreenInfo} info
     */
    refresh(info) {
      lastInfo = info;
      if (visible) draw(info);
    },
  };

  /** @param {import('../core/screen.js').ScreenInfo} info */
  function draw(info) {
    lastInfo = info;
    const s = info.safe;
    const shortSide = Math.min(info.width, info.height);
    drawFold(info);
    el.textContent =
      `version  ${opts.version}\n` +
      `screen   ${info.width} × ${info.height} pt\n` +
      `device   ${info.screenWidth} × ${info.screenHeight} pt\n` +
      `pixels   ${Math.round(info.width * info.devicePixelRatio)} × ${Math.round(info.height * info.devicePixelRatio)}\n` +
      `ratio    ${info.devicePixelRatio} (render ${info.pixelRatio})\n` +
      `layout   ${info.layout}\n` +
      `short    ${shortSide} (inner ≥ ${opts.innerMinShortSide})\n` +
      `fold     ${info.fold ? info.fold.axis + ' ' + Math.round(info.fold.position) : 'none'}\n` +
      `turn     ${info.turn}°\n` +
      `app      ${info.standalone ? 'Home Screen' : 'Safari tab'}\n` +
      `safe     T${s.top} R${s.right} B${s.bottom} L${s.left}\n` +
      `window   inner ${window.innerWidth}×${window.innerHeight}  outer ${window.outerWidth}×${window.outerHeight}\n` +
      `fps      ${fps.toFixed(0)}` +
      (opts.extra ? '\n' + opts.extra() : '');
  }
}

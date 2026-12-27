// The Rewind button, top left like GMA's: jumps back a few seconds. Tap it as
// often as you like. Its own touches never reach the ski poles.

/**
 * @param {() => void} onPress
 */
export function createRewindButton(onPress) {
  const btn = /** @type {HTMLElement} */ (document.getElementById('rewind-btn'));
  // React on touch-down so rapid taps all count, with no click delay.
  btn.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    e.preventDefault();
    onPress();
  });
  return { el: btn };
}

/** Seconds into a crash before its Rewind button shows, and how long it stays after getting up. */
const SHOW_AFTER = 0.45, STAY = 2.5;

/**
 * The big one-tap Rewind that shows after a crash: back to just before it.
 * @param {() => void} onPress
 */
export function createCrashRewind(onPress) {
  const el = /** @type {HTMLElement} */ (document.getElementById('crash-rewind'));
  let shown = false, down = 0, left = 0;
  /** @param {boolean} on */
  function show(on) {
    if (on !== shown) { shown = on; el.classList.toggle('show', on); }
  }
  function hide() { down = 0; left = 0; show(false); }
  el.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    e.preventDefault();
    hide();
    onPress();
  });
  return {
    /** Each drawn frame. @param {boolean} crashed @param {number} dt seconds */
    update(crashed, dt) {
      if (crashed) { down += dt; left = STAY; } else { down = 0; left -= dt; }
      show(crashed ? down >= SHOW_AFTER : left > 0);
    },
    hide,
  };
}

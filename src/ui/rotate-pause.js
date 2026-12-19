// "Turn your phone upright" screen, shown when the outer screen is turned
// sideways. The game is paused underneath; nothing is reset.

/**
 * @param {{ version: string }} opts
 */
export function createRotatePause(opts) {
  const el = /** @type {HTMLElement} */ (document.getElementById('rotate-pause'));
  const ver = /** @type {HTMLElement} */ (el.querySelector('.rp-version'));
  ver.textContent = 'v' + opts.version;
  let shown = false;

  return {
    get shown() { return shown; },
    /** @param {boolean} show */
    set(show) {
      if (show === shown) return;
      shown = show;
      el.style.display = show ? 'flex' : 'none';
    },
  };
}

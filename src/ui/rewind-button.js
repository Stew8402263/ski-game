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

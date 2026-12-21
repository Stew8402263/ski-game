// Landing popup: the score or grade (Perfect, Good, Sketchy, Crash) in big yellow
// italic serif letters with a small white label underneath, like GMA's score
// popups, fading out after a moment. CSS in index.html keeps it off the fold.

/** @typedef {import('../tricks/landing.js').Grade} Grade */

export function createLandingPopup() {
  const el = /** @type {HTMLElement} */ (document.getElementById('landing-popup'));
  const title = /** @type {HTMLElement} */ (el.querySelector('.lp-grade'));
  const label = /** @type {HTMLElement} */ (el.querySelector('.lp-label'));
  const sub = /** @type {HTMLElement} */ (el.querySelector('.lp-sub'));
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let timer;

  return {
    /**
     * @param {string} big the big yellow text: a grade, or a score like "120p"
     * @param {string} text white label, e.g. "1.4 s air" or "Switch 540 + Backflip"
     * @param {number} seconds how long it stays
     * @param {string} [small] a smaller third line, e.g. "Perfect ×1.5"
     * @param {Grade} [grade] colours a crash
     */
    show(big, text, seconds, small = '', grade) {
      title.textContent = big;
      label.textContent = text;
      sub.textContent = small;
      el.dataset.grade = (grade || big).toLowerCase();
      // Restart the pop-in animation.
      el.classList.remove('show');
      void el.offsetWidth;
      el.style.setProperty('--lp-time', seconds + 's');
      el.classList.add('show');
      clearTimeout(timer);
      timer = setTimeout(() => el.classList.remove('show'), seconds * 1000);
    },
    hide() {
      clearTimeout(timer);
      el.classList.remove('show');
    },
  };
}

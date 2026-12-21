// Landing popup: the score or grade (Perfect, Good, Sketchy, Crash) in big yellow
// italic serif letters with a small white label underneath, like GMA's score
// popups, fading out after a moment. With lively popups on (tuning: Trick
// popups) the score bursts in and counts up, the lines rise in one after
// another, a crash shakes and a Perfect glows. CSS in index.html keeps it off
// the fold. Also gives the live trick line a bump for each new trick.

/** @typedef {import('../tricks/landing.js').Grade} Grade */

/**
 * The number shown while a score counts up: eases out so it slows near the end.
 * @param {number} target @param {number} elapsed seconds @param {number} duration seconds
 */
export function countUpValue(target, elapsed, duration) {
  if (duration <= 0 || elapsed >= duration) return target;
  const k = Math.max(0, elapsed / duration);
  return Math.round(target * (1 - Math.pow(1 - k, 3)));
}

/** @param {{ popups: typeof import('../config/tuning.js').tuning.popups }} tuning */
export function createLandingPopup(tuning) {
  const el = /** @type {HTMLElement} */ (document.getElementById('landing-popup'));
  const title = /** @type {HTMLElement} */ (el.querySelector('.lp-grade'));
  const label = /** @type {HTMLElement} */ (el.querySelector('.lp-label'));
  const sub = /** @type {HTMLElement} */ (el.querySelector('.lp-sub'));
  const live = /** @type {HTMLElement} */ (document.getElementById('trick-live'));
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let timer;
  let countId = 0;

  /** Counts "120p" up from 0 over the tuned time. @param {number} points */
  function countUp(points) {
    const duration = tuning.popups.countUpTime;
    const start = performance.now();
    const id = ++countId;
    const tick = () => {
      if (id !== countId) return;
      const elapsed = (performance.now() - start) / 1000;
      title.textContent = `${countUpValue(points, elapsed, duration)}p`;
      if (elapsed < duration) requestAnimationFrame(tick);
    };
    tick();
  }

  return {
    /**
     * @param {string} big the big yellow text: a grade, or a score like "120p"
     * @param {string} text white label, e.g. "1.4 s air" or "Switch 540 + Backflip"
     * @param {number} seconds how long it stays
     * @param {string} [small] a smaller third line, e.g. "Perfect ×1.5"
     * @param {Grade} [grade] colours a crash
     */
    show(big, text, seconds, small = '', grade) {
      const p = tuning.popups;
      const lively = p.animate >= 0.5;
      countId++;
      title.textContent = big;
      label.textContent = text;
      sub.textContent = small;
      el.dataset.grade = (grade || big).toLowerCase();
      // Restart the pop-in animation.
      el.classList.remove('show');
      void el.offsetWidth;
      el.style.setProperty('--lp-time', seconds + 's');
      el.style.setProperty('--lp-pop', String(p.popScale));
      el.style.setProperty('--lp-stagger', p.stagger + 's');
      el.classList.toggle('lively', lively);
      el.classList.add('show');
      const score = /^(\d+)p$/.exec(big);
      if (lively && score && p.countUpTime > 0) countUp(Number(score[1]));
      clearTimeout(timer);
      timer = setTimeout(() => el.classList.remove('show'), seconds * 1000);
    },
    hide() {
      countId++;
      clearTimeout(timer);
      el.classList.remove('show');
    },
    /** Shows the tricks so far this flight, bumping when one is added. @param {string} text */
    setLive(text) {
      if (live.textContent === text) return;
      const added = text.length > (live.textContent || '').length;
      live.textContent = text;
      if (added && tuning.popups.animate >= 0.5 && tuning.popups.liveBump > 1) {
        live.style.setProperty('--tl-bump', String(tuning.popups.liveBump));
        live.classList.remove('bump');
        void live.offsetWidth;
        live.classList.add('bump');
      }
    },
  };
}

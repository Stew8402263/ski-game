// The rest of the in-run HUD (the Rewind, map, camera and tuning buttons have
// their own files): the pause button, this run's score under Rewind, and the
// see-through ski-pole icons marking the left and right touch zones, which
// light up while that side is held.

/** Holding the pause button this long opens the Graphics Test panel, milliseconds. */
const HOLD_MS = 600;

/**
 * @param {object} o
 * @param {() => void} o.onPause
 * @param {() => void} o.onPauseHeld a long press on the pause button
 */
export function createHud(o) {
  const pauseBtn = /** @type {HTMLElement} */ (document.getElementById('pause-btn'));
  const score = /** @type {HTMLElement} */ (document.getElementById('run-score'));
  const scoreNum = /** @type {HTMLElement} */ (score.querySelector('.rs-num'));
  const poleL = /** @type {HTMLElement} */ (document.getElementById('pole-left'));
  const poleR = /** @type {HTMLElement} */ (document.getElementById('pole-right'));
  const tuneBtn = /** @type {HTMLElement} */ (document.getElementById('tune-btn'));

  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let holdTimer;
  let held = false;
  pauseBtn.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    held = false;
    clearTimeout(holdTimer);
    holdTimer = setTimeout(() => { held = true; o.onPauseHeld(); }, HOLD_MS);
  });
  for (const type of ['pointerup', 'pointercancel', 'pointerleave']) pauseBtn.addEventListener(type, () => clearTimeout(holdTimer));
  pauseBtn.addEventListener('click', () => { if (!held) o.onPause(); held = false; });

  let shownScore = -1;
  let heldL = false, heldR = false;

  return {
    /**
     * Each frame: the run score and which poles are held. Only touches the
     * page when something changed.
     * @param {number} run points this run
     * @param {{ left: string, right: string }} poles held gesture per side ('–' = not held)
     */
    update(run, poles) {
      if (run !== shownScore) {
        shownScore = run;
        score.style.display = run > 0 ? 'block' : 'none';
        scoreNum.textContent = `${run.toLocaleString('en-US')}p`;
        if (run > 0) {
          score.classList.remove('bump');
          void score.offsetWidth; // restart the little bump animation
          score.classList.add('bump');
        }
      }
      const l = poles.left !== '–', r = poles.right !== '–';
      if (l !== heldL) { heldL = l; poleL.classList.toggle('held', l); }
      if (r !== heldR) { heldR = r; poleR.classList.toggle('held', r); }
    },
    /** Shows or hides the tuning button (pause menu setting). @param {boolean} show */
    setTuningVisible(show) {
      tuneBtn.style.display = show ? 'flex' : 'none';
    },
  };
}

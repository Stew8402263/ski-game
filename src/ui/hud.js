// The rest of the in-run HUD (the Rewind, map, camera and tuning buttons have
// their own files): the pause button, this run's score under Rewind, and the
// see-through ski-pole icons marking the left and right touch zones, which
// lean and move to show what each thumb is doing (styles: css/menus.css).

/**
 * @param {object} o
 * @param {() => number} o.hold seconds the pause button is held to open the Graphics Test panel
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
    holdTimer = setTimeout(() => { held = true; o.onPauseHeld(); }, o.hold() * 1000);
  });
  for (const type of ['pointerup', 'pointercancel', 'pointerleave']) pauseBtn.addEventListener(type, () => clearTimeout(holdTimer));
  pauseBtn.addEventListener('click', () => { if (!held) o.onPause(); held = false; });

  let shownScore = -1;
  let doingL = '–', doingR = '–';
  /** Only touches the page when a pole starts doing something else. @param {HTMLElement} icon @param {string} doing */
  function showPole(icon, doing) {
    if (doing === '–') delete icon.dataset.do; else icon.dataset.do = doing;
  }

  return {
    /**
     * Each frame: the run score and what the poles are doing. Only touches the
     * page when something changed.
     * @param {number} run points this run
     * @param {{ left: string, right: string, flip?: boolean }} poles what the skier's left and right pole are doing
     *   ('–' = not held); with `flip` the skier's right pole is on the left of the screen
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
      const l = poles.flip ? poles.right : poles.left, r = poles.flip ? poles.left : poles.right;
      if (l !== doingL) { doingL = l; showPole(poleL, l); }
      if (r !== doingR) { doingR = r; showPole(poleR, r); }
    },
    /** Shows or hides the tuning button (pause menu setting). @param {boolean} show */
    setTuningVisible(show) {
      tuneBtn.style.display = show ? 'flex' : 'none';
    },
  };
}

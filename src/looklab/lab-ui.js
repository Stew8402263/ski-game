// The look lab's buttons and its frame-rate line, top left (on the inner
// screen sideways that's the left half, clear of the fold). The rest of the
// HUD hides while the lab is open; the tuning button stays so the Look
// sliders can be changed live.

/**
 * @typedef {object} LabUiOptions
 * @property {() => void} onClose
 * @property {() => void} onPlay play or freeze
 * @property {() => void} onPose jump to the reference pose and freeze
 * @property {(() => void) | null} onKit switch between today's look and the matched look (null: no button)
 */

/** @param {LabUiOptions} o */
export function createLabUi(o) {
  const bar = document.createElement('div');
  bar.id = 'look-lab-bar';
  bar.innerHTML = `
    <button data-act="close">✕ Close</button>
    <button data-act="play">⏸ Freeze</button>
    <button data-act="pose">◎ Pose</button>
    <button data-act="kit"></button>
    <div class="ll-title">Look lab</div>
    <div class="ll-stats"></div>`;
  document.body.appendChild(bar);
  const btn = (/** @type {string} */ act) => /** @type {HTMLButtonElement} */ (bar.querySelector(`[data-act="${act}"]`));
  const stats = /** @type {HTMLElement} */ (bar.querySelector('.ll-stats'));
  const title = /** @type {HTMLElement} */ (bar.querySelector('.ll-title'));
  // Taps on the bar are for the bar, not the game underneath.
  bar.addEventListener('pointerdown', (e) => e.stopPropagation());
  btn('close').addEventListener('click', o.onClose);
  btn('play').addEventListener('click', o.onPlay);
  btn('pose').addEventListener('click', o.onPose);
  const kit = btn('kit');
  if (o.onKit) kit.addEventListener('click', o.onKit);
  else kit.style.display = 'none';

  return {
    /** @param {boolean} show @param {boolean} [clean] hide the bar (for comparison screenshots) */
    show(show, clean = false) {
      document.documentElement.classList.toggle('lab-open', show);
      bar.style.display = show && !clean ? 'flex' : 'none';
    },
    /** @param {boolean} playing @param {string} kitName the look being shown */
    refresh(playing, kitName) {
      btn('play').textContent = playing ? '⏸ Freeze' : '▶ Play';
      kit.textContent = kitName === 'new' ? 'Look: matched' : 'Look: today';
      title.textContent = `Look lab · ${kitName === 'new' ? 'matched GMA look' : "today's look"}`;
    },
    /** @param {string} text */
    setStats(text) { stats.textContent = text; },
    dispose() { bar.remove(); },
  };
}

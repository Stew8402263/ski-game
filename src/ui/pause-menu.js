// The pause menu, opened with the pause button (top right) or when the app
// goes to the background mid-run: resume, camera view, control sensitivity,
// tuning panel on or off, restart at the top, the look lab, credits, your
// bests and the version. The game is fully stopped underneath (no physics, no drawing).
import { fillBests } from './bests-card.js';

/**
 * @typedef {object} PauseMenuOptions
 * @property {string} version
 * @property {() => Array<[string, string]>} bests rows for the bests card
 * @property {() => 'mountain' | 'chase'} getView
 * @property {(view: 'mountain' | 'chase') => void} setView
 * @property {() => number} getSensitivity
 * @property {(v: number) => void} setSensitivity
 * @property {[number, number, number]} sensitivityRange min, max, step
 * @property {() => boolean} getTuning
 * @property {(on: boolean) => void} setTuning
 * @property {() => void} onRestart
 * @property {() => void} onLookLab
 * @property {(() => void) | null} onCredits null hides the Credits button
 * @property {(open: boolean) => void} onToggle
 */

/** @param {PauseMenuOptions} o */
export function createPauseMenu(o) {
  const el = /** @type {HTMLElement} */ (document.getElementById('pause-menu'));
  const list = /** @type {HTMLElement} */ (el.querySelector('.bests-list'));
  const sensVal = /** @type {HTMLElement} */ (el.querySelector('.sens-val'));
  /** @param {string} sel */
  const all = (sel) => /** @type {HTMLElement[]} */ ([...el.querySelectorAll(sel)]);
  /** @type {HTMLElement} */ (el.querySelector('.menu-version')).textContent = 'Version ' + o.version;
  let open = false;

  el.addEventListener('pointerdown', (e) => e.stopPropagation());
  /** @param {string} sel @param {(btn: HTMLElement) => void} fn */
  const on = (sel, fn) => { for (const b of all(sel)) b.addEventListener('click', () => fn(b)); };

  on('[data-act="resume"]', () => set(false));
  on('[data-act="restart"]', () => { o.onRestart(); set(false); });
  on('[data-act="looklab"]', () => { set(false); o.onLookLab(); });
  on('[data-act="credits"]', () => o.onCredits?.());
  on('[data-cam]', (b) => { o.setView(b.dataset.cam === 'chase' ? 'chase' : 'mountain'); refresh(); });
  on('[data-tune]', (b) => { o.setTuning(b.dataset.tune === 'on'); refresh(); });
  on('[data-sens]', (b) => {
    const [min, max, step] = o.sensitivityRange;
    const v = o.getSensitivity() + Number(b.dataset.sens) * step * 2;
    o.setSensitivity(+(Math.round(Math.min(max, Math.max(min, v)) / step) * step).toFixed(2));
    refresh();
  });
  for (const b of all('[data-act="credits"]')) b.style.display = o.onCredits ? '' : 'none';
  // Tapping the dimmed background (not a card) resumes too.
  el.addEventListener('click', (e) => { if (e.target === el) set(false); });

  /** Shows the current choices. */
  function refresh() {
    const view = o.getView();
    for (const b of all('[data-cam]')) b.classList.toggle('on', b.dataset.cam === view);
    const tune = o.getTuning();
    for (const b of all('[data-tune]')) b.classList.toggle('on', (b.dataset.tune === 'on') === tune);
    const s = o.getSensitivity();
    sensVal.textContent = `${s.toFixed(2).replace(/0$/, '')}×`;
    const [min, max] = o.sensitivityRange;
    for (const b of all('[data-sens]')) {
      const up = Number(b.dataset.sens) > 0;
      b.toggleAttribute('disabled', up ? s >= max - 1e-6 : s <= min + 1e-6);
    }
  }

  /** @param {boolean} show */
  function set(show) {
    if (show === open) return;
    open = show;
    if (show) {
      refresh();
      fillBests(list, o.bests());
    }
    el.classList.toggle('open', show);
    document.documentElement.classList.toggle('menu-open', show);
    o.onToggle(show);
  }

  return {
    get open() { return open; },
    set,
  };
}

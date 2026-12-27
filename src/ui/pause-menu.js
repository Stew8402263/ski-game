// The pause menu, opened with the pause button (top right) or when the app
// goes to the background mid-run: resume, camera view,
// controls and feel (the ten big sliders), tuning panel on or off, restart at the top, the look lab, credits, your
// bests and the version. The game is fully stopped underneath (no physics, no drawing).
import { fillBests } from './bests-card.js';
import { createFeelSliders } from './feel-sliders.js';

/**
 * @typedef {object} PauseMenuOptions
 * @property {string} version
 * @property {() => Array<[string, string]>} bests rows for the bests card
 * @property {() => 'behind' | 'front'} getView
 * @property {(view: 'behind' | 'front') => void} setView
 * @property {() => boolean} getTuning
 * @property {(on: boolean) => void} setTuning
 * @property {() => boolean} getFlip left and right swapped
 * @property {(on: boolean) => void} setFlip
 * @property {Omit<Parameters<typeof createFeelSliders>[0], 'lists' | 'resetBtn' | 'copyBtn'>} feel the big sliders
 * @property {() => void} onRestart
 * @property {() => void} onLookLab
 * @property {(() => void) | null} onCredits null hides the Credits button
 * @property {(open: boolean) => void} onToggle
 */

/** @param {PauseMenuOptions} o */
export function createPauseMenu(o) {
  const el = /** @type {HTMLElement} */ (document.getElementById('pause-menu'));
  const list = /** @type {HTMLElement} */ (el.querySelector('.bests-list'));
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
  on('[data-cam]', (b) => { o.setView(b.dataset.cam === 'front' ? 'front' : 'behind'); refresh(); });
  on('[data-flip]', (b) => { o.setFlip(b.dataset.flip === 'on'); refresh(); });
  on('[data-act="feel"]', () => showFeel(true));
  on('[data-act="feel-done"]', () => showFeel(false));
  on('[data-tune]', (b) => { o.setTuning(b.dataset.tune === 'on'); refresh(); });
  for (const b of all('[data-act="credits"]')) b.style.display = o.onCredits ? '' : 'none';
  // Tapping the dimmed background (not a card) resumes too.
  el.addEventListener('click', (e) => { if (e.target === el) set(false); });

  const sliders = createFeelSliders({
    ...o.feel, lists: all('.knob-list'),
    resetBtn: all('[data-act="feel-reset"]')[0], copyBtn: all('[data-act="feel-copy"]')[0],
  });
  /** The big sliders take the place of the menu. @param {boolean} show */
  function showFeel(show) {
    if (show) sliders.refresh();
    el.classList.toggle('feel', show);
    el.scrollTop = 0;
  }

  /** Shows the current choices. */
  function refresh() {
    const view = o.getView();
    for (const b of all('[data-cam]')) b.classList.toggle('on', b.dataset.cam === view);
    const flip = o.getFlip();
    for (const b of all('[data-flip]')) b.classList.toggle('on', (b.dataset.flip === 'on') === flip);
    const tune = o.getTuning();
    for (const b of all('[data-tune]')) b.classList.toggle('on', (b.dataset.tune === 'on') === tune);
  }

  /** @param {boolean} show */
  function set(show) {
    if (show === open) return;
    open = show;
    if (show) {
      showFeel(false);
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

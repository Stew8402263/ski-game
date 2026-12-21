// The start screen: the game's title over the mountain, your bests, and
// "Tap to ski". A tap anywhere (apart from Credits) starts skiing, and that
// first tap also starts the sound. The skier waits at the top until then.
import { fillBests } from './bests-card.js';

/**
 * @param {object} o
 * @param {string} o.version
 * @param {() => Array<[string, string]>} o.bests rows for the bests card
 * @param {(() => void) | null} o.onCredits null hides the Credits button
 * @param {() => void} o.onStart
 */
export function createStartScreen(o) {
  const el = /** @type {HTMLElement} */ (document.getElementById('start-screen'));
  const list = /** @type {HTMLElement} */ (el.querySelector('.bests-list'));
  const credits = /** @type {HTMLElement} */ (el.querySelector('[data-act="credits"]'));
  /** @type {HTMLElement} */ (el.querySelector('.menu-version')).textContent = 'v' + o.version;
  let shown = false;

  el.addEventListener('pointerdown', (e) => e.stopPropagation());
  credits.style.display = o.onCredits ? '' : 'none';
  credits.addEventListener('click', (e) => {
    e.stopPropagation();
    o.onCredits?.();
  });
  el.addEventListener('click', () => {
    if (!shown) return;
    set(false);
    o.onStart();
  });

  /** @param {boolean} show */
  function set(show) {
    shown = show;
    if (show) fillBests(list, o.bests());
    el.classList.toggle('open', show);
    document.documentElement.classList.toggle('menu-open', show);
  }

  return {
    get shown() { return shown; },
    set,
  };
}

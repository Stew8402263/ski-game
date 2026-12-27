// Connects the game canvas and keyboard to the two poles (pole-core.js, where
// the rules are). This part only collects browser events, works out when each
// one happened, and stops Safari using the same touches for itself.
import { createPoleCore } from './pole-core.js';
import { createKeyPoles } from './key-poles.js';

/** @typedef {import('./pole-core.js').PoleEvent} PoleEvent */

/** An event's own time is trusted when it's within this many milliseconds of the clock. */
const CLOCK_SLACK = 250;

/**
 * When an event really happened, on performance.now()'s clock, in seconds.
 * Falls back to "now" when the event's own time is from another clock (test
 * tools fake performance.now) or far too old, and is never in the future.
 * @param {number} stamp event.timeStamp, milliseconds
 * @param {number} now performance.now(), milliseconds
 */
export function eventTime(stamp, now) {
  return (Math.abs(now - stamp) <= CLOCK_SLACK ? Math.min(stamp, now) : now) / 1000;
}

/**
 * @param {HTMLElement} el the game canvas
 * @param {typeof import('../config/tuning.js').tuning} tuning
 */
export function createPoles(el, tuning) {
  const core = createPoleCore(tuning);
  const keys = createKeyPoles(tuning, core.add);
  core.setSplit(window.innerWidth / 2);
  const when = (/** @type {Event} */ e) => eventTime(e.timeStamp, performance.now());

  /** @param {PoleEvent['type']} type @param {PointerEvent} e */
  const send = (type, e) => core.add({ type, id: e.pointerId, x: e.clientX, y: e.clientY, time: when(e) });

  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    try { el.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
    send('down', e);
  });
  el.addEventListener('pointermove', (e) => {
    // The moves between two frames, each with its own time, so a slow frame rate reads the same drag.
    const between = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    if (between.length > 1) for (const m of between) send('move', m);
    else send('move', e);
  });
  el.addEventListener('pointerup', (e) => send('up', e));
  el.addEventListener('pointercancel', (e) => send('cancel', e));
  // Safety net: if the phone takes a touch away without a word, let go of it (after a normal lift this does nothing).
  el.addEventListener('lostpointercapture', (e) => send('cancel', e));

  // Safari must not scroll, zoom, select, show the magnifier or swipe back from
  // these touches. Only here: menus and the tuning panel still scroll. Pointer
  // events keep coming.
  const block = (/** @type {Event} */ e) => { if (e.cancelable) e.preventDefault(); };
  for (const type of ['touchstart', 'touchmove', 'gesturestart', 'gesturechange', 'dblclick', 'contextmenu', 'selectstart', 'dragstart']) {
    el.addEventListener(type, block, { passive: false });
  }

  const typing = (/** @type {KeyboardEvent} */ e) => e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
  window.addEventListener('keydown', (e) => {
    if (e.repeat || typing(e)) return;
    if (keys.key(e.key, true, when(e)) && (e.key === ' ' || e.key.startsWith('Arrow'))) e.preventDefault();
  });
  window.addEventListener('keyup', (e) => { keys.key(e.key, false, when(e)); });
  window.addEventListener('blur', () => keys.releaseAll(performance.now() / 1000));

  return {
    status: core.status,
    /** How many fingers are held on the game now. */
    get held() { return core.held; },
    sample: core.sample,
    setTapFilter: core.setTapFilter,
    setSplit: core.setSplit,
    /** Swaps left and right for the whole game (the pause menu's "flip left and right" setting). @param {boolean} on */
    setFlip(on) { keys.clear(); core.setFlip(on); },
    /** Forget every held finger, e.g. when the phone is folded, rotated or paused. */
    cancelAll() { keys.clear(); core.cancelAll(); },
  };
}

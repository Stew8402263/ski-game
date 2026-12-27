// Turns touches on the game canvas into pole actions. The left half of the
// screen is the left pole and the right half the right pole (on the inner
// screen sideways, the halves split at the fold). Two fingers at once work.
// Pressing both sides at the same time jumps.
// Arrow keys plus Z / X stand in for touches on a computer; Space jumps;
// I / K / J / L drag both thumbs up / down / left / right (air tricks).
// FIRST SIMPLE VERSION (Phase 1): no touch queue or held-finger rules yet.
import { classifyPole, combinePoles, isTap, isJumpPair, createPushRhythm } from './gestures.js';

/** @typedef {import('./gestures.js').Side} Side */

/**
 * @typedef {object} Finger
 * @property {Side} side
 * @property {number} startX
 * @property {number} startY
 * @property {number} x
 * @property {number} y
 * @property {number} startTime seconds
 * @property {number} maxMove furthest the finger got from where it started, points
 * @property {boolean} jumped part of a two-thumb jump, so letting go isn't a pole push
 */

/**
 * @param {HTMLElement} el the game canvas
 * @param {typeof import('../config/tuning.js').tuning} tuning
 */
export function createPoles(el, tuning) {
  /** @type {Map<number, Finger>} */
  const fingers = new Map();
  const rhythm = createPushRhythm();
  let pendingPush = 0;
  let pendingJump = false;
  /** When each side was last pressed, and whether that press already made a jump. */
  const lastDown = { left: -Infinity, right: -Infinity, leftUsed: false, rightUsed: false };
  let splitX = window.innerWidth / 2;
  /** @type {Set<string>} */
  const keys = new Set();
  let keyDown = 0; // time the current arrow key went down
  /** @type {(x: number, y: number) => boolean} a tap this returns true for is used up (e.g. tapping the skier zooms) */
  let tapFilter = () => false;
  /** Last gesture names, for the debug overlay. */
  const status = { left: '–', right: '–' };

  const now = () => performance.now() / 1000;

  /** @param {Side} side @param {number} time */
  function tap(side, time) {
    pendingPush += rhythm.tap(side, time, tuning.push);
  }

  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    try { el.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
    /** @type {Side} */
    const side = e.clientX < splitX ? -1 : 1;
    const t = now();
    /** @type {Finger} */
    const finger = {
      side, startX: e.clientX, startY: e.clientY, x: e.clientX, y: e.clientY,
      startTime: t, maxMove: 0, jumped: false,
    };
    // Jump: this press comes right after a press on the other side.
    const otherTime = side < 0 ? lastDown.right : lastDown.left;
    const otherUsed = side < 0 ? lastDown.rightUsed : lastDown.leftUsed;
    if (!otherUsed && isJumpPair(t, otherTime, tuning.touch.jumpPair)) {
      pendingJump = true;
      finger.jumped = true;
      for (const f of fingers.values()) if (f.side !== side && f.startTime === otherTime) f.jumped = true;
      if (side < 0) lastDown.rightUsed = true; else lastDown.leftUsed = true;
    }
    if (side < 0) { lastDown.left = t; lastDown.leftUsed = finger.jumped; } else { lastDown.right = t; lastDown.rightUsed = finger.jumped; }
    fingers.set(e.pointerId, finger);
  });
  el.addEventListener('pointermove', (e) => {
    const f = fingers.get(e.pointerId);
    if (!f) return;
    f.x = e.clientX;
    f.y = e.clientY;
    f.maxMove = Math.max(f.maxMove, Math.hypot(f.x - f.startX, f.y - f.startY));
  });
  const end = (/** @type {PointerEvent} */ e) => {
    const f = fingers.get(e.pointerId);
    if (!f) return;
    fingers.delete(e.pointerId);
    const t = now();
    if (f.jumped || e.type !== 'pointerup' || !isTap(t - f.startTime, f.maxMove, tuning.touch)) return;
    if (tapFilter(f.startX, f.startY)) return;
    tap(f.side, t);
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  el.addEventListener('contextmenu', (e) => e.preventDefault());

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    if (e.key === 'Shift') keys.add('Shift');
    else if (e.key === ' ') { pendingJump = true; e.preventDefault(); }
    else if ('ijkl'.includes(e.key.toLowerCase()) && e.key.length === 1) keys.add(e.key.toLowerCase());
    else if (e.key === 'z' || e.key === 'Z') tap(-1, now());
    else if (e.key === 'x' || e.key === 'X') tap(1, now());
    else if (e.key.startsWith('Arrow')) {
      if (!keys.has(e.key)) keyDown = now();
      keys.add(e.key);
      e.preventDefault();
    }
  });
  window.addEventListener('keyup', (e) => { keys.delete(e.key); keys.delete(e.key.toLowerCase()); });
  window.addEventListener('blur', () => keys.clear());

  function gather() {
    const t = now();
    /** @type {import('./gestures.js').PoleAction[]} */
    const actions = [];
    status.left = '–';
    status.right = '–';
    for (const f of fingers.values()) {
      const a = classifyPole(f.side, f.x - f.startX, f.y - f.startY, t - f.startTime, tuning);
      actions.push(a);
      if (f.side < 0) status.left = a.kind; else status.right = a.kind;
    }
    // Keyboard: arrows turn (with Shift = sharp), down arrow brakes.
    const held = t - keyDown;
    const out = keys.has('Shift') ? tuning.touch.sharpDrag + tuning.touch.dragBlend : 0;
    if (keys.has('ArrowLeft')) actions.push(classifyPole(-1, -out, 0, held, tuning));
    if (keys.has('ArrowRight')) actions.push(classifyPole(1, out, 0, held, tuning));
    if (keys.has('ArrowDown')) actions.push(classifyPole(1, 0, tuning.touch.brakeFull, held, tuning));
    return actions;
  }

  /**
   * Each thumb's drag for air tricks: x right, y up, scaled so the trick drag
   * distance is 1. The newest finger on each side wins.
   * @param {import('../motion/input.js').SkierInput} out
   */
  function airDrags(out) {
    out.lHeld = 0; out.rHeld = 0; out.lx = 0; out.ly = 0; out.rx = 0; out.ry = 0;
    const d = Math.max(1, tuning.rotate.dragDist);
    const c = (/** @type {number} */ v) => Math.max(-1, Math.min(1, v / d));
    for (const f of fingers.values()) {
      if (f.side < 0) { out.lHeld = 1; out.lx = c(f.x - f.startX); out.ly = c(f.startY - f.y); }
      else { out.rHeld = 1; out.rx = c(f.x - f.startX); out.ry = c(f.startY - f.y); }
    }
    // Keyboard: I / K = both thumbs up / down, J / L = both left / right.
    const ky = (keys.has('i') ? 1 : 0) - (keys.has('k') ? 1 : 0);
    const kx = (keys.has('l') ? 1 : 0) - (keys.has('j') ? 1 : 0);
    if (ky || kx) { out.lHeld = 1; out.rHeld = 1; out.lx = kx; out.rx = kx; out.ly = ky; out.ry = ky; }
  }

  return {
    status,
    /** How many fingers are held on the game now. */
    get held() { return fingers.size; },
    /**
     * Controls for the next physics step. The push from taps is handed out
     * once, then cleared.
     * @param {import('../motion/input.js').SkierInput} out
     * @param {number} time the moment this step stands for, seconds (performance.now() clock)
     * @param {import('../motion/state.js').SkierState} s the skier, to notice take-offs and landings
     */
    sample(out, time, s) {
      const c = combinePoles(gather());
      out.turn = c.turn;
      out.sharp = c.sharp;
      out.drift = c.drift;
      out.brake = c.brake;
      out.push = pendingPush;
      pendingPush = 0;
      out.jump = pendingJump ? 1 : 0;
      pendingJump = false;
      airDrags(out);
      return out;
    },
    /** @param {(x: number, y: number) => boolean} fn checks each tap first; true means it was used for something else */
    setTapFilter(fn) { tapFilter = fn; },
    /** Where the left and right halves meet, in CSS pixels. @param {number} x */
    setSplit(x) { splitX = x; },
    /** @param {boolean} on */
    setFlip(on) { void on; },
    /** Forget every held finger, e.g. when the phone is folded or rotated. */
    cancelAll() {
      fingers.clear();
      keys.clear();
      pendingPush = 0;
      pendingJump = false;
      lastDown.left = lastDown.right = -Infinity;
      rhythm.reset();
    },
  };
}

// Rewind history: snapshots of the skier a few times a second, so the Rewind
// button can jump back a few seconds, as often as you like. Pure (no Three.js
// or screen), so it's unit tested.

import { copyState } from './state.js';

/** @typedef {import('./state.js').SkierState} SkierState */
/** @typedef {typeof import('../config/tuning.js').tuning.rewind} RewindTuning */

/**
 * @param {RewindTuning} t read live, so slider changes apply at once
 */
export function createRewindHistory(t) {
  /** @type {SkierState[]} oldest first */
  let snaps = [];
  let since = Infinity; // seconds since the last snapshot
  let crashed = false; // a crash since the last Rewind, still in the history

  /** Snapshots in this many seconds. @param {number} seconds */
  const count = (seconds) => Math.round(seconds * t.snapshotsPerSecond);

  /**
   * Back to snapshot `i`, or on to before the crash (or jump) if it's in the
   * middle of one, with a little run-up. Only if the history starts mid
   * crash does it stop after it instead. Forgets everything later.
   * @param {number} i @param {boolean} [grounded] never stop in mid jump
   * @returns {SkierState[]}
   */
  function backTo(i, grounded = false) {
    const down = (/** @type {number} */ k) => snaps[k].fallTimer > 0;
    const bad = (/** @type {number} */ k) => down(k) || (grounded && t.runUp > 0 && (snaps[k].airborne || snaps[k].rail >= 0));
    let to = Math.max(0, Math.min(snaps.length - 1, i));
    while (to > 0 && bad(to)) {
      while (to > 0 && bad(to)) to--;
      to = Math.max(0, to - count(t.runUp));
    }
    while (to < snaps.length - 1 && down(to)) to++;
    if (!snaps.length || down(to)) return [];
    const path = snaps.slice(to).reverse();
    snaps = snaps.slice(0, to + 1);
    since = 0;
    crashed = false;
    return path;
  }

  return {
    /**
     * Call after every physics step; saves a copy every 1 / snapshotsPerSecond seconds.
     * @param {SkierState} s @param {number} dt
     */
    record(s, dt) {
      if (!snaps.length && s.fallTimer > 0) return; // nothing good to go back to yet
      since += dt;
      const every = 1 / t.snapshotsPerSecond;
      if (since < every - 1e-6) return; // (small allowance for rounding in the step sizes)
      since = since < 2 * every ? Math.max(0, since - every) : 0;
      snaps.push(copyState(s));
      if (s.fallTimer > 0) crashed = true;
      const max = Math.max(2, Math.round(t.historySeconds * t.snapshotsPerSecond));
      if (snaps.length > max) snaps.splice(0, snaps.length - max);
    },
    /**
     * Goes back `seconds` (or as far as the history reaches), skipping back
     * past any moment spent crashed or lying in the snow. Everything after
     * that point is forgotten, so rewinding again goes back further.
     * Returns the snapshots from now back to the target, newest first, for
     * the reverse playback; the last one is where play resumes. Empty when
     * there's no history.
     * @param {number} seconds
     * @returns {SkierState[]}
     */
    rewind(seconds) {
      return backTo(snaps.length - 1 - count(seconds));
    },
    /**
     * Goes back to `before` seconds ahead of where the crash you're in (or
     * just had) began, and on to before the take-off if that's in mid jump.
     * With no recent crash, or pressed again, it goes back `before` seconds more.
     * @param {number} before
     * @returns {SkierState[]}
     */
    rewindCrash(before) {
      let i = snaps.length - 1;
      if (crashed) {
        let c = i;
        while (c >= 0 && !(snaps[c].fallTimer > 0)) c--;
        if (c >= 0 && i - c <= count(t.crashMemory)) {
          while (c > 0 && snaps[c - 1].fallTimer > 0) c--;
          i = c;
        }
      }
      return backTo(i - count(before), true);
    },
    /** Forget everything (e.g. after going back to the top). */
    clear() {
      snaps = [];
      since = Infinity;
      crashed = false;
    },
    /** Seconds of history kept right now. */
    get seconds() { return Math.max(0, snaps.length - 1) / t.snapshotsPerSecond; },
    get count() { return snaps.length; },
  };
}

/**
 * Which snapshot to show during the reverse playback.
 * @param {number} elapsed seconds since playback started
 * @param {number} duration seconds the playback lasts
 * @param {number} count snapshots in the path
 * @returns {{ index: number, done: boolean }}
 */
export function playbackFrame(elapsed, duration, count) {
  if (count <= 0) return { index: 0, done: true };
  if (duration <= 0 || elapsed >= duration) return { index: count - 1, done: true };
  return { index: Math.min(count - 1, Math.floor((elapsed / duration) * count)), done: false };
}

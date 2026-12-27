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

  return {
    /**
     * Call after every physics step; saves a copy every 1 / snapshotsPerSecond seconds.
     * @param {SkierState} s @param {number} dt
     */
    record(s, dt) {
      since += dt;
      const every = 1 / t.snapshotsPerSecond;
      if (since < every - 1e-6) return; // (small allowance for rounding in the step sizes)
      since = since < 2 * every ? Math.max(0, since - every) : 0;
      snaps.push(copyState(s));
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
      if (snaps.length === 0) return [];
      let i = snaps.length - 1 - Math.round(seconds * t.snapshotsPerSecond);
      if (i < 0) i = 0;
      while (i > 0 && snaps[i].fallTimer > 0) i--;
      const path = snaps.slice(i).reverse();
      snaps = snaps.slice(0, i + 1);
      since = 0;
      return path;
    },
    /**
     * Goes back to `before` seconds ahead of the crash you're in (or the last one).
     * @param {number} before
     * @returns {SkierState[]}
     */
    rewindCrash(before) {
      let i = snaps.length - 1;
      while (i > 0 && !(snaps[i].fallTimer > 0)) i--;
      while (i > 0 && snaps[i].fallTimer > 0) i--;
      return this.rewind((snaps.length - 1 - i) / t.snapshotsPerSecond + before);
    },
    /** Forget everything (e.g. after going back to the top). */
    clear() {
      snaps = [];
      since = Infinity;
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

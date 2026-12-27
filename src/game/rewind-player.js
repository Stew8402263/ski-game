// Rewind in the game: remembers the run, and plays it backwards quickly when
// the Rewind button, or the one-tap button after a crash, is pressed.
import { createRewindHistory, playbackFrame } from '../motion/rewind.js';
import { createRewindButton, createCrashRewind } from '../ui/rewind-button.js';

/** @typedef {import('../motion/state.js').SkierState} SkierState */

/**
 * @param {object} o
 * @param {typeof import('../config/tuning.js').tuning} o.tuning
 * @param {{ state: SkierState, restore: (s: SkierState, snap?: boolean) => void }} o.skier
 * @param {() => boolean} o.busy not now (on the gondola, map open)
 * @param {() => void} o.onPress let go of thumbs and popups
 * @param {() => void} o.onStart it really is going back
 */
export function createRewindPlayer(o) {
  const { tuning, skier } = o, history = createRewindHistory(tuning.rewind);
  /** @type {SkierState[]} snapshots being played back, newest first */
  let playback = [];
  let time = 0;
  const frame = () => playbackFrame(time, tuning.rewind.playbackTime, playback.length);

  /** @param {() => SkierState[]} go where to go back to */
  function rewind(go) {
    if (o.busy()) return;
    o.onPress();
    // Tapping again during playback carries on further back from where it has got to.
    const before = playback.length ? playback.slice(frame().index) : [];
    const more = go();
    if (!more.length) return;
    o.onStart();
    playback = before.length ? before.concat(more.slice(1)) : more;
    time = 0;
    crashButton.hide();
  }
  createRewindButton(() => rewind(() => history.rewind(tuning.rewind.seconds)));
  const crashButton = createCrashRewind(() => rewind(() => history.rewindCrash(tuning.fall.rewindBefore)));

  return {
    get playing() { return playback.length > 0; },
    /** Seconds of the run remembered. */
    get seconds() { return history.seconds; },
    /** After every physics step. @param {number} dt */
    record(dt) { history.record(skier.state, dt); },
    /** Each drawn frame while playing. @param {number} frameTime */
    step(frameTime) {
      time += frameTime;
      const f = frame();
      skier.restore(playback[f.index], true);
      if (f.done) { playback = []; time = 0; }
    },
    /** Shows or hides the button after a crash. @param {number} frameTime 0 while waiting */
    showButton(frameTime) { crashButton.update(skier.state.crashed && !playback.length, frameTime); },
    /** Forgets the run (a new start, a lift ride or a teleport). */
    clear() { history.clear(); playback = []; time = 0; crashButton.hide(); },
  };
}

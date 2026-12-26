// Keeps the game smooth on the phone. No Three.js here, so it can be unit tested.
//
// Frame cap: draws at most render.maxFps frames a second (120 on a ProMotion
// screen when Safari allows it). If the phone can't hold 120, the cap drops to
// render.fallbackFps (60) for good. That is remembered on the phone for this
// version, because finding it out is itself uneven: the next start goes
// straight to 60, and a new version (or another quality level) tries 120 once more.
//
// Quality: High, Medium and Low are fixed. Auto starts at High and goes down a
// step at a time (quality-steps.js) at the first signs of trouble: missed
// frames, before the average has sunk. One hitch or loading never counts. After
// a long clean spell it tries one step back up, but each step only once, so it
// can never swing to and fro. The inner and the outer screen keep their own
// step, as one has more than twice the pixels of the other.
import { autoSteps, describeSettings, levelSettings } from './quality-steps.js';
import { readJSON, writeJSON } from '../save/storage.js';

/**
 * How much earlier than the exact frame interval a frame may be drawn. Screen
 * refreshes don't arrive perfectly on time, so a 60 fps cap on a 120 Hz screen
 * would otherwise skip frames it should draw.
 */
const FRAME_SLACK = 0.8;
export const QUALITY_KEY = 'ski-game.quality.v1';
/** Quarters of a check, for telling one hitch from steady trouble. */
const QUARTERS = 4;
/** Auto's step is remembered once it has been smooth for this long, seconds. */
const KEEP_AFTER = 10;

/**
 * True when enough time has passed to draw another frame under the cap.
 * @param {number} sinceLastDraw seconds since the last drawn frame
 * @param {number} maxFps the cap (0 or less: no cap, draw every screen refresh)
 */
export function frameDue(sinceLastDraw, maxFps) {
  if (!(maxFps > 0)) return true;
  return sinceLastDraw >= FRAME_SLACK / maxFps;
}

/**
 * True when a frame came later than the screen could have shown it.
 * @param {number} frameTime seconds @param {number} cap frames a second (0: judged as 60) @param {number} at how many refreshes late counts
 */
export const isMissed = (frameTime, cap, at) => frameTime * (cap || 60) > at;

/**
 * @typedef {object} RenderTuning
 * @property {number} maxFps
 * @property {number} fallbackFps
 * @property {number} highFpsShare
 * @property {number} lowFps
 * @property {number} minPixelRatio
 * @property {number} pixelRatioStep
 * @property {number} checkSeconds
 * @property {number} slowChecks
 * @property {number} warmupSeconds
 * @property {number} dropBlur 1 = turn the edge blur off before lowering the pixel ratio
 */

/** @typedef {import('./quality-steps.js').QualityLevel} QualityLevel */
/** What just changed. @typedef {'fps' | 'down' | 'up' | null} QualityChange */
/** One screen's place on Auto's steps. @typedef {{ at: number, tried: number, clean: number, saved: number }} Place `tried`: it may not step up past this one again */

/**
 * Watches the frames in checks of render.checkSeconds and steps down when too
 * many are missed. Reads the tuning live, so slider changes count.
 * @param {RenderTuning} r tuning.render
 * @param {import('./quality-steps.js').QualityTuning} Q tuning.quality
 * @param {object} [o]
 * @param {() => QualityLevel} [o.level] the level chosen in the Graphics Test panel
 * @param {() => import('./quality-steps.js').Uses} [o.uses]
 * @param {import('../save/storage.js').SaveStorage | null} [o.storage] where the cap and the steps are remembered
 * @param {string} [o.version]
 */
export function createQualityGovernor(r, Q, o = {}) {
  const level = o.level || (() => /** @type {QualityLevel} */ ('auto'));
  const uses = o.uses || (() => ({ rays: true, shadow: true, trees: true, blur: true, full: 2 }));
  const storage = o.storage ?? null;
  let time = 0, frames = 0, missed = 0, warm = 0, wait = 0, debt = 0, lastFps = 0, lastMissed = 0;
  const quarters = new Uint8Array(QUARTERS);
  /** The 120 check: seconds left to judge, until it's settled. */
  let fpsDropped = false, trying = 0, chosen = level();
  /** @type {Record<'inner' | 'outer', Place>} */
  const places = { inner: { at: 0, tried: Infinity, clean: 0, saved: 0 }, outer: { at: 0, tried: Infinity, clean: 0, saved: 0 } };
  let place = places.inner;
  let steps = autoSteps(Q, r, uses());
  recall();

  /** What this version found out last time. */
  function recall() {
    const s = /** @type {any} */ (readJSON(storage, QUALITY_KEY));
    if (!s || s.version !== o.version || s.level !== chosen) return;
    fpsDropped = s.no120 === true;
    for (const k of /** @type {const} */ (['inner', 'outer'])) {
      const v = Math.floor(Number(s[k])) || 0;
      places[k].at = places[k].saved = Math.max(0, Math.min(steps.length - 1, v));
    }
  }
  function remember() {
    writeJSON(storage, QUALITY_KEY, { version: o.version, level: chosen, no120: fpsDropped, inner: places.inner.saved, outer: places.outer.saved });
  }
  function clear() { time = frames = missed = 0; quarters.fill(0); }
  function forget() {
    clear();
    debt = 0;
    for (const p of Object.values(places)) { p.at = p.saved = p.clean = 0; p.tried = Infinity; }
    steps = autoSteps(Q, r, uses());
  }

  /** At the end of a check: how slow it was, 0 (fine) to 1. @param {number} fps */
  function slowness(fps) {
    if (fps < r.lowFps && fps < 0.95 * governor.fpsCap) return 1;
    let spread = 0;
    for (const q of quarters) if (q) spread++;
    if (spread < Q.spread) return 0;
    return Math.min(1, Math.max(0, (missed / frames - Q.fineMissed) / Math.max(1e-3, Q.badMissed - Q.fineMissed)));
  }

  const governor = {
    /**
     * Call once per drawn frame.
     * @param {number} frameTime seconds since the last drawn frame
     * @param {boolean} [outer] the outer screen is in use
     * @returns {QualityChange} what just changed, or null
     */
    sample(frameTime, outer = false) {
      place = outer ? places.outer : places.inner;
      if (level() !== chosen) { // chosen in the panel: a fresh start
        chosen = level();
        fpsDropped = false;
        trying = 0;
        forget();
        remember();
      }
      if (frameTime > 0.5) { clear(); return null; } // paused or hidden
      if (warm < r.warmupSeconds) { warm += frameTime; return null; } // loading hiccups
      if (wait > 0) { wait -= frameTime; return null; }
      const deciding = !governor.settled, length = deciding ? Q.trySeconds : r.checkSeconds;
      quarters[Math.min(QUARTERS - 1, Math.floor((time / length) * QUARTERS))] |= isMissed(frameTime, governor.fpsCap, Q.missedAt) ? 1 : 0;
      if (isMissed(frameTime, governor.fpsCap, Q.missedAt)) missed++;
      time += frameTime; frames++;
      if (time < length) return null;
      const fps = frames / time, high = governor.fpsCap > r.fallbackFps;
      const slow = high && fps < governor.fpsCap * r.highFpsShare ? 1 : slowness(fps);
      lastFps = fps; lastMissed = missed / frames;
      clear();
      if (deciding) trying++;
      // Good checks work slow ones off again.
      debt = Math.max(0, debt + (slow > 0 ? slow : -0.25));
      place.clean = slow > 0 ? 0 : place.clean + length;
      steps = autoSteps(Q, r, uses());
      place.at = Math.min(place.at, steps.length - 1);
      // Only a step that keeps things smooth is worth starting with next time.
      if (place.clean >= KEEP_AFTER && place.saved !== place.at) { place.saved = place.at; remember(); }
      if (debt >= r.slowChecks - 1e-6) {
        debt = 0;
        if (high) { fpsDropped = true; remember(); return 'fps'; }
        return down();
      }
      return place.clean >= Q.retrySeconds ? up() : null;
    },
    /** Nothing is judged for a moment (the phone was folded, a lift arrived). */
    settle() { clear(); wait = Q.settleSeconds; },
    /** A graphics switch changed: Auto starts again from the top. */
    forget() { forget(); remember(); },
    /** Frame cap to use now (0: none). */
    get fpsCap() {
      const want = r.maxFps > 0 ? r.maxFps : Infinity;
      if (fpsDropped || warm < r.warmupSeconds) return Math.min(want, r.fallbackFps); // steady while it loads
      return want === Infinity ? 0 : want;
    },
    /** False while it's still finding out whether 120 holds. */
    get settled() { return warm >= r.warmupSeconds && (fpsDropped || r.maxFps <= r.fallbackFps || trying >= Math.ceil(r.slowChecks) + 1); },
    /** What to draw now. @returns {import('./quality-steps.js').QualitySettings} */
    get settings() { return governor.settingsFor(place === places.outer); },
    /** @param {boolean} outer for the outer screen or the inner one @returns {import('./quality-steps.js').QualitySettings} */
    settingsFor(outer) { return chosen === 'auto' ? steps[places[outer ? 'outer' : 'inner'].at] : levelSettings(chosen, Q); },
    /** The screen the settings are for. @param {boolean} outer */
    useScreen(outer) { place = outer ? places.outer : places.inner; },
    /** One line for the debug overlay and Copy results. */
    describe() {
      const c = governor.fpsCap, s = governor.settings;
      return `cap ${c || 'none'}${fpsDropped ? '↓' : ''}  blur ${s.blur ? 'ok' : 'off↓'}  ratio ${s.ratio === 1 ? 'ok' : '≤' + +(uses().full * s.ratio).toFixed(2)}  (${lastFps.toFixed(0)} fps)`;
    },
    /** The level, Auto's step and what it draws. */
    describeLevel() {
      const name = chosen[0].toUpperCase() + chosen.slice(1);
      return `${name}${chosen === 'auto' ? `, step ${place.at} of ${steps.length - 1} down` : ''} (${describeSettings(governor.settings)}); last check missed ${(lastMissed * 100).toFixed(1)}%`;
    },
  };

  function down() {
    if (chosen !== 'auto' || place.at >= steps.length - 1) return null;
    place.at++;
    place.clean = 0;
    return /** @type {const} */ ('down');
  }
  function up() {
    place.clean = 0;
    // A step it came back down to once stays the best it goes for.
    if (chosen !== 'auto' || place.at === 0 || place.at >= place.tried) return null;
    place.tried = place.at;
    place.at--;
    return /** @type {const} */ ('up');
  }
  return governor;
}

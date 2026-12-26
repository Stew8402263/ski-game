// Frame-rate numbers for the Graphics Test panel, kept separately for each
// screen layout so one "Copy results" covers a whole test (fold, unfold,
// rotate). For each layout it also keeps the few slowest frames: how long, how
// much of that was the game's own code, where the skier was and what had just
// happened. Everything is set up in advance, so counting makes no garbage.
// No Three.js or page access here, so it can be unit tested.

/** Frame times are counted in slots this wide, in milliseconds. */
const SLOT = 0.5;
const SLOTS = 400;
/** A gap longer than this (seconds) is a pause, not a slow frame. */
const PAUSE = 0.5;
/** How many of the slowest frames are kept for each layout. */
const WORST = 4;
/** Something that happened up to this long before a slow frame is named with it, seconds. */
const JUST = 0.35;
/** Screen refreshes are counted in slots this wide, up to 50 ms, to see how often the phone's screen really refreshes. */
const TICK = 0.5;

/** Things that can hold a frame up, as they're written in the results. */
export const EVENTS = /** @type {const} */ (['start', 'fold/resize', 'lift', 'crash', 'landing', 'quality step', 'new shader', 'camera', 'switch', 'picture lost']);
/** @typedef {typeof EVENTS[number]} FrameEvent */

/** @typedef {{ ms: Float32Array, work: Float32Array, across: Int16Array, down: Int16Array, why: Uint16Array }} Worst the slowest frames, slowest first */
/** @typedef {{ frames: number, time: number, slowest: number, work: number, missed: number, slots: Uint32Array, draws: number, tris: number, res: string, worst: Worst }} Tally */
/**
 * One drawn frame. The same object can be handed over every time.
 * @typedef {object} Frame
 * @property {string} layout @property {number} work ms the game's own code took
 * @property {number} draws @property {number} tris @property {string} res
 * @property {boolean} [missed] it came later than the frame cap allows
 * @property {boolean} [settled] false while the game still finds out which frame cap holds
 * @property {boolean} [counts] false for frames that aren't play (the panel is up)
 * @property {number} [x] @property {number} [z] where the skier is
 */

/** @returns {Tally} */
const blank = () => ({
  frames: 0, time: 0, slowest: 0, work: 0, missed: 0, slots: new Uint32Array(SLOTS), draws: 0, tris: 0, res: '',
  worst: { ms: new Float32Array(WORST), work: new Float32Array(WORST), across: new Int16Array(WORST), down: new Int16Array(WORST), why: new Uint16Array(WORST) },
});

/**
 * The frame time that all but `share` of frames beat, in ms.
 * @param {Tally} t @param {number} share e.g. 0.01 for the slowest 1%
 */
export function slowShare(t, share) {
  let left = t.frames * share;
  for (let i = SLOTS - 1; i >= 0; i--) {
    left -= t.slots[i];
    if (left < 0) return (i + 1) * SLOT;
  }
  return 0;
}

export function createFrameStats() {
  /** @type {Map<string, Tally>} */
  const byLayout = new Map();
  /** Frames from before the frame cap settled. */
  let early = blank();
  let recent = 0, recentFrames = 0, recentSlow = 0;
  let fps = 0, slow = 0;
  let clock = 0, lastTick = -1;
  /** When each kind of event last happened, on `clock`. */
  const seen = new Float64Array(EVENTS.length).fill(-1e9);
  const ticks = new Uint32Array(100);
  // A frame's length is the time since the one before, so it was the one before that held it up.
  const before = { work: 0, x: 0, z: 0 };

  /** @param {Tally} t @param {number} ms */
  function keepWorst(t, ms) {
    const w = t.worst;
    if (ms <= w.ms[WORST - 1]) return;
    let i = WORST - 1;
    for (; i > 0 && w.ms[i - 1] < ms; i--) {
      w.ms[i] = w.ms[i - 1]; w.work[i] = w.work[i - 1]; w.across[i] = w.across[i - 1]; w.down[i] = w.down[i - 1]; w.why[i] = w.why[i - 1];
    }
    let why = 0;
    for (let e = 0; e < seen.length; e++) if (clock - seen[e] <= JUST + ms / 1000) why |= 1 << e;
    w.ms[i] = ms; w.work[i] = before.work; w.across[i] = Math.round(-before.x); w.down[i] = Math.round(-before.z); w.why[i] = why;
  }

  /** @param {Tally} t */
  function worstLine(t) {
    const out = [];
    for (let i = 0; i < WORST && t.worst.ms[i] > 0; i++) {
      const w = t.worst, why = EVENTS.filter((_, e) => w.why[i] & (1 << e)).join(' + ');
      out.push(`${w.ms[i].toFixed(0)} ms (code ${w.work[i].toFixed(0)}) at ${w.across[i]} across, ${w.down[i]} down${why ? `, ${why}` : ''}`);
    }
    return `  missed ${t.missed} of ${t.frames} frames (${((100 * t.missed) / Math.max(1, t.frames)).toFixed(1)}%); slowest: ${out.join('; ')}`;
  }

  return {
    /**
     * Once per drawn frame.
     * @param {number} frameTime seconds since the last one
     * @param {Frame} f
     */
    add(frameTime, f) {
      const ok = frameTime > 0 && frameTime <= PAUSE;
      if (ok) clock += frameTime;
      if (ok && f.counts !== false) {
        const ms = frameTime * 1000;
        /** @type {Tally | undefined} */
        let t = early;
        if (f.settled !== false) {
          t = byLayout.get(f.layout);
          if (!t) byLayout.set(f.layout, t = blank());
        }
        t.frames++;
        t.time += frameTime;
        t.work += f.work;
        t.slowest = Math.max(t.slowest, ms);
        t.slots[Math.min(SLOTS - 1, Math.floor(ms / SLOT))]++;
        t.draws = Math.max(t.draws, f.draws);
        t.tris = Math.max(t.tris, f.tris);
        t.res = f.res;
        if (f.missed) t.missed++;
        keepWorst(t, ms);
      }
      if (ok) { // the live numbers keep going under the panel
        recent += frameTime; recentFrames++; recentSlow = Math.max(recentSlow, frameTime * 1000);
        if (recent >= 0.5) { fps = recentFrames / recent; slow = recentSlow; recent = recentFrames = recentSlow = 0; }
      }
      before.work = f.work; before.x = f.x || 0; before.z = f.z || 0;
    },
    /** Something happened that can hold up the frame it's in. @param {FrameEvent} e */
    note(e) { seen[EVENTS.indexOf(e)] = clock; },
    /** Every screen refresh, drawn or not. @param {number} now ms */
    tick(now) {
      if (lastTick >= 0) ticks[Math.min(ticks.length - 1, Math.max(0, Math.round((now - lastTick) / TICK)))]++;
      lastTick = now;
    },
    /** How often the screen most often refreshes, times a second (0: not known yet). */
    get refresh() {
      let most = 0;
      for (let i = 1; i < ticks.length; i++) if (ticks[i] > ticks[most]) most = i;
      if (!most) return 0;
      // The slot's neighbours take part, so a refresh between two slots comes out right.
      let sum = 0, n = 0;
      for (let i = Math.max(1, most - 1); i <= Math.min(ticks.length - 1, most + 1); i++) { sum += i * ticks[i]; n += ticks[i]; }
      return 1000 / ((sum / n) * TICK);
    },
    /** Over the last half second. */
    get fps() { return fps; },
    /** The slowest frame in the last half second, ms. */
    get slow() { return slow; },
    /** The totals for a layout since the last reset. @param {string} layout */
    totals(layout) { return byLayout.get(layout) || blank(); },
    reset() { byLayout.clear(); early = blank(); ticks.fill(0); lastTick = -1; },
    /** Two lines per layout, for Copy results. @returns {string[]} */
    lines() {
      const out = [...byLayout].flatMap(([name, t]) => [`${name}: ${(t.frames / t.time).toFixed(1)} fps over ${t.time.toFixed(0)} s, ` +
        `slowest 1% ${slowShare(t, 0.01).toFixed(1)} ms, slowest frame ${t.slowest.toFixed(0)} ms, code ${(t.work / t.frames).toFixed(1)} ms, ` +
        `up to ${t.draws} draws and ${Math.round(t.tris / 1000)}k triangles, ${t.res}`, worstLine(t)]);
      if (early.frames) {
        out.push(`Not counted above, starting up and trying 120 fps: ${early.time.toFixed(0)} s at ${(early.frames / early.time).toFixed(0)} fps, ` +
          `${early.missed} of ${early.frames} missed, slowest ${early.slowest.toFixed(0)} ms`);
      }
      return out;
    },
  };
}

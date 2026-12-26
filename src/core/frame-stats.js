// Frame-rate numbers for the Graphics Test panel, kept separately for each
// screen layout so one "Copy results" covers a whole test (fold, unfold,
// rotate). No Three.js or page access here, so it can be unit tested.

/** Frame times are counted in slots this wide, in milliseconds. */
const SLOT = 0.5;
const SLOTS = 400;
/** A gap longer than this (seconds) is a pause, not a slow frame. */
const PAUSE = 0.5;

/** @typedef {{ frames: number, time: number, slowest: number, work: number, slots: Uint32Array, draws: number, tris: number, res: string }} Tally */

/** @returns {Tally} */
const blank = () => ({ frames: 0, time: 0, slowest: 0, work: 0, slots: new Uint32Array(SLOTS), draws: 0, tris: 0, res: '' });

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
  let recent = 0, recentFrames = 0, recentSlow = 0;
  let fps = 0, slow = 0;
  return {
    /**
     * Once per drawn frame.
     * @param {number} frameTime seconds since the last one
     * @param {{ layout: string, work: number, draws: number, tris: number, res: string }} f `work` = ms the game's own code took
     */
    add(frameTime, f) {
      if (!(frameTime > 0) || frameTime > PAUSE) return;
      const ms = frameTime * 1000;
      let t = byLayout.get(f.layout);
      if (!t) byLayout.set(f.layout, t = blank());
      t.frames++;
      t.time += frameTime;
      t.work += f.work;
      t.slowest = Math.max(t.slowest, ms);
      t.slots[Math.min(SLOTS - 1, Math.floor(ms / SLOT))]++;
      t.draws = Math.max(t.draws, f.draws);
      t.tris = Math.max(t.tris, f.tris);
      t.res = f.res;
      recent += frameTime; recentFrames++; recentSlow = Math.max(recentSlow, ms);
      if (recent >= 0.5) { fps = recentFrames / recent; slow = recentSlow; recent = recentFrames = recentSlow = 0; }
    },
    /** Over the last half second. */
    get fps() { return fps; },
    /** The slowest frame in the last half second, ms. */
    get slow() { return slow; },
    /** The totals for a layout since the last reset. @param {string} layout */
    totals(layout) { return byLayout.get(layout) || blank(); },
    reset() { byLayout.clear(); },
    /** One line per layout, for Copy results. @returns {string[]} */
    lines() {
      return [...byLayout].map(([name, t]) => `${name}: ${(t.frames / t.time).toFixed(1)} fps over ${t.time.toFixed(0)} s, ` +
        `slowest 1% ${slowShare(t, 0.01).toFixed(1)} ms, slowest frame ${t.slowest.toFixed(0)} ms, code ${(t.work / t.frames).toFixed(1)} ms, ` +
        `up to ${t.draws} draws and ${Math.round(t.tris / 1000)}k triangles, ${t.res}`);
    },
  };
}

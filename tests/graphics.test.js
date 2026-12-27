// The graphics switches and the Graphics Test panel's frame counter.
import { describe, it, expect } from 'vitest';
import { cleanGraphics, defaultGraphics, loadGraphics, saveGraphics, TECHNIQUES, GRAPHICS_KEY } from '../src/core/graphics.js';
import { createFrameStats, slowShare } from '../src/core/frame-stats.js';

function memory() {
  /** @type {Record<string, string>} */
  const data = {};
  return { data, getItem: (/** @type {string} */ k) => data[k] ?? null, setItem: (/** @type {string} */ k, /** @type {string} */ v) => { data[k] = v; } };
}

describe('graphics switches', () => {
  it('has one per technique, on once built', () => {
    expect(TECHNIQUES.map((t) => t.id)).toEqual(['erosion', 'clipmap', 'sky', 'splat', 'wfc', 'ibl', 'rays', 'hills', 'carve', 'powder', 'gma', 'contact', 'puffs']);
    for (const t of TECHNIQUES) expect(defaultGraphics()[t.id]).toBe(t.ready);
  });
  it('ignores broken saves and techniques that are not built', () => {
    expect(cleanGraphics('nonsense')).toEqual(defaultGraphics());
    expect(cleanGraphics({ skyPreset: 'midnight', erosion: 'yes', nope: true })).toEqual(defaultGraphics());
    for (const t of TECHNIQUES) if (!t.ready) expect(cleanGraphics({ [t.id]: true })[t.id]).toBe(false);
  });
  it('saves only the differences, and reads them back', () => {
    const s = memory(), g = loadGraphics(s);
    g.skyPreset = 'golden';
    saveGraphics(g, s);
    expect(JSON.parse(s.data[GRAPHICS_KEY])).toEqual({ skyPreset: 'golden' });
    expect(loadGraphics(s)).toEqual(g);
  });
});

describe('the quality level', () => {
  it('is Auto until chosen, is saved like the other switches, and shrugs off a broken save', () => {
    const s = memory(), g = loadGraphics(s);
    expect(g.quality).toBe('auto');
    g.quality = 'low';
    saveGraphics(g, s);
    expect(JSON.parse(s.data[GRAPHICS_KEY])).toEqual({ quality: 'low' });
    expect(loadGraphics(s).quality).toBe('low');
    expect(cleanGraphics({ quality: 'ultra' }).quality).toBe('auto');
  });
});

describe('frame counter', () => {
  const f = { layout: 'outer-upright', work: 4, draws: 60, tris: 200000, res: '764 × 1356 pixels' };
  it('counts fps and slow frames for each layout, leaving out pauses', () => {
    const s = createFrameStats();
    for (let i = 0; i < 198; i++) s.add(1 / 60, f);
    s.add(0.05, f); s.add(0.05, f);
    s.add(3, f); // a pause
    s.add(1 / 30, { ...f, layout: 'inner-upright' });
    const t = s.totals('outer-upright');
    expect(t.frames).toBe(200);
    expect(t.slowest).toBeCloseTo(50);
    expect(slowShare(t, 0.005)).toBe(50.5);
    expect(slowShare(t, 0.05)).toBe(17);
    expect(s.lines().length).toBe(4); // two for each layout
    expect(s.lines()[0]).toMatch(/^outer-upright: 5\d\.\d fps/);
    s.reset();
    expect(s.lines()).toEqual([]);
  });
});

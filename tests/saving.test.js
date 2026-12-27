import { describe, it, expect } from 'vitest';
import { readJSON, writeJSON, cleanNumber } from '../src/save/storage.js';
import { loadSettings, saveSettings, cleanSettings, SETTINGS_KEY } from '../src/save/settings.js';
import { loadBests, saveBests, cleanBests, updateBests, emptyBests, bestsLines, BESTS_KEY } from '../src/save/bests.js';
import { createScorekeeper } from '../src/game/scorekeeper.js';

/** A stand-in for the phone's localStorage. */
function fakeStorage() {
  /** @type {Map<string, string>} */
  const m = new Map();
  return {
    m,
    /** @param {string} k */ getItem: (k) => (m.has(k) ? /** @type {string} */ (m.get(k)) : null),
    /** @param {string} k @param {string} v */ setItem: (k, v) => { m.set(k, String(v)); },
  };
}
const brokenStorage = {
  getItem() { throw new Error('blocked'); },
  setItem() { throw new Error('full'); },
};

describe('storage helpers', () => {
  it('reads back what was written', () => {
    const s = fakeStorage();
    expect(writeJSON(s, 'k', { a: 1 })).toBe(true);
    expect(readJSON(s, 'k')).toEqual({ a: 1 });
  });
  it('survives broken JSON, missing keys and blocked storage', () => {
    const s = fakeStorage();
    s.setItem('k', '{oops');
    expect(readJSON(s, 'k')).toBe(null);
    expect(readJSON(s, 'nothing')).toBe(null);
    expect(readJSON(brokenStorage, 'k')).toBe(null);
    expect(writeJSON(brokenStorage, 'k', 1)).toBe(false);
    expect(readJSON(null, 'k')).toBe(null);
    expect(writeJSON(null, 'k', 1)).toBe(false);
  });
  it('cleans numbers', () => {
    expect(cleanNumber(5, 0, 3, 1)).toBe(3);
    expect(cleanNumber(NaN, 0, 3, 1)).toBe(1);
    expect(cleanNumber('2', 0, 3, 1)).toBe(1);
  });
});

describe('settings', () => {
  it('defaults to the tuning panel shown and the controls not flipped', () => {
    expect(loadSettings(fakeStorage())).toEqual({ showTuning: true, flipControls: false });
  });
  it('saves and loads', () => {
    const s = fakeStorage();
    saveSettings({ showTuning: false, flipControls: true }, s);
    expect(loadSettings(s)).toEqual({ showTuning: false, flipControls: true });
  });
  it('a save from before the flip setting still loads', () => {
    const s = fakeStorage();
    s.setItem(SETTINGS_KEY, '{"showTuning":false}');
    expect(loadSettings(s)).toEqual({ showTuning: false, flipControls: false });
    expect(cleanSettings({ flipControls: 'yes' }).flipControls).toBe(false);
  });
  it('ignores bad or unknown data', () => {
    expect(cleanSettings({ showTuning: 'no', extra: 1 })).toEqual({ showTuning: true, flipControls: false });
    expect(cleanSettings(42)).toEqual({ showTuning: true, flipControls: false });
    const s = fakeStorage();
    s.setItem(SETTINGS_KEY, 'garbage');
    expect(loadSettings(s)).toEqual({ showTuning: true, flipControls: false });
    expect(loadSettings(brokenStorage)).toEqual({ showTuning: true, flipControls: false });
  });
});

describe('best scores', () => {
  it('start at zero', () => {
    expect(loadBests(fakeStorage())).toEqual(emptyBests());
  });
  it('save and load', () => {
    const s = fakeStorage();
    const b = emptyBests();
    updateBests(b, { run: 120, trick: 80, trickName: 'Backflip', air: 2.34, speed: 61.8 });
    saveBests(b, s);
    expect(loadBests(s)).toEqual({ run: 120, combo: 0, trick: 80, trickName: 'Backflip', air: 2.3, speed: 61 });
  });
  it('migrate from bad data: wrong types, negatives, absurd values', () => {
    const b = cleanBests({ run: -5, combo: '9', trick: 1e12, air: NaN, speed: 88, trickName: 7 });
    expect(b).toEqual({ run: 0, combo: 0, trick: 0, trickName: '', air: 0, speed: 88 });
    const s = fakeStorage();
    s.setItem(BESTS_KEY, '[1,2');
    expect(loadBests(s)).toEqual(emptyBests());
    expect(cleanBests(null)).toEqual(emptyBests());
  });
  it('only rise, and report what was beaten', () => {
    const b = emptyBests();
    expect(updateBests(b, { trick: 50, trickName: '360' })).toEqual(['trick']);
    expect(updateBests(b, { trick: 40, trickName: 'Shifty' })).toEqual([]);
    expect(b.trickName).toBe('360');
    expect(updateBests(b, { speed: 30.9 })).toEqual(['speed']);
    expect(updateBests(b, { speed: 30.2 })).toEqual([]); // whole km/h only
  });
  it('list as lines, with the piste map records when there are some', () => {
    const b = { ...emptyBests(), run: 1500 };
    const lines = bestsLines(b, { jump: { value: 31.6 }, drop: null }, 0.123);
    expect(lines[0]).toEqual(['Best run', '1,500p']);
    expect(lines).toContainEqual(['Longest jump', '32 m']);
    expect(lines).toContainEqual(['Highest drop', '–']);
    expect(lines).toContainEqual(['Mountain found', '12%']);
    expect(bestsLines(b).length).toBe(5);
  });
});

describe('scorekeeper', () => {
  /** @param {number} points @param {number} chainTotal @returns {any} */
  const ev = (points, chainTotal, grade = 'Good') => ({ grade, name: 'Backflip', points, multiplier: 1, chainTotal, chainJumps: 1, airTime: 1.5, switchLanding: false });
  const skiing = { speed: 10, landed: null };
  it('adds up the run and saves when a best is beaten', () => {
    let saves = 0;
    const k = createScorekeeper(emptyBests(), () => saves++);
    expect(k.step(ev(100, 100), skiing)).toEqual(expect.arrayContaining(['run', 'combo', 'trick', 'air', 'speed']));
    k.step(ev(50, 150), skiing);
    expect(k.run).toBe(150);
    expect(k.bests.run).toBe(150);
    expect(k.bests.combo).toBe(150);
    expect(k.bests.trick).toBe(100);
    expect(saves).toBe(2);
    expect(k.step(null, skiing)).toEqual([]);
    expect(saves).toBe(2);
  });
  it('ignores crashes and starts over on a new run', () => {
    const k = createScorekeeper(emptyBests(), () => {});
    k.step(ev(0, 0, 'Crash'), { speed: 0, landed: { grade: 'Crash', airTime: 9 } });
    expect(k.bests.air).toBe(0);
    k.step(ev(30, 30), skiing);
    k.resetRun();
    expect(k.run).toBe(0);
    expect(k.bests.run).toBe(30);
  });
  it('counts clean landings without tricks for longest air', () => {
    const k = createScorekeeper(emptyBests(), () => {});
    k.step(null, { speed: 0, landed: { grade: 'Perfect', airTime: 2.06 } });
    expect(k.bests.air).toBe(2.1);
  });
});

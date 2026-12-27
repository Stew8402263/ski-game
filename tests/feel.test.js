import { describe, it, expect } from 'vitest';
import { speedLevel, puffCount, landingLoudness, impactOf, isPush, snowSounds } from '../src/fx/feel-math.js';
import { countUpValue } from '../src/ui/landing-popup.js';
import { tuningDefaults, ranges } from '../src/config/tuning.js';

describe('sound level against speed', () => {
  it('is silent below the start speed and full at the top speed', () => {
    expect(speedLevel(0, 2, 30)).toBe(0);
    expect(speedLevel(2, 2, 30)).toBe(0);
    expect(speedLevel(30, 2, 30)).toBe(1);
    expect(speedLevel(80, 2, 30)).toBe(1);
  });
  it('rises steadily, and a curve above 1 keeps it quieter until fast', () => {
    let last = -1;
    for (let v = 0; v <= 40; v += 2) {
      const l = speedLevel(v, 2, 30, 1.6);
      expect(l).toBeGreaterThanOrEqual(last);
      last = l;
    }
    expect(speedLevel(16, 2, 30, 1)).toBeCloseTo(0.5);
    expect(speedLevel(16, 2, 30, 2)).toBeCloseTo(0.25);
  });
  it('copes with a full speed at or below the start speed', () => {
    expect(speedLevel(5, 10, 10)).toBe(0);
    expect(speedLevel(10, 10, 10)).toBe(1);
  });
  it('landing loudness grows with the impact but is capped', () => {
    expect(landingLoudness(2)).toBeGreaterThan(landingLoudness(0.5));
    expect(landingLoudness(100)).toBe(1.2);
  });
});

describe('landing puffs', () => {
  const p = tuningDefaults.puffs;
  it('none for a soft touch, more for a harder one, capped', () => {
    expect(puffCount(0.5, false, p)).toBe(0);
    expect(puffCount(8, false, p)).toBeGreaterThan(puffCount(3, false, p));
    expect(puffCount(500, false, p)).toBe(p.maxCount);
  });
  it('a crash throws the crash amount however it hit', () => {
    expect(puffCount(0, true, p)).toBe(p.crashCount);
  });
  it('the impact is the speed into the slope, so matching the slope is soft', () => {
    const n = { nx: 0, ny: Math.cos(0.5), nz: -Math.sin(0.5) }; // steep, down toward -z
    expect(impactOf({ x: 0, y: -8, z: 0 }, { nx: 0, ny: 1, nz: 0 })).toBeCloseTo(8);
    expect(impactOf({ x: 0, y: -8, z: -8 / Math.tan(0.5) }, n)).toBeCloseTo(0);
    expect(impactOf({ x: 0, y: 5, z: 0 }, n)).toBe(0);
  });
});

describe('snow sounds', () => {
  const quiet = { speed: 15, skid: 0, sideSpeed: 0, brake: 0, powder: 0 }, t = tuningDefaults.sound;
  const hear = (/** @type {any} */ s) => snowSounds({ ...quiet, ...s }, t, { hiss: 0, hush: 0, scrape: 0 });
  it('hiss on firm snow, hush in powder, scrape when sliding or braking', () => {
    expect(hear({}).hiss).toBeGreaterThan(0.3);
    expect(hear({}).hush + hear({}).scrape).toBe(0);
    expect(hear({ powder: 1 }).hush).toBeGreaterThan(0.3);
    expect(hear({ powder: 1 }).hiss).toBe(0);
    expect(hear({ skid: 1, sideSpeed: 8 }).scrape).toBe(1);
    expect(hear({ brake: 1 }).scrape).toBe(1);
  });
  it('silent when standing', () => {
    const s = hear({ speed: 0, brake: 1, powder: 0.5 });
    expect(s.hiss + s.hush + s.scrape).toBe(0);
  });
  it('hears a pole push, not a steep slope', () => {
    const dt = 1 / 120, g = tuningDefaults.sim.gravity;
    expect(isPush(5, 5 + g * dt, dt, g)).toBe(false);
    expect(isPush(5, 5.3, dt, g)).toBe(true);
  });
});

describe('trick popups', () => {
  it('the score counts up from 0 to the total and stops there', () => {
    expect(countUpValue(120, 0, 0.4)).toBe(0);
    expect(countUpValue(120, 0.2, 0.4)).toBeGreaterThan(60);
    expect(countUpValue(120, 0.4, 0.4)).toBe(120);
    expect(countUpValue(120, 5, 0.4)).toBe(120);
    expect(countUpValue(120, 0, 0)).toBe(120);
  });
});

describe('effect switches', () => {
  it('every effect has an on/off switch in the panel, on by default', () => {
    for (const path of ['lookSpray.enabled', 'tracks.enabled', 'puffs.enabled', 'sound.enabled', 'popups.animate']) {
      expect(ranges[path], path).toEqual([0, 1, 1, expect.any(String)]);
      const [g, k] = path.split('.');
      expect(/** @type {any} */ (tuningDefaults)[g][k]).toBe(1);
    }
  });
});

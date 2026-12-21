import { describe, it, expect } from 'vitest';
import { speedLevel, puffCount, shakeStrength, decayShake, shakeOffset, landingLoudness } from '../src/fx/feel-math.js';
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
  it('landing loudness grows with airtime but is capped', () => {
    expect(landingLoudness(2)).toBeGreaterThan(landingLoudness(0.5));
    expect(landingLoudness(100)).toBe(1.2);
  });
});

describe('landing puffs', () => {
  const p = tuningDefaults.puffs;
  it('none for a tiny hop, more for more air, capped', () => {
    expect(puffCount(0.05, false, p)).toBe(0);
    expect(puffCount(1, false, p)).toBeGreaterThan(puffCount(0.3, false, p));
    expect(puffCount(50, false, p)).toBe(p.maxCount);
  });
  it('a crash throws the crash amount whatever the air', () => {
    expect(puffCount(0, true, p)).toBe(p.crashCount);
  });
});

describe('camera shake', () => {
  const sh = tuningDefaults.shake;
  it('no shake for small landings, more for big ones, capped', () => {
    expect(shakeStrength(0.3, false, sh)).toBe(0);
    expect(shakeStrength(2, false, sh)).toBeGreaterThan(shakeStrength(1.2, false, sh));
    expect(shakeStrength(100, false, sh)).toBe(sh.max);
    expect(shakeStrength(0, true, sh)).toBe(sh.crash);
  });
  it('dies away and ends at zero', () => {
    let a = 0.3;
    const after = decayShake(a, sh.decay, 0.1);
    expect(after).toBeLessThan(a);
    expect(after).toBeCloseTo(0.3 * Math.exp(-sh.decay * 0.1));
    for (let i = 0; i < 600; i++) a = decayShake(a, sh.decay, 1 / 60);
    expect(a).toBe(0);
  });
  it('the decay does not depend on the frame rate', () => {
    let a60 = 0.3, a120 = 0.3;
    for (let i = 0; i < 30; i++) a60 = decayShake(a60, sh.decay, 1 / 60);
    for (let i = 0; i < 60; i++) a120 = decayShake(a120, sh.decay, 1 / 120);
    expect(a60).toBeCloseTo(a120, 6);
  });
  it('the wobble stays within the shake size', () => {
    const out = { x: 0, y: 0, z: 0 };
    for (let t = 0; t < 2; t += 0.01) {
      shakeOffset(t, 0.2, sh.frequency, out);
      for (const v of [out.x, out.y, out.z]) expect(Math.abs(v)).toBeLessThanOrEqual(0.2 + 1e-9);
    }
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
    for (const path of ['lookSpray.enabled', 'tracks.enabled', 'puffs.enabled', 'shake.enabled', 'sound.enabled', 'popups.animate']) {
      expect(ranges[path], path).toEqual([0, 1, 1, expect.any(String)]);
      const [g, k] = path.split('.');
      expect(/** @type {any} */ (tuningDefaults)[g][k]).toBe(1);
    }
  });
});

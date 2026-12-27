import { describe, it, expect } from 'vitest';
import { tuningDefaults } from '../src/config/tuning.js';
import { landingErrors, gradeLanding } from '../src/tricks/landing.js';

const T = tuningDefaults, L = T.land;
const SOFT = 3; // m/s into the slope
const DEG = Math.PI / 180;
const up = { x: 0, y: 1, z: 0 };
const ahead = { x: 0, y: 0, z: -1 };
const going = { x: 0, y: 0, z: -15 }; // 15 m/s straight down the hill
const errs = (/** @type {number} */ tiltDeg, /** @type {number} */ yawDeg) => ({ tiltDeg, yawDeg, upsideDown: false });

describe('gradeLanding', () => {
  it('gives Perfect, Good, Sketchy and Crash as the skis get more crooked', () => {
    expect(gradeLanding(errs(0, 0), 1, SOFT, T)).toBe('Perfect');
    expect(gradeLanding(errs(L.perfectDeg, 0), 1, SOFT, T)).toBe('Perfect');
    expect(gradeLanding(errs(0, L.perfectDeg + 0.5), 1, SOFT, T)).toBe('Good');
    expect(gradeLanding(errs(L.goodDeg, 0), 1, SOFT, T)).toBe('Good');
    expect(gradeLanding(errs(L.goodDeg + 0.5, 0), 1, SOFT, T)).toBe('Sketchy');
    expect(gradeLanding(errs(0, L.sketchyDeg), 1, SOFT, T)).toBe('Sketchy');
    expect(gradeLanding(errs(0, L.sketchyDeg + 0.5), 1, SOFT, T)).toBe('Crash');
    expect(gradeLanding(errs(80, 0), 1, SOFT, T)).toBe('Crash');
  });

  it('uses the worse of tilt and yaw', () => {
    expect(gradeLanding(errs(2, L.goodDeg + 1), 1, SOFT, T)).toBe('Sketchy');
    expect(gradeLanding(errs(L.sketchyDeg + 1, 2), 1, SOFT, T)).toBe('Crash');
  });

  it('does not grade tiny hops, and they never crash', () => {
    expect(gradeLanding(errs(0, 0), L.minAirTime - 0.01, SOFT, T)).toBeNull();
    expect(gradeLanding(errs(0, 80), L.minAirTime - 0.01, SOFT, T)).toBeNull();
    expect(gradeLanding(errs(0, 0), L.minAirTime, SOFT, T)).toBe('Perfect');
  });

  it('always crashes upside down, even on a short hop', () => {
    expect(gradeLanding({ tiltDeg: 170, yawDeg: 0, upsideDown: true }, 0.1, SOFT, T)).toBe('Crash');
  });

  it('a hard hit into the slope makes it worse, then crashes', () => {
    expect(gradeLanding(errs(0, 0), 1, L.hardImpact + 1, T)).toBe('Sketchy');
    expect(gradeLanding(errs(0, 0), 1, L.crashImpact + 1, T)).toBe('Crash');
  });

  it('follows the tuning limits', () => {
    const strict = { ...T, land: { ...L, perfectDeg: 2, goodDeg: 4, sketchyDeg: 6 } };
    expect(gradeLanding(errs(5, 0), 1, SOFT, strict)).toBe('Sketchy');
    expect(gradeLanding(errs(7, 0), 1, SOFT, strict)).toBe('Crash');
  });
});

describe('landingErrors', () => {
  it('is zero for skis flat and lined up with travel', () => {
    const e = landingErrors(ahead, up, up, going);
    expect(e.tiltDeg).toBeCloseTo(0);
    expect(e.yawDeg).toBeCloseTo(0);
    expect(e.upsideDown).toBe(false);
  });

  it('measures yaw between the skis and the direction of travel', () => {
    const a = (L.goodDeg + 5) * DEG;
    const e = landingErrors({ x: Math.sin(a), y: 0, z: -Math.cos(a) }, up, up, going);
    expect(e.yawDeg).toBeCloseTo(L.goodDeg + 5);
    expect(gradeLanding(e, 1, SOFT, T)).toBe('Sketchy');
  });

  it('counts landing backwards as lined up (switch)', () => {
    const e = landingErrors({ x: 0, y: 0, z: 1 }, up, up, going);
    expect(e.yawDeg).toBeCloseTo(0);
    expect(gradeLanding(e, 1, SOFT, T)).toBe('Perfect');
  });

  it('crashes landing sideways', () => {
    const e = landingErrors({ x: 1, y: 0, z: 0 }, up, up, going);
    expect(e.yawDeg).toBeCloseTo(90);
    expect(gradeLanding(e, 1, SOFT, T)).toBe('Crash');
  });

  it('measures tilt against a sloping landing, not against flat ground', () => {
    // Snow tilted 25° downhill; skis tilted the same way = a clean landing.
    const s = 25 * DEG;
    const snow = { x: 0, y: Math.cos(s), z: -Math.sin(s) };
    const along = { x: 0, y: -Math.sin(s), z: -Math.cos(s) };
    expect(landingErrors(along, snow, snow, going).tiltDeg).toBeCloseTo(0);
    // Flat skis landing on that slope are 25° off (nose high).
    expect(landingErrors(ahead, up, snow, going).tiltDeg).toBeCloseTo(25);
  });

  it('flags upside down', () => {
    const e = landingErrors(ahead, { x: 0, y: -1, z: 0 }, up, going);
    expect(e.upsideDown).toBe(true);
    expect(e.tiltDeg).toBeCloseTo(180);
  });

  it('ignores yaw when barely moving', () => {
    const e = landingErrors({ x: 1, y: 0, z: 0 }, up, up, { x: 0, y: -3, z: -0.1 });
    expect(e.yawDeg).toBe(0);
  });
});

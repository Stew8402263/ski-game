import { describe, it, expect } from 'vitest';
import { sunDirection } from '../src/look/light.js';
import { srgbToLinear, hexToLinear, hexToSrgb, tintFactor } from '../src/look/composite.js';

describe('the matched look: sun', () => {
  it('points the way the azimuth and height say', () => {
    const d = { x: 0, y: 0, z: 0 };
    sunDirection(90, 0, d);
    expect(d.x).toBeCloseTo(1, 6); // from the right
    expect(d.z).toBeCloseTo(0, 6);
    sunDirection(0, 0, d);
    expect(d.z).toBeCloseTo(-1, 6); // from downhill
    sunDirection(123, 90, d);
    expect(d.y).toBeCloseTo(1, 6); // straight overhead
  });

  it('is always one unit long, and higher suns point more upwards', () => {
    const d = { x: 0, y: 0, z: 0 };
    let lastY = -1;
    for (const el of [5, 18, 40, 70]) {
      sunDirection(65, el, d);
      expect(Math.hypot(d.x, d.y, d.z)).toBeCloseTo(1, 9);
      expect(d.y).toBeGreaterThan(lastY);
      lastY = d.y;
    }
  });
});

describe('the matched look: colour grade', () => {
  it('converts sRGB colours to linear light like the graphics chip does', () => {
    expect(srgbToLinear(0)).toBe(0);
    expect(srgbToLinear(1)).toBeCloseTo(1, 9);
    expect(srgbToLinear(0.5)).toBeCloseTo(0.214, 3);
    expect(hexToLinear(0xffffff)).toEqual([1, 1, 1].map((v) => expect.closeTo(v, 9)));
    expect(hexToSrgb(0xff8000)).toEqual([1, 128 / 255, 0]);
  });

  it('tints change colour but not brightness, and strength 0 changes nothing', () => {
    expect(tintFactor(0x3a6a9a, 0)).toEqual([1, 1, 1]);
    for (const hex of [0x3a6a9a, 0xffd8c8, 0x00ff00]) {
      const t = tintFactor(hex, 1);
      expect(0.2126 * t[0] + 0.7152 * t[1] + 0.0722 * t[2]).toBeCloseTo(1, 6);
      const half = tintFactor(hex, 0.5);
      half.forEach((v, i) => expect(v).toBeCloseTo((1 + t[i]) / 2, 9));
    }
  });
});

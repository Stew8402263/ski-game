import { describe, it, expect } from 'vitest';
import { pickLayout, needsUpright, foldLine } from '../src/core/layout.js';
import { tuning } from '../src/config/tuning.js';

const opts = tuning.layout;
// Game-area sizes measured on the real phone from debug-overlay screenshots.
const OUTER_UPRIGHT = { w: 382, h: 678 };
const OUTER_SIDEWAYS = { w: 594, h: 466 };
const INNER_UPRIGHT = { w: 669, h: 869 };
const INNER_SIDEWAYS = { w: 867, h: 669 };

describe('pickLayout', () => {
  it('detects the outer screen upright', () => {
    expect(pickLayout(OUTER_UPRIGHT.w, OUTER_UPRIGHT.h, opts)).toBe('outer-upright');
  });
  it('detects the outer screen sideways', () => {
    expect(pickLayout(OUTER_SIDEWAYS.w, OUTER_SIDEWAYS.h, opts)).toBe('outer-sideways');
  });
  it('detects the inner screen upright', () => {
    expect(pickLayout(INNER_UPRIGHT.w, INNER_UPRIGHT.h, opts)).toBe('inner-upright');
  });
  it('detects the inner screen sideways', () => {
    expect(pickLayout(INNER_SIDEWAYS.w, INNER_SIDEWAYS.h, opts)).toBe('inner-sideways');
  });
  it('uses the short side threshold for outer vs inner', () => {
    const t = opts.innerMinShortSide;
    expect(pickLayout(t - 1, 900, opts)).toBe('outer-upright');
    expect(pickLayout(t, 900, opts)).toBe('inner-upright');
  });
  it('treats a square screen as upright', () => {
    expect(pickLayout(500, 500, opts)).toBe('outer-upright');
  });
});

describe('needsUpright', () => {
  it('pauses only on the outer screen sideways', () => {
    expect(needsUpright('outer-sideways')).toBe(true);
    expect(needsUpright('outer-upright')).toBe(false);
    expect(needsUpright('inner-upright')).toBe(false);
    expect(needsUpright('inner-sideways')).toBe(false);
  });
});

describe('foldLine', () => {
  it('runs side to side on the inner screen upright, at the measured crease', () => {
    const f = foldLine('inner-upright', 669, 869, opts);
    expect(f?.axis).toBe('y');
    expect(f?.position).toBeCloseTo(393.5, -1); // 951 / 2 - 82 pt status strip
  });
  it('runs up and down on the inner screen sideways, at the measured crease', () => {
    const f = foldLine('inner-sideways', 867, 669, opts);
    expect(f?.axis).toBe('x');
    expect(f?.position).toBeCloseTo(475.5, -1); // half of the full 951 pt screen
  });
  it('upright with the game under the status bar: crease at the middle of game height plus status bar', () => {
    // Measured: game area 869 tall, top safe area 82, so the full screen is 951.
    expect(foldLine('inner-upright', 669, 869, opts, 82)?.position).toBeCloseTo(475.5, 1);
  });
  it('does not exist on the outer screen', () => {
    expect(foldLine('outer-upright', 382, 678, opts)).toBeNull();
    expect(foldLine('outer-sideways', 594, 466, opts)).toBeNull();
  });
});

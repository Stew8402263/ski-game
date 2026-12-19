import { describe, it, expect } from 'vitest';
import { pickLayout, needsUpright, foldLine } from '../src/core/layout.js';
import { tuning } from '../src/config/tuning.js';

const opts = tuning.layout;
// Expected iPhone Duo sizes in points (pixels ÷ 3), until real screenshots arrive.
const OUTER = { w: 466, h: 678 };
const INNER = { w: 626, h: 890 };

describe('pickLayout', () => {
  it('detects the outer screen upright', () => {
    expect(pickLayout(OUTER.w, OUTER.h, opts)).toBe('outer-upright');
  });
  it('detects the outer screen sideways', () => {
    expect(pickLayout(OUTER.h, OUTER.w, opts)).toBe('outer-sideways');
  });
  it('detects the inner screen upright', () => {
    expect(pickLayout(INNER.w, INNER.h, opts)).toBe('inner-upright');
  });
  it('detects the inner screen sideways', () => {
    expect(pickLayout(INNER.h, INNER.w, opts)).toBe('inner-sideways');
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
  it('runs down the middle of the inner screen upright', () => {
    expect(foldLine('inner-upright', 626, 890)).toEqual({ axis: 'x', position: 313 });
  });
  it('runs across the middle of the inner screen sideways', () => {
    expect(foldLine('inner-sideways', 890, 626)).toEqual({ axis: 'y', position: 313 });
  });
  it('does not exist on the outer screen', () => {
    expect(foldLine('outer-upright', 466, 678)).toBeNull();
    expect(foldLine('outer-sideways', 678, 466)).toBeNull();
  });
});

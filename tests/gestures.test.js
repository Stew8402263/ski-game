import { describe, it, expect } from 'vitest';
import { tuningDefaults } from '../src/config/tuning.js';
import { classifyPole, combinePoles, isTap, createPushRhythm } from '../src/input/gestures.js';

const c = tuningDefaults.controls;
const p = tuningDefaults.pushing;

describe('classifyPole', () => {
  it('press and hold turns toward that side, ramping in', () => {
    const early = classifyPole(-1, 0, 0, c.turnRampTime / 4, c);
    const full = classifyPole(-1, 0, 0, c.turnRampTime * 2, c);
    expect(early.kind).toBe('hold');
    expect(early.steer).toBeCloseTo(-0.25);
    expect(full.steer).toBe(-1);
    expect(classifyPole(1, 0, 0, 1, c).steer).toBe(1);
  });

  it('dragging outward is a sharp turn; dragging inward is not', () => {
    const left = classifyPole(-1, -(c.sharpDragDist + 5), 0, 0.5, c);
    const right = classifyPole(1, c.sharpDragDist + 5, 0, 0.5, c);
    const inward = classifyPole(1, -(c.sharpDragDist + 5), 0, 0.5, c);
    expect(left).toMatchObject({ kind: 'sharp', sharp: -1, steer: 0 });
    expect(right).toMatchObject({ kind: 'sharp', sharp: 1 });
    expect(inward.kind).toBe('hold');
  });

  it('pulling down brakes, harder the further you pull', () => {
    const light = classifyPole(1, 0, c.brakeDragDist, 0.5, c);
    const full = classifyPole(1, 0, c.brakeFullDist + 50, 0.5, c);
    expect(light.kind).toBe('brake');
    expect(light.brake).toBeCloseTo(c.brakeMinStrength);
    expect(full.brake).toBe(1);
    expect(full.steer).toBe(0);
  });

  it('small wobbles stay a hold', () => {
    expect(classifyPole(1, 8, 8, 0.5, c).kind).toBe('hold');
  });
});

describe('combinePoles', () => {
  it('both sides held cancel out', () => {
    const a = classifyPole(-1, 0, 0, 1, c);
    const b = classifyPole(1, 0, 0, 1, c);
    expect(combinePoles([a, b], [-1, 1]).steer).toBe(0);
  });

  it('one-sided braking turns gently toward that side', () => {
    const a = classifyPole(-1, 0, c.brakeFullDist, 1, c);
    const out = combinePoles([a], [-1]);
    expect(out.brake).toBe(1);
    expect(out.brakeTurn).toBe(-1);
  });
});

describe('isTap', () => {
  it('quick, still presses are taps; long or moving ones are not', () => {
    expect(isTap(0.1, 3, c)).toBe(true);
    expect(isTap(c.tapMaxTime + 0.1, 3, c)).toBe(false);
    expect(isTap(0.1, c.tapMaxMove + 1, c)).toBe(false);
  });
});

describe('push rhythm', () => {
  /** @param {Array<[-1 | 1, number]>} taps */
  function total(taps) {
    const r = createPushRhythm();
    return taps.reduce((sum, [side, time]) => sum + r.tap(side, time, p), 0);
  }
  const ideal = p.idealInterval;

  it('alternating taps at the ideal rhythm push hardest', () => {
    const rhythmic = total([[-1, 0], [1, ideal], [-1, 2 * ideal], [1, 3 * ideal], [-1, 4 * ideal]]);
    const sameSide = total([[-1, 0], [-1, ideal], [-1, 2 * ideal], [-1, 3 * ideal], [-1, 4 * ideal]]);
    const offBeat = total([[-1, 0], [1, ideal * 0.4], [-1, ideal * 0.8], [1, ideal * 1.2], [-1, ideal * 1.6]]);
    expect(rhythmic).toBeGreaterThan(sameSide * 2);
    expect(rhythmic).toBeGreaterThan(offBeat * 2);
  });

  it('finding the rhythm builds a bonus', () => {
    const r = createPushRhythm();
    r.tap(-1, 0, p);
    const second = r.tap(1, ideal, p);
    let last = second;
    for (let i = 2; i < 8; i++) last = r.tap(i % 2 ? 1 : -1, i * ideal, p);
    expect(last).toBeGreaterThan(second);
    expect(last).toBeCloseTo(p.rhythmBonus, 5);
  });

  it('a long pause starts over', () => {
    const r = createPushRhythm();
    r.tap(-1, 0, p);
    r.tap(1, ideal, p);
    expect(r.tap(-1, 5, p)).toBe(p.firstTapStrength);
    expect(r.streak).toBe(0);
  });
});

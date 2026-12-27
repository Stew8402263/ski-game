import { describe, it, expect } from 'vitest';
import { tuningDefaults } from '../src/config/tuning.js';
import { classifyPole, combinePoles, isTap, createPushRhythm } from '../src/input/gestures.js';

const T = tuningDefaults, c = T.touch, p = T.push;

describe('classifyPole', () => {
  it('press and hold turns toward that side, building up', () => {
    const early = classifyPole(-1, 0, 0, c.turnBuild / 4, T);
    expect(early.kind).toBe('hold');
    expect(early.turn).toBeCloseTo(-0.25);
    expect(classifyPole(-1, 0, 0, c.turnBuild * 2, T).turn).toBe(-1);
    expect(classifyPole(1, 0, 0, 1, T).turn).toBe(1);
  });
  it('sliding outward is a sharp turn, pulling inward a drift, both the same way', () => {
    const d = c.sharpDrag + c.dragBlend;
    expect(classifyPole(-1, -d, 0, 0.5, T)).toMatchObject({ kind: 'sharp', turn: -1, sharp: -1, brake: 0 });
    expect(classifyPole(1, d, 0, 0.5, T)).toMatchObject({ kind: 'sharp', sharp: 1 });
    expect(classifyPole(1, -(c.driftDrag + c.dragBlend), 0, 0.5, T)).toMatchObject({ kind: 'drift', turn: 1, drift: 1 });
  });
  it('dragging down brakes, harder the further you pull', () => {
    const light = classifyPole(1, 0, c.brakeDrag, 0.5, T);
    expect(light.kind).toBe('brake');
    expect(light.brake).toBeCloseTo(c.brakeStart);
    expect(classifyPole(1, 0, c.brakeFull + 50, 0.5, T)).toMatchObject({ brake: 1, turn: 0 });
  });
  it('small wobbles stay a hold', () => {
    expect(classifyPole(1, 8, 8, 0.5, T).kind).toBe('hold');
  });
});

describe('combinePoles', () => {
  it('both sides held cancel out', () => {
    expect(combinePoles([classifyPole(-1, 0, 0, 1, T), classifyPole(1, 0, 0, 1, T)]).turn).toBe(0);
  });
});

describe('isTap', () => {
  it('quick, still presses are taps; long or moving ones are not', () => {
    expect(isTap(0.1, 3, c)).toBe(true);
    expect(isTap(c.tapTime + 0.1, 3, c)).toBe(false);
    expect(isTap(0.1, c.tapMove + 1, c)).toBe(false);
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
    expect(r.tap(-1, 5, p)).toBe(p.firstTap);
    expect(r.streak).toBe(0);
  });
});

import { describe, it, expect } from 'vitest';
import { tuningDefaults } from '../src/config/tuning.js';
import { classifyPole, combinePoles, holdTurn, isJumpPair, isTap, createPushRhythm, pushSoftness } from '../src/input/gestures.js';

const T = tuningDefaults, c = T.touch, p = T.push;

describe('classifyPole', () => {
  it('press and hold turns toward that side, building up', () => {
    const early = classifyPole(-1, 0, 0, c.turnBuild / 4, T);
    expect(early.kind).toBe('hold');
    expect(early.turn).toBeCloseTo(-(c.turnStart + (1 - c.turnStart) / 4));
    expect(holdTurn(1, 0, T)).toBeCloseTo(c.turnStart); // already turning on the first step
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
  it('a sharp turn and a drift blend in, and a quick slide does not wait for the turn to build', () => {
    let last = 0;
    for (let d = 0; d <= c.sharpDrag + c.dragBlend; d++) {
      const s = classifyPole(1, d, 0, 1, T).sharp;
      expect(s).toBeGreaterThanOrEqual(last);
      expect(s - last).toBeLessThan(0.05);
      last = s;
    }
    expect(last).toBe(1);
    expect(classifyPole(1, c.sharpDrag + c.dragBlend, 0, 0.02, T).turn).toBe(1);
  });
  it('a diagonal drag does not flicker between braking and turning', () => {
    // A thumb wobbling a few points either side of the exact diagonal.
    /** @type {import('../src/input/gestures.js').PoleAction['kind']} */
    let kind = 'hold';
    let swaps = 0;
    for (let i = 0; i < 100; i++) {
      /** @type {import('../src/input/gestures.js').PoleAction['kind']} */
      const now = classifyPole(1, 60 + (i % 2 ? 6 : -6), 60, 1, T, kind).kind;
      if (i > 1 && now !== kind) swaps++;
      kind = now;
    }
    expect(swaps).toBe(0);
    // Past the brake point and back a little keeps braking; well back lets go.
    expect(classifyPole(1, 0, c.brakeDrag - 4, 1, T, 'brake').kind).toBe('brake');
    expect(classifyPole(1, 0, c.brakeDrag - 4, 1, T, 'hold').kind).toBe('hold');
    expect(classifyPole(1, 0, c.brakeDrag * c.stick - 1, 1, T, 'brake').kind).toBe('hold');
    // Clearly outward or clearly down always wins in the end.
    expect(classifyPole(1, 90, 40, 1, T, 'brake').kind).toBe('sharp');
    expect(classifyPole(1, 40, 90, 1, T, 'sharp').kind).toBe('brake');
  });
  it('small wobbles stay a hold', () => {
    expect(classifyPole(1, 8, 8, 0.5, T).kind).toBe('hold');
  });
});

describe('combinePoles', () => {
  it('both sides held cancel out', () => {
    expect(combinePoles([classifyPole(-1, 0, 0, 1, T), classifyPole(1, 0, 0, 1, T)]).turn).toBe(0);
    const out = c.sharpDrag + c.dragBlend;
    expect(combinePoles([classifyPole(-1, -out, 0, 1, T), classifyPole(1, 0, 0, 1, T)])).toEqual({ turn: 0, sharp: 0, drift: 0, brake: 0 });
  });
  it('one pole braking wins over the other one turning', () => {
    expect(combinePoles([classifyPole(-1, 0, c.brakeFull, 1, T), classifyPole(1, 0, 0, 1, T)])).toEqual({ turn: 0, sharp: 0, drift: 0, brake: 1 });
  });
});

describe('isJumpPair', () => {
  it('pairs presses up to the window apart', () => {
    expect(isJumpPair(1.079, 1, c.jumpPair)).toBe(true);
    expect(isJumpPair(1.081, 1, c.jumpPair)).toBe(false);
    expect(isJumpPair(1, -Infinity, c.jumpPair)).toBe(false);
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

  it('off the beat still helps as much as a first tap, and the rhythm is noticed after left, right', () => {
    const r = createPushRhythm();
    r.tap(-1, 0, p);
    expect(r.carriesOn(1, 0.3, p)).toBe(false);
    expect(r.tap(1, 0.12, p)).toBe(p.firstTap);
    expect(r.carriesOn(-1, 0.12 + ideal, p)).toBe(true);
    expect(r.carriesOn(1, 0.12 + ideal, p)).toBe(false);
    expect(r.carriesOn(-1, 3, p)).toBe(false);
  });

  it('a press in the rhythm barely steers, unless it turns out to be a hold', () => {
    expect(pushSoftness(0.1, c)).toBe(c.pushSteer);
    expect(pushSoftness(c.tapTime + c.turnBuild, c)).toBe(1);
  });

  it('a long pause starts over', () => {
    const r = createPushRhythm();
    r.tap(-1, 0, p);
    r.tap(1, ideal, p);
    expect(r.tap(-1, 5, p)).toBe(p.firstTap);
    expect(r.streak).toBe(0);
  });
});

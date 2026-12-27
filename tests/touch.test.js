import { describe, it, expect } from 'vitest';
import { rig, T, c, DT } from './touch-helpers.js';

const OUT = c.sharpDrag + c.dragBlend, IN = c.driftDrag + c.dragBlend;

describe('one pole on the snow', () => {
  it('turns on the very first step after the press, then builds', () => {
    const r = rig();
    r.steps(3);
    r.down('L');
    const [first, second] = r.steps(2);
    expect(first.turn).toBeLessThanOrEqual(-c.turnStart);
    expect(second.turn).toBeLessThan(first.turn);
    expect(r.last(c.turnBuild)).toMatchObject({ turn: -1, sharp: 0, drift: 0, brake: 0, push: 0, jump: 0 });
    expect(r.core.status).toMatchObject({ left: 'hold', right: '–' });
    r.up('L');
    expect(r.steps()[0].turn).toBe(0);
  });
  it('outward is sharp, inward is a drift, down brakes', () => {
    const r = rig();
    r.down('R');
    r.wait(0.4);
    r.drag('R', OUT, 0);
    expect(r.steps()[0]).toMatchObject({ turn: 1, sharp: 1, drift: 0 });
    r.drag('R', -IN, 0);
    expect(r.steps()[0]).toMatchObject({ turn: 1, sharp: 0, drift: 1 });
    r.drag('R', 0, c.brakeFull);
    expect(r.steps()[0]).toMatchObject({ turn: 0, sharp: 0, drift: 0, brake: 1 });
    expect(r.core.status.right).toBe('brake');
    r.up('R', 0, c.brakeFull);
    expect(r.steps()[0]).toMatchObject({ turn: 0, brake: 0 });
  });
  it('both poles held long after each other cancel out, and braking wins', () => {
    const r = rig();
    r.down('L');
    r.wait(0.5);
    r.down('R');
    const both = r.wait(0.5);
    expect(both.every((i) => i.jump === 0 && i.push === 0)).toBe(true);
    expect(both[both.length - 1]).toMatchObject({ turn: 0, sharp: 0, drift: 0 });
    r.drag('L', -OUT, 0);
    expect(r.steps()[0]).toMatchObject({ turn: 0, sharp: 0 });
    r.drag('L', 0, c.brakeFull);
    expect(r.steps()[0]).toMatchObject({ turn: 0, brake: 1 });
  });
  it('a second finger on the same half takes over without dropping the turn', () => {
    const r = rig();
    r.down('L');
    r.wait(0.5);
    r.core.add({ type: 'down', id: 'extra', x: 60, y: 420, time: r.now + DT / 2 });
    expect(r.steps()[0].turn).toBe(-1);
    r.up('L');
    expect(r.wait(0.1).every((i) => i.turn === -1 && i.push === 0)).toBe(true);
    // A quick extra tap while the pole is held isn't a push.
    r.down('L');
    r.wait(0.1);
    r.up('L');
    expect(r.wait(0.3).every((i) => i.turn === -1 && i.push === 0)).toBe(true);
  });
});

describe('both together = jump', () => {
  /** @param {number} gap seconds between the thumbs */
  function pair(gap) {
    const r = rig();
    r.steps(2);
    const t0 = r.now + DT / 2;
    r.down('L', t0);
    r.down('R', t0 + gap);
    return { r, all: r.wait(0.4) };
  }
  it('at 79 ms apart it is a jump, at 81 ms it is not', () => {
    expect(pair(0.079).all.filter((i) => i.jump === 1)).toHaveLength(1);
    expect(pair(0.081).all.some((i) => i.jump === 1)).toBe(false);
  });
  it('the first thumb turns at once, and stops when the second lands', () => {
    const { all } = pair(0.05);
    expect(all[0].turn).toBeLessThan(0);
    const at = all.findIndex((i) => i.jump === 1);
    expect(at).toBe(6);
    expect(all.slice(at).every((i) => i.turn === 0 && i.push === 0)).toBe(true);
  });
  it('letting go afterwards is not a push, and a third press is not a second jump', () => {
    const { r } = pair(0.02);
    r.up('L'); r.up('R');
    expect(r.wait(0.3).every((i) => i.push === 0 && i.jump === 0)).toBe(true);
    const r2 = rig();
    r2.down('L');
    r2.steps(4);
    r2.down('R');
    expect(r2.steps(4).filter((i) => i.jump).length).toBe(1);
    r2.up('L');
    r2.steps(1);
    r2.down('L');
    expect(r2.steps(20).some((i) => i.jump)).toBe(false);
  });
  it('two very quick taps close together are a jump with no push', () => {
    const r = rig();
    r.down('L', 0.001); r.up('L', 0, 0, 0.041);
    r.down('R', 0.061); r.up('R', 0, 0, 0.101);
    const all = r.wait(0.4);
    expect(all.filter((i) => i.jump).length).toBe(1);
    expect(all.every((i) => i.push === 0)).toBe(true);
  });
});

describe('pushing with quick taps', () => {
  /** @param {ReturnType<typeof rig>} r @param {'L' | 'R'} f @param {number} hold @param {number} every */
  function tap(r, f, hold, every) {
    r.down(f);
    const a = r.wait(hold);
    r.up(f);
    return a.concat(r.wait(every - hold));
  }
  it('alternate taps push once each and never jump', () => {
    const r = rig();
    r.s.speed = 3;
    /** @type {import('../src/motion/input.js').SkierInput[]} */
    let all = [];
    for (let i = 0; i < 8; i++) all = all.concat(tap(r, i % 2 ? 'R' : 'L', 0.2, T.push.idealInterval));
    const pushes = all.filter((i) => i.push > 0).map((i) => i.push);
    expect(pushes).toHaveLength(8);
    expect(pushes[7]).toBeGreaterThan(pushes[1]);
    expect(all.some((i) => i.jump)).toBe(false);
  });
  it('fast taps that overlap still push and never jump', () => {
    const r = rig();
    let push = 0, jumps = 0;
    for (let i = 0; i < 10; i++) {
      r.down(i % 2 ? 'R' : 'L');
      for (const o of r.wait(0.04)) { push += o.push; jumps += o.jump; }
      if (i) r.up(i % 2 ? 'L' : 'R');
      for (const o of r.wait(0.08)) { push += o.push; jumps += o.jump; }
    }
    expect(jumps).toBe(0);
    expect(push).toBeGreaterThan(8 * T.push.firstTap);
  });
  it('a long or moving press is not a push, nor a tap while the other pole is held', () => {
    const r = rig();
    expect(tap(r, 'L', c.tapTime + 0.05, 0.6).every((i) => i.push === 0)).toBe(true);
    r.down('L'); r.steps(2); r.drag('L', c.tapMove + 2, 0); r.up('L');
    expect(r.wait(0.3).every((i) => i.push === 0)).toBe(true);
    r.down('R');
    r.wait(0.6);
    expect(tap(r, 'L', 0.1, 0.4).every((i) => i.push === 0)).toBe(true);
  });
  it('a tap used for something else (zooming) is not a push', () => {
    const r = rig();
    /** @type {number[][]} */
    const seen = [];
    r.core.setTapFilter((x, y) => { seen.push([x, y]); return true; });
    r.core.setFlip(true);
    expect(tap(r, 'L', 0.1, 0.4).every((i) => i.push === 0)).toBe(true);
    expect(seen).toEqual([[100, 500]]);
  });
});

describe('fingers held through take-off and landing', () => {
  const still = { lHeld: 0, rHeld: 0, lx: 0, ly: 0, rx: 0, ry: 0, turn: 0, sharp: 0, drift: 0, brake: 0, push: 0, jump: 0 };

  it('a turn held off a lip does nothing until it is moved or pressed again', () => {
    const r = rig();
    r.down('L');
    r.wait(0.5);
    r.takeOff();
    for (const i of r.wait(0.5)) expect(i).toEqual(still);
    expect(r.core.status.left).toBe('asleep');
    r.drag('L', -(c.reArmDrag - 1), 0);
    expect(r.steps()[0]).toEqual(still);
    r.drag('L', -70, 0);
    const i = r.steps()[0];
    expect(i.lHeld).toBe(1);
    expect(i.lx).toBe(-1);
    r.up('L'); r.steps();
    r.down('L');
    expect(r.steps()[0]).toMatchObject({ lHeld: 1, lx: 0, turn: 0 });
  });
  it('the drag is measured from where the finger was when it took off', () => {
    const r = rig();
    r.down('R');
    r.drag('R', 50, 0);
    r.wait(0.5);
    r.takeOff();
    r.steps();
    r.drag('R', 50, -35);
    expect(r.steps()[0]).toMatchObject({ rHeld: 1, rx: 0, ry: 0.5 });
  });
  it('jump with both thumbs, keep holding, then drag both up = backflip input', () => {
    const r = rig();
    r.down('L'); r.down('R');
    expect(r.steps()[0].jump).toBe(1);
    r.takeOff();
    for (const i of r.wait(0.2)) expect(i).toEqual(still);
    r.drag('L', 0, -80); r.drag('R', 0, -80);
    expect(r.steps()[0]).toMatchObject({ lHeld: 1, rHeld: 1, ly: 1, ry: 1 });
    expect(r.core.status).toMatchObject({ left: 'up', right: 'up' });
  });
  it('a trick still held at the landing is not a turn or a brake', () => {
    const r = rig();
    r.takeOff();
    r.steps();
    r.down('L'); r.drag('L', -80, 0); r.down('R', r.now + 0.2); r.drag('R', 0, 90, r.now + 0.21);
    r.wait(0.4);
    r.land();
    for (const i of r.wait(1)) expect(i).toEqual(still);
    r.drag('L', -80 - c.reArmDrag, 0);
    const i = r.wait(0.4).pop();
    expect(i).toMatchObject({ turn: -1, sharp: 0 }); // moved on purpose: a new, gentle press
  });
  it('a press during a crash waits too, and so does one held through Rewind', () => {
    const r = rig();
    r.s.fallTimer = 1; r.s.crashed = true;
    r.steps();
    r.down('L'); r.down('R');
    for (const i of r.wait(0.3)) expect(i).toEqual(still);
    r.s.fallTimer = 0; r.s.crashed = false;
    for (const i of r.wait(0.3)) expect(i).toEqual(still);
    const r2 = rig();
    r2.down('R');
    r2.wait(0.3);
    r2.s.z += 30;
    for (const i of r2.wait(0.3)) expect(i).toEqual(still);
  });
  it('a turn held over a tiny hop carries on, but not after a real jump', () => {
    for (const [air, turn] of [[c.hopTime - 0.05, 1], [c.hopTime + 0.05, 0]]) {
      const r = rig();
      r.down('R'); r.drag('R', OUT, 0);
      r.wait(0.5);
      r.takeOff();
      for (const i of r.wait(air)) expect(i).toEqual(still);
      r.land();
      expect(r.steps()[0]).toMatchObject({ turn, sharp: turn });
    }
  });
  it('getting on and off a rail needs a fresh press or a real move', () => {
    const r = rig();
    r.takeOff(); r.steps();
    r.down('R'); r.drag('R', 80, 0);
    r.wait(0.2);
    r.land(); r.s.rail = 0;
    for (const i of r.wait(0.3)) expect(i).toEqual(still);
    r.drag('R', 80 + OUT, 0);
    expect(r.steps()[0]).toMatchObject({ turn: 1, sharp: 1 });
    r.s.rail = -1; r.takeOff();
    for (const i of r.wait(0.3)) expect(i).toEqual(still);
  });
  it('press combo: both held up through a landing stay reported while it lasts, with no turn', () => {
    const r = rig();
    r.takeOff(); r.steps();
    r.down('L'); r.down('R'); r.drag('L', 0, 80); r.drag('R', 0, 80);
    expect(r.last(0.3)).toMatchObject({ ly: -1, ry: -1 }); // what the touchdown step reads
    r.land(); r.s.press = 1;
    for (const i of r.wait(0.5)) expect(i).toMatchObject({ lHeld: 1, rHeld: 1, ly: -1, ry: -1, turn: 0, brake: 0 });
    r.s.press = 0;
    for (const i of r.wait(0.3)) expect(i).toEqual(still);
  });
  it('a jump pressed late, one thumb each side of the lip, still jumps and starts no trick', () => {
    const r = rig();
    r.down('L');
    r.steps(4);
    r.takeOff();
    r.steps(2);
    r.down('R');
    const all = r.wait(0.3);
    expect(all.filter((i) => i.jump).length).toBe(1);
    expect(all.every((i) => i.lHeld === 0 && i.rHeld === 0)).toBe(true);
  });
  it('both pressed fresh in the air are ready for a trick straight away', () => {
    const r = rig();
    r.takeOff(); r.steps();
    r.down('L'); r.down('R');
    expect(r.wait(0.1).pop()).toMatchObject({ lHeld: 1, rHeld: 1, ly: 0, ry: 0 });
    r.up('L'); r.up('R');
    expect(r.wait(0.2).every((i) => i.push === 0)).toBe(true);
  });
});

describe('flip, split and cancel', () => {
  it('flip swaps the halves and the sideways drags together', () => {
    const r = rig();
    r.core.setFlip(true);
    r.down('L');
    r.wait(0.5);
    r.drag('L', -OUT, 0); // still outward on the screen
    expect(r.steps()[0]).toMatchObject({ turn: 1, sharp: 1 });
    expect(r.core.status).toMatchObject({ left: '–', right: 'sharp', flip: true });
    r.up('L'); r.steps();
    r.takeOff(); r.steps();
    r.down('L'); r.drag('L', -70, -35);
    expect(r.steps()[0]).toMatchObject({ lHeld: 0, rHeld: 1, rx: 1, ry: 0.5 });
    r.core.setFlip(false);
    expect(r.core.held).toBe(0);
    r.down('L');
    expect(r.steps()[0]).toMatchObject({ lHeld: 1, rHeld: 0 });
  });
  it('the halves meet at the fold', () => {
    const r = rig();
    r.core.setSplit(90);
    r.down('L'); // at x = 100
    expect(r.steps()[0].turn).toBeGreaterThan(0);
  });
  it('cancelAll forgets fingers, waiting events and taps', () => {
    const r = rig();
    r.down('L');
    r.steps(5);
    r.up('L');
    r.steps();
    r.down('R'); r.down('L', r.now + 0.02);
    r.core.cancelAll();
    expect(r.core.held).toBe(0);
    expect(r.core.status).toMatchObject({ left: '–', right: '–' });
    r.drag('R', 50, 0); r.up('R');
    expect(r.wait(0.4).every((i) => i.turn === 0 && i.push === 0 && i.jump === 0)).toBe(true);
  });
  it('a touch the phone takes away is let go without a push', () => {
    const r = rig();
    r.down('L'); r.steps(5);
    r.core.add({ type: 'cancel', id: 'L', x: 100, y: 500, time: r.now });
    expect(r.wait(0.3).every((i) => i.turn === 0 && i.push === 0)).toBe(true);
  });
});

// Leaving the snow: momentum, timing at the lip, the late and early jump
// windows, the spin boost, and how trick rotation builds, carries on and slows.
import { describe, it, expect } from 'vitest';
import { planeTerrain } from '../src/world/terrain-shape.js';
import { createSkierState } from '../src/motion/state.js';
import { stepSkier } from '../src/motion/step.js';
import { noInput } from '../src/motion/input.js';
import { takeOff, leaveSnow } from '../src/motion/air/flight.js';
import { kick, tun, both, DT } from './air-kit.js';

const DEG = 180 / Math.PI;

describe('take-off', () => {
  it('riding off keeps the speed and direction exactly', () => {
    const s = createSkierState(planeTerrain(15), 0, 0, 14);
    const v = [s.vx, s.vy, s.vz], heading = s.heading;
    leaveSnow(s);
    expect([s.vx, s.vy, s.vz]).toEqual(v);
    expect(s.heading).toBeCloseTo(heading, 6);
    expect(s.takeoff).toMatchObject({ jumped: false });
  });
  it('a jump adds to the momentum and never eats into it', () => {
    const terrain = planeTerrain(15), s = createSkierState(terrain, 0, 0, 14);
    const before = { x: s.vx, y: s.vy, z: s.vz };
    stepSkier(s, { ...noInput(), jump: 1 }, terrain, tun(), DT);
    const along = (s.vx * before.x + s.vy * before.y + s.vz * before.z) / 14;
    expect(along).toBeGreaterThan(13.9);
    expect(s.speed).toBeGreaterThan(14);
  });
  it('heading survives leaving and touching the snow on a side slope', () => {
    const terrain = planeTerrain(30), s = createSkierState(terrain, 0, 0, 8);
    s.heading = 0.9;
    takeOff(s, false, 0);
    expect(s.heading).toBeCloseTo(0.9, 5);
  });
});

describe('jump timing on real kickers', () => {
  for (const kicker of ['small', 'medium', 'large']) {
    for (const speed of [10, 14, 18]) {
      it(`${kicker} at ${speed} m/s: just before the lip goes farthest`, () => {
        const far = (/** @type {number | null} */ press) => kick({ kicker, speed, press }).far;
        const best = far(0.02), ride = far(null);
        expect(best).toBeGreaterThan(ride * 1.3);
        // Earlier is worse and worse, and far too early gains little or nothing.
        expect(far(0.05)).toBeLessThanOrEqual(best);
        expect(far(0.1)).toBeLessThan(far(0.05));
        expect(far(0.2)).toBeLessThan(far(0.1));
        expect(far(0.3)).toBeLessThan(best * 0.75);
        // A touch late still works, a little worse; too late does nothing.
        const late = far(-0.05);
        expect(late).toBeLessThan(best);
        expect(late).toBeGreaterThan(ride * 1.2);
        expect(far(-0.13)).toBeCloseTo(ride, 5);
      });
    }
  }
  it('faster and bigger both fly farther', () => {
    const at = (/** @type {string} */ kicker, /** @type {number} */ speed) => kick({ kicker, speed }).far;
    expect(at('medium', 18)).toBeGreaterThan(at('medium', 12) + 5);
    expect(at('large', 14)).toBeGreaterThan(at('medium', 14));
    expect(at('medium', 14)).toBeGreaterThan(at('small', 14));
  });
  it('air times: a small jump under a second, a timed medium lip about two', () => {
    const terrain = planeTerrain(15), s = createSkierState(terrain, 0, 0, 12);
    stepSkier(s, { ...noInput(), jump: 1 }, terrain, tun(), DT);
    while (s.airborne) stepSkier(s, noInput(), terrain, tun(), DT);
    expect(s.airTime).toBeGreaterThan(0.65);
    expect(s.airTime).toBeLessThan(1);
    const timed = kick({ speed: 12 }).airTime;
    expect(timed).toBeGreaterThan(1.5);
    expect(timed).toBeLessThan(2.2);
  });
  it('the jump height slider raises jumps', () => {
    const t = tun();
    t.knobs.jumpHeight = 1.4;
    expect(kick({ t }).airTime).toBeGreaterThan(kick().airTime + 0.15);
  });
});

describe('early and late presses', () => {
  /** Hops on a slope and presses again `early` seconds before touching down. */
  function again(/** @type {number} */ early) {
    const terrain = planeTerrain(15), t = tun();
    const air = (() => { const s = createSkierState(terrain, 0, 0, 12); let i = 0; do { stepSkier(s, { ...noInput(), jump: i ? 0 : 1 }, terrain, t, DT); i++; } while (s.airborne); return i; })();
    const s = createSkierState(terrain, 0, 0, 12);
    let jumps = 0;
    for (let i = 0; i < air + 20; i++) {
      stepSkier(s, { ...noInput(), jump: i === 0 || i === air - Math.round(early * 120) ? 1 : 0 }, terrain, t, DT);
      if (s.takeoff?.jumped) jumps++;
    }
    return jumps;
  }
  it('a press up to 0.1 s before landing jumps on touchdown; earlier is forgotten', () => {
    expect(again(0.03)).toBe(2);
    expect(again(0.09)).toBe(2);
    expect(again(0.2)).toBe(1);
  });
  it('one jump per flight, and a press on the very step you leave the snow counts', () => {
    const terrain = planeTerrain(15), s = createSkierState(terrain, 0, 0, 12), t = tun();
    s.jumpWanted = 0.1;
    leaveSnow(s);
    stepSkier(s, noInput(), terrain, t, DT);
    expect(s.takeoff?.jumped).toBe(true);
    const vy = s.vy;
    stepSkier(s, { ...noInput(), jump: 1 }, terrain, t, DT);
    expect(s.vy).toBeLessThan(vy);
  });
});

describe('spin boost', () => {
  const turning = (/** @type {number} */ rate) => (/** @type {import('../src/motion/state.js').SkierState} */ s) => { s.turnRate = rate; };
  /** Leaves flat-out from a plane while turning. */
  function off(/** @type {number} */ rate, /** @type {boolean} */ hold = false) {
    const terrain = planeTerrain(15), s = createSkierState(terrain, 0, 0, 14), t = tun();
    turning(rate)(s);
    s.y += 30;
    leaveSnow(s);
    let turned = 0;
    for (let i = 0; i < 40; i++) { stepSkier(s, { ...noInput(), rHeld: hold ? 1 : 0 }, terrain, t, DT); turned -= s.wy * DT * DEG; }
    return turned;
  }
  it('a held turn starts a small spin the same way', () => {
    expect(off(0)).toBeCloseTo(0, 6);
    expect(off(1.5)).toBeGreaterThan(3);
    expect(off(1.5)).toBeLessThan(30);
    expect(off(-1.5)).toBeCloseTo(-off(1.5), 3);
  });
  it('and gives a spin that way a head start', () => {
    expect(off(1.5, true)).toBeGreaterThan(off(0, true) + 3);
  });
});

describe('rotation has weight', () => {
  /** Spins high in the air: `input` for `hold` seconds, then `after`. Speeds in degrees per second. */
  function spin(/** @type {any} */ input, /** @type {number} */ hold, /** @type {any} */ after = {}, t = tun()) {
    const terrain = planeTerrain(15), s = createSkierState(terrain, 0, 0, 14);
    s.y += 200;
    leaveSnow(s);
    /** @type {number[]} */
    const speeds = [];
    for (let i = 0; i < 240; i++) {
      stepSkier(s, { ...noInput(), ...(i < hold * 120 ? input : after) }, terrain, t, DT);
      speeds.push(Math.hypot(s.wx, s.wy, s.wz) * DEG);
    }
    return { speeds, s, at: (/** @type {number} */ time) => speeds[Math.round(time * 120)] };
  }
  const k = tun().rotate;
  it('builds up instead of starting at full speed, then keeps going while held', () => {
    const r = spin({ lHeld: 1 }, 2);
    expect(r.at(0.02)).toBeLessThan(k.holdSpin * 0.25);
    expect(r.at(0.1)).toBeLessThan(k.holdSpin * 0.75);
    expect(r.at(0.5)).toBeGreaterThan(k.holdSpin * 0.95);
    expect(r.at(1.9)).toBeCloseTo(r.at(1.5), 0);
  });
  it('dragging outward starts faster and spins faster, both poles fastest', () => {
    const held = spin({ rHeld: 1 }, 2), out = spin({ rHeld: 1, rx: 1 }, 2), two = spin({ ...both, lx: 1, rx: 1 }, 2);
    expect(out.at(0.08)).toBeGreaterThan(held.at(0.08) * 1.4);
    expect(out.at(1)).toBeGreaterThan(held.at(1) + 50);
    expect(two.at(1)).toBeGreaterThan(out.at(1) + 50);
  });
  it('letting go slows the turn over a moment, not dead', () => {
    for (const input of [{ lHeld: 1 }, { ...both, ly: 1, ry: 1 }, { ...both, ly: 1, ry: -1 }]) {
      const r = spin(input, 0.8), full = r.at(0.78);
      expect(r.at(0.85)).toBeGreaterThan(full * 0.5);
      expect(r.at(1.4)).toBeLessThan(full * 0.2);
    }
  });
  it('a grab does not stop a spin', () => {
    const r = spin({ rHeld: 1, rx: 1 }, 0.6, { ...both, lx: -1, rx: 1 });
    expect(r.s.grab).toBe('open');
    expect(r.at(1.1)).toBeGreaterThan(r.at(0.58) * 0.7);
  });
  it('the spin speed slider works', () => {
    const t = tun();
    t.knobs.spinSpeed = 1.5;
    expect(spin({ lHeld: 1 }, 2, {}, t).at(1.5)).toBeCloseTo(k.holdSpin * 1.5, -1);
  });
  it('each gesture turns the right way', () => {
    const w = (/** @type {any} */ i) => { const { s } = spin(i, 2); return [Math.sign(Math.round(s.wx)), Math.sign(Math.round(s.wy)), Math.sign(Math.round(s.wz))]; };
    expect(w({ lHeld: 1 })).toEqual([0, 1, 0]); // left pole: left
    expect(w({ rHeld: 1 })).toEqual([0, -1, 0]);
    expect(w({ ...both, ly: 1, ry: 1 })).toEqual([1, 0, 0]); // backflip
    expect(w({ ...both, ly: -1, ry: -1 })).toEqual([-1, 0, 0]);
    expect(w({ ...both, lx: -1, ry: 1 })).toEqual([1, 1, 0]); // rodeo left
    expect(w({ ...both, rx: 1, ly: -1 })).toEqual([-1, -1, 0]); // misty right
  });
});

describe('spreading the poles', () => {
  it('apart flies a little farther, together a little shorter', () => {
    const plain = kick(), wide = kick({ air: () => ({ ...both, lx: -1, rx: 1 }) }), shut = kick({ air: () => ({ ...both, lx: 1, rx: -1 }) });
    expect(wide.far).toBeGreaterThan(plain.far * 1.04);
    expect(wide.far).toBeLessThan(plain.far * 1.25);
    expect(shut.far).toBeLessThan(plain.far * 0.96);
    expect(shut.far).toBeGreaterThan(plain.far * 0.75);
    for (const r of [plain, wide, shut]) expect(r.grade).toBe('Perfect');
  });
});

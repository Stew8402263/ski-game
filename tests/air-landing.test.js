// Coming down: what makes a landing clean, sketchy or a crash, what each does
// to the skiing after it, and whole tricks flown on the real kickers.
import { describe, it, expect } from 'vitest';
import { planeTerrain } from '../src/world/terrain-shape.js';
import { createSkierState } from '../src/motion/state.js';
import { stepSkier } from '../src/motion/step.js';
import { noInput } from '../src/motion/input.js';
import { takeOff } from '../src/motion/air/flight.js';
import { kick, tun, both, DT } from './air-kit.js';

const RAD = Math.PI / 180;
const wrap = (/** @type {number} */ a) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * Puts a skier just above a plane, coming down, with the skis turned `yaw`
 * degrees from the travel. Help in the air is off, so the angle is exact.
 */
function touch({ slope = 17, yaw = 0, speed = 14, down = 4, airTime = 1, t = tun(), after = 0, input = {} } = {}) {
  t.rotate.levelRate = 0; t.rotate.yawRate = 0;
  const terrain = planeTerrain(slope);
  const s = createSkierState(terrain, 0, 0, speed);
  s.heading = yaw * RAD;
  takeOff(s, false, 0);
  s.airTime = airTime; s.tricked = true;
  s.vx -= s.nx * down; s.vy -= s.ny * down; s.vz -= s.nz * down;
  s.y += 0.01;
  const before = Math.hypot(s.vx, s.vy, s.vz);
  stepSkier(s, noInput(), terrain, t, DT);
  const landed = s.landed, at = s.heading, landSpeed = s.speed;
  for (let i = 0; i < after * 120; i++) stepSkier(s, { ...noInput(), ...input }, terrain, t, DT);
  return { s, landed, at, before, landSpeed };
}

describe('landing judgement', () => {
  it('forwards and backwards within 30° are clean, and carry on', () => {
    for (const yaw of [0, 15, -28, 180, 160, -155]) {
      const { landed, s } = touch({ yaw });
      expect(['Perfect', 'Good'], `${yaw}°`).toContain(landed?.grade);
      expect(s.switch).toBe(Math.abs(yaw) > 90);
      expect(s.crashed).toBe(false);
      expect(s.wobble).toBe(0);
    }
  });
  it('switch costs nothing', () => {
    const a = touch({ yaw: 0 }), b = touch({ yaw: 180 });
    expect(b.landed?.grade).toBe(a.landed?.grade);
    expect(b.landSpeed).toBeCloseTo(a.landSpeed, 6);
  });
  it('sideways crashes, in between is sketchy', () => {
    for (const yaw of [90, -90, 65, 115]) expect(touch({ yaw }).landed?.grade, `${yaw}°`).toBe('Crash');
    for (const yaw of [40, -45, 140]) expect(touch({ yaw }).landed?.grade, `${yaw}°`).toBe('Sketchy');
  });
  it('sketchy wobbles and loses speed', () => {
    const clean = touch({ yaw: 20 }), sketchy = touch({ yaw: 42 });
    expect(sketchy.s.wobble).toBeGreaterThan(0);
    expect(sketchy.landSpeed).toBeLessThan(clean.landSpeed * 0.8);
    expect(sketchy.landSpeed).toBeGreaterThan(5);
  });
  it('the same fall is smooth on a steep slope and harsh on the flat', () => {
    const drop = (/** @type {number} */ slope, /** @type {number} */ fall) => {
      const terrain = planeTerrain(slope), t = tun(), s = createSkierState(terrain, 0, 0, 0);
      takeOff(s, false, 0);
      s.vz = -14; s.vy = -fall; s.y += 0.01; s.airTime = 1; s.tricked = true;
      stepSkier(s, noInput(), terrain, t, DT);
      return s.landed;
    };
    const steep = drop(38, 17), flat = drop(0, 17);
    expect(steep?.impact).toBeLessThan((flat?.impact ?? 0) / 2);
    expect(steep?.grade).toBe('Perfect');
    expect(flat?.grade).toBe('Sketchy');
    expect(drop(0, 26)?.grade).toBe('Crash');
    expect(drop(38, 26)?.grade).not.toBe('Crash');
  });
  it('the forgiveness slider widens it', () => {
    const t = tun();
    t.knobs.landingForgiveness = 1.5;
    expect(touch({ yaw: 65, t }).landed?.grade).toBe('Sketchy');
  });
  it('the skis ease round instead of snapping', () => {
    const { at } = touch({ yaw: 25 });
    expect(at / RAD).toBeCloseTo(25, 0);
    const { s } = touch({ yaw: 25, after: 0.3 });
    expect(s.ease).toBe(0);
    expect(Math.abs(wrap(s.heading - Math.atan2(s.vx, -s.vz))) / RAD).toBeLessThan(4);
    // No step turns the skis by more than a few degrees.
    const again = touch({ yaw: 25 });
    let last = again.s.heading;
    for (let i = 0; i < 40; i++) {
      stepSkier(again.s, noInput(), planeTerrain(17), tun(), DT);
      expect(Math.abs(wrap(again.s.heading - last)) / RAD).toBeLessThan(3);
      last = again.s.heading;
    }
  });
});

describe('small hops', () => {
  it('never crash, even sideways or hard, and stay as they were', () => {
    for (const yaw of [0, 60, 90, -100, 180]) {
      const { s, landed } = touch({ yaw, airTime: 0.2, down: 8 });
      expect(landed).toBeNull();
      expect(s.crashed).toBe(false);
      expect(s.airborne).toBe(false);
      expect(s.switch).toBe(yaw === 180);
    }
  });
  it('sideways skis come round over the next moments', () => {
    const { s } = touch({ yaw: 80, airTime: 0.2, after: 1 });
    expect(s.crashed).toBe(false);
    expect(Math.abs(wrap(s.heading - Math.atan2(s.vx, -s.vz))) / RAD).toBeLessThan(15);
  });
  it('a bump does not break off a turn', () => {
    const terrain = planeTerrain(17), t = tun(), s = createSkierState(terrain, 0, 0, 12);
    for (let i = 0; i < 60; i++) stepSkier(s, { ...noInput(), turn: 1 }, terrain, t, DT);
    const before = s.turnIn;
    takeOff(s, false, 0);
    s.vy += 0.4;
    while (s.airborne) stepSkier(s, noInput(), terrain, t, DT);
    expect(s.airTime).toBeLessThan(0.2);
    expect(s.turnIn).toBeGreaterThan(before * 0.3);
  });
  it('upside down is always a crash', () => {
    const terrain = planeTerrain(17), t = tun(), s = createSkierState(terrain, 0, 0, 12);
    takeOff(s, false, 0);
    s.qx = 1; s.qw = 0; s.uy = -1; s.y += 0.5;
    stepSkier(s, noInput(), terrain, t, DT);
    expect(s.crashed).toBe(true);
  });
});

describe('whole tricks on the medium kicker', () => {
  /** How long (seconds) the window of clean release times is. */
  function window(/** @type {any} */ input, /** @type {string} */ name) {
    let clean = 0;
    for (let turned = 60; turned <= 400; turned += 10) {
      const r = kick({ speed: 13, air: (_, d) => (d < turned ? input : {}) });
      if (r.event?.name === name && (r.grade === 'Perfect' || r.grade === 'Good')) clean++;
    }
    return clean * 10;
  }
  it('a 360 by holding one pole, with plenty of room to let go', () => {
    expect(window({ lHeld: 1 }, '360')).toBeGreaterThan(70);
  });
  it('a backflip and a front flip', () => {
    expect(window({ ...both, ly: 1, ry: 1 }, 'Backflip')).toBeGreaterThan(70);
    expect(window({ ...both, ly: -1, ry: -1 }, 'Frontflip')).toBeGreaterThan(70);
  });
  it('a roll, a rodeo and a misty', () => {
    expect(window({ ...both, ly: 1, ry: -1 }, 'Roll')).toBeGreaterThan(70);
    expect(window({ ...both, lx: -1, ry: 1 }, 'Rodeo 360')).toBeGreaterThan(70);
    expect(window({ ...both, lx: -1, ry: -1 }, 'Misty 360')).toBeGreaterThan(70);
  });
  it('never letting go over-rotates into a crash, and letting go too soon does too', () => {
    const flip = { ...both, ly: 1, ry: 1 };
    expect(kick({ kicker: 'small', speed: 10, air: () => flip }).grade).toBe('Crash');
    expect(kick({ speed: 13, air: (_, d) => (d < 140 ? flip : {}) }).grade).toBe('Crash');
  });
  it('a straight jump lands clean at any speed', () => {
    for (const kicker of ['small', 'medium', 'large']) for (const speed of [6, 10, 14, 18, 22]) {
      expect(['Perfect', 'Good']).toContain(kick({ kicker, speed }).grade);
    }
  });
  it('grabs are named and scored once held long enough, on top of the trick', () => {
    const wide = { ...both, lx: -1, rx: 1 }, shut = { ...both, lx: 1, rx: -1 };
    expect(kick({ air: () => wide }).event).toMatchObject({ name: 'Wingspan', points: expect.any(Number) });
    expect(kick({ air: () => shut }).event?.name).toBe('Cannonball');
    expect(kick({ air: (s) => (s.airTime < 0.1 ? wide : {}) }).event?.name).toBe('');
    const mixed = kick({ speed: 16, air: (s, d) => (d < 200 ? { rHeld: 1, rx: 1 } : s.airTime < 1.2 ? wide : {}) });
    expect(mixed.event?.name).toMatch(/^\d+ \+ Wingspan$/);
    expect(mixed.event?.points).toBeGreaterThan(20);
  });
});

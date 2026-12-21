import { describe, it, expect } from 'vitest';
import { tuningDefaults } from '../src/config/tuning.js';
import { createTerrainShape, planeTerrain } from '../src/world/terrain-shape.js';
import { createSkierState, stepSkier, noInput } from '../src/skier/physics.js';
import { lipAhead, lipTiming, lateTiming, popSpeed, isJumpPair } from '../src/skier/jump.js';

const DT = 1 / 120;
const tun = () => /** @type {typeof tuningDefaults} */ (JSON.parse(JSON.stringify(tuningDefaults)));
const t0 = tun();
const shape = createTerrainShape(t0.slope, t0.jumps);
const small = shape.kickers[0];
/** Both thumbs held, one up and one down: a roll. */
const ROLL = { lHeld: 1, rHeld: 1, ly: 1, ry: -1 };

/**
 * Rides straight down from `startS` until well past the small kicker.
 * @param {number | null} jumpBefore jump when this many metres before the lip (null = never)
 * @param {Partial<import('../src/skier/physics.js').SkierInput>} [airInput] controls held while flying
 */
function rideSmall(jumpBefore, airInput = {}, t = tun()) {
  const s = createSkierState(shape, small.x, -5, 0);
  const input = noInput();
  let jumped = false;
  /** @type {{ grade: string, airTime: number, s: number } | null} */
  let landing = null;
  let takeoffS = NaN;
  for (let i = 0; i < 120 * 60 && !landing; i++) {
    Object.assign(input, noInput(), s.airborne ? airInput : {});
    const toLip = small.lip + s.z;
    if (jumpBefore !== null && !jumped && !s.airborne && toLip <= jumpBefore) { input.jump = 1; jumped = true; }
    const was = s.airborne;
    stepSkier(s, input, shape, t, DT);
    if (!was && s.airborne && Number.isNaN(takeoffS)) takeoffS = -s.z;
    if (s.landed) landing = { ...s.landed, s: -s.z };
  }
  return { landing, takeoffS, state: s };
}

describe('lips', () => {
  it('finds the small kicker lip ahead', () => {
    const d = lipAhead(shape, small.x, -(small.lip - 10), 0, -1, 20, t0.air.lipBreakDeg);
    expect(d).toBeGreaterThan(9);
    expect(d).toBeLessThan(10.5);
  });

  it('finds no lip on a plain slope, or looking the wrong way', () => {
    expect(lipAhead(planeTerrain(20), 0, 0, 0, -1, 30, t0.air.lipBreakDeg)).toBe(-1);
    expect(lipAhead(shape, small.x, -(small.lip - 10), 0, 1, 8, t0.air.lipBreakDeg)).toBe(-1);
  });

  it('pops harder the closer the jump is to the lip', () => {
    const a = t0.air;
    expect(lipTiming(0, 15, a.lipWindow)).toBe(1);
    expect(lipTiming(15 * a.lipWindow / 2, 15, a.lipWindow)).toBeCloseTo(0.5);
    expect(lipTiming(15 * a.lipWindow * 2, 15, a.lipWindow)).toBe(0);
    expect(lipTiming(-1, 15, a.lipWindow)).toBe(0);
    expect(lateTiming(0, a.lateWindow)).toBe(1);
    expect(lateTiming(a.lateWindow, a.lateWindow)).toBe(0);
    expect(popSpeed(1, a)).toBeCloseTo(a.popSpeed + a.lipPopSpeed);
    expect(popSpeed(0, a)).toBeCloseTo(a.popSpeed);
  });
});

describe('two-thumb jump timing', () => {
  it('pairs presses on both sides close together', () => {
    expect(isJumpPair(1.05, 1, 0.12)).toBe(true);
    expect(isJumpPair(1, 1, 0.12)).toBe(true);
    expect(isJumpPair(1.2, 1, 0.12)).toBe(false);
    expect(isJumpPair(1, -Infinity, 0.12)).toBe(false);
  });
});

describe('airtime', () => {
  it('a jump on flat snow flies about 2 × pop / gravity seconds and lands Perfect', () => {
    const t = tun();
    const flat = planeTerrain(0);
    const s = createSkierState(flat, 0, 0, 0);
    stepSkier(s, { ...noInput(), jump: 1 }, flat, t, DT);
    expect(s.airborne).toBe(true);
    let landed = null;
    for (let i = 0; i < 600 && !landed; i++) {
      stepSkier(s, noInput(), flat, t, DT);
      landed = s.landed;
    }
    expect(landed?.airTime).toBeCloseTo((2 * t.air.popSpeed) / t.physics.gravity, 1);
    expect(landed?.grade).toBe('Perfect');
  });

  it('never leaves a plain slope, even turning hard', () => {
    const t = tun();
    const plane = planeTerrain(25);
    const s = createSkierState(plane, 0, 0, 5);
    for (let i = 0; i < 120 * 20; i++) {
      stepSkier(s, { ...noInput(), steer: Math.sin(i / 90) }, plane, t, DT);
      expect(s.airborne).toBe(false);
    }
  });

  it('flies off a kicker lip on its own', () => {
    const r = rideSmall(null);
    expect(r.takeoffS).toBeGreaterThan(small.lip - 1);
    expect(r.takeoffS).toBeLessThan(small.lip + 1);
    expect(r.landing).not.toBeNull();
  });

  it('jumping right at the lip goes noticeably farther than not jumping or jumping early', () => {
    const none = rideSmall(null).landing;
    const lip = rideSmall(0.3).landing;
    const early = rideSmall(small.length).landing;
    expect(lip && none && early).toBeTruthy();
    if (!lip || !none || !early) return;
    expect(lip.airTime).toBeGreaterThan(none.airTime * 1.5);
    expect(lip.s).toBeGreaterThan(none.s + 5);
    expect(lip.s).toBeGreaterThan(early.s);
  });

  it('a straight landing is clean; rolling half way in the air crashes', () => {
    const straight = rideSmall(0.3);
    expect(straight.landing?.grade).toBe('Perfect');
    const twisted = rideSmall(0.3, ROLL);
    expect(twisted.landing?.grade).toBe('Crash');
    expect(twisted.state.fallTimer).toBeGreaterThan(0);
    expect(twisted.state.crashed).toBe(true);
  });

  it('gets back up after a crash tumble', () => {
    const t = tun();
    const r = rideSmall(0.3, ROLL, t);
    const s = r.state;
    for (let i = 0; i < 120 * (t.landing.crashDuration + 0.5); i++) stepSkier(s, noInput(), shape, t, DT);
    expect(s.fallTimer).toBe(0);
    expect(s.crashed).toBe(false);
  });

  it('cannot jump while lying in the snow', () => {
    const t = tun();
    const flat = planeTerrain(0);
    const s = createSkierState(flat, 0, 0, 0);
    s.fallTimer = 1;
    stepSkier(s, { ...noInput(), jump: 1 }, flat, t, DT);
    expect(s.airborne).toBe(false);
  });
});

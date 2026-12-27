import { describe, it, expect } from 'vitest';
import { tuningDefaults } from '../src/config/tuning.js';
import { createTerrainShape } from '../src/world/terrain-shape.js';
import { createSkierState } from '../src/motion/state.js';
import { stepSkier } from '../src/motion/step.js';
import { noInput } from '../src/motion/input.js';
import { readAir } from '../src/tricks/air-gestures.js';
import { countSpin, countTurns, nameSegment, tricksFrom, comboName } from '../src/tricks/naming.js';
import { scoreJump, trickPoints, comboMultiplier } from '../src/tricks/scoring.js';
import { createTrickTracker } from '../src/tricks/tracker.js';
import * as Q from '../src/tricks/quat.js';

const DT = 1 / 120;
const tun = () => /** @type {typeof tuningDefaults} */ (JSON.parse(JSON.stringify(tuningDefaults)));
const T = tun();
const k = T.tricks;

/** @param {Partial<import('../src/tricks/air-gestures.js').AirInput>} i */
const air = (i) => readAir({ lHeld: 0, rHeld: 0, lx: 0, ly: 0, rx: 0, ry: 0, ...i }, T.rotate);
const both = { lHeld: 1, rHeld: 1 };

describe('air gestures', () => {
  it('flips, rolls and spins', () => {
    expect(air({ ...both, ly: 1, ry: 1 })).toMatchObject({ cls: 'flip', pitch: 1 });
    expect(air({ ...both, ly: -1, ry: -1 })).toMatchObject({ cls: 'flip', pitch: -1 });
    expect(air({ ...both, ly: 1, ry: -1 }).cls).toBe('roll');
    expect(air({ ...both, lx: 1, rx: 1 })).toMatchObject({ cls: 'spin', yaw: 2 });
    expect(air({ rHeld: 1, rx: -1 })).toMatchObject({ cls: 'spin', yaw: -1 });
    expect(air({ lHeld: 1 }).cls).toBe('spin'); // just holding one pole spins that way
    expect(air({ lHeld: 1 }).yaw).toBeLessThan(0);
    expect(air({ rHeld: 1 }).yaw).toBeGreaterThan(0);
  });
  it('mixes: cork, rodeo, misty and off-axis', () => {
    expect(air({ ...both, lx: 1, rx: 1, ly: 0.6 }).cls).toBe('cork');
    expect(air({ ...both, lx: -1, ry: 1 }).cls).toBe('rodeo');
    expect(air({ ...both, lx: -1, ry: -1 }).cls).toBe('misty');
    expect(air({ ...both, ly: 1, ry: 1, lx: 0.5, rx: 0.5 }).cls).toBe('offaxis');
  });
  it('long jump, align, shifty and flip style', () => {
    expect(air({ ...both, lx: -1, rx: 1 })).toMatchObject({ cls: 'stretch', spread: 1 });
    expect(air({ ...both, lx: 1, rx: -1 }).cls).toBe('shorten');
    expect(air({ ...both }).cls).toBe('align');
    expect(air({ lHeld: 1, ly: -1 }).cls).toBe('shifty');
    expect(air({ ...both, ly: 1, ry: 1, lx: -0.5, rx: 0.5 }).style).toBe('layout');
    expect(air({ ...both, ly: 1, ry: 1, lx: 0.5, rx: -0.5 }).style).toBe('tuck');
    expect(air({}).cls).toBe('none');
  });
});

describe('counting and names', () => {
  it('counts spins in 180° steps and flips in whole turns', () => {
    expect(countSpin(170, 40)).toBe(180);
    expect(countSpin(-530, 40)).toBe(540);
    expect(countSpin(130, 40)).toBe(0);
    expect(countTurns(330, 70)).toBe(1);
    expect(countTurns(700, 70)).toBe(2);
    expect(countTurns(250, 70)).toBe(0);
  });
  /** @param {any} cls @param {number} yaw @param {number} pitch @param {number} [roll] */
  const seg = (cls, yaw, pitch, roll = 0) => ({ cls, yaw, pitch, roll, time: 1, layout: 0 });
  it('names tricks', () => {
    expect(nameSegment(seg('flip', 0, 350), k)?.name).toBe('Backflip');
    expect(nameSegment(seg('flip', 0, -720), k)?.name).toBe('Double Frontflip');
    expect(nameSegment(seg('spin', 540, 0), k)?.name).toBe('540');
    expect(nameSegment(seg('cork', 720, 200), k)?.name).toBe('Cork 720');
    expect(nameSegment(seg('rodeo', 540, 300), k)?.name).toBe('Rodeo 540');
    expect(nameSegment(seg('misty', 360, -300), k)?.name).toBe('Misty 360');
    expect(nameSegment(seg('offaxis', 90, 360), k)?.name).toBe('Off-axis Backflip');
    expect(nameSegment(seg('roll', 0, 0, 360), k)?.name).toBe('Roll');
    expect(nameSegment(seg('spin', 100, 0), k)).toBeNull();
    expect(nameSegment({ ...seg('flip', 0, 360), layout: 1 }, k)?.name).toBe('Layout Backflip');
  });
  it('merges the same gesture repeated, and joins different tricks', () => {
    const tricks = tricksFrom([seg('spin', 200, 0), seg('spin', 340, 0), seg('flip', 0, 360)], k);
    expect(tricks.map((t) => t.name)).toEqual(['540', 'Backflip']);
    expect(comboName(tricks, true)).toBe('Switch 540 + Backflip');
  });
});

describe('scoring', () => {
  const p = T.scoring;
  const t540 = { name: '540', spin: 540, flips: 0, rolls: 0, kind: 'spin', layout: false };
  const back = { name: 'Backflip', spin: 0, flips: 1, rolls: 0, kind: 'flip', layout: false };
  it('adds ×0.5 for each extra different trick', () => {
    expect(comboMultiplier(1, p)).toBe(1);
    expect(comboMultiplier(3, p)).toBe(2);
    const one = scoreJump({ tricks: [t540], chain: [], lastJump: [], switchTakeoff: false, grade: 'Good', p });
    const two = scoreJump({ tricks: [t540, back], chain: [], lastJump: [], switchTakeoff: false, grade: 'Good', p });
    expect(one.points).toBe(Math.round(trickPoints(t540, p)));
    expect(two.points).toBe(Math.round((trickPoints(t540, p) + trickPoints(back, p)) * 1.5));
  });
  it('repeats score half, switch scores more, crashes score nothing', () => {
    const base = scoreJump({ tricks: [back], chain: [], lastJump: [], switchTakeoff: false, grade: 'Good', p }).points;
    expect(scoreJump({ tricks: [back], chain: [], lastJump: ['Backflip'], switchTakeoff: false, grade: 'Good', p }).points).toBe(Math.round(base * p.repeatFactor));
    expect(scoreJump({ tricks: [back], chain: [], lastJump: [], switchTakeoff: true, grade: 'Good', p }).points).toBe(Math.round(base * p.switchBonus));
    expect(scoreJump({ tricks: [back], chain: [], lastJump: [], switchTakeoff: false, grade: 'Crash', p }).points).toBe(0);
  });
  it('a press chain grows the multiplier', () => {
    const r = scoreJump({ tricks: [back], chain: ['540', 'Cork 720'], lastJump: [], switchTakeoff: false, grade: 'Good', p });
    expect(r.multiplier).toBe(2);
  });
});

describe('quaternions', () => {
  it('builds orientations that point where asked', () => {
    const q = Q.fromHeadingUp(0.7, { x: 0, y: 1, z: 0 });
    const f = Q.forwardOf(q);
    expect(f.x).toBeCloseTo(Math.sin(0.7));
    expect(f.z).toBeCloseTo(-Math.cos(0.7));
    expect(Q.upOf(q).y).toBeCloseTo(1);
  });
  it('a full backflip turn comes back upright', () => {
    let q = Q.identity();
    for (let i = 0; i < 120; i++) q = Q.spinBody(q, { x: 2 * Math.PI, y: 0, z: 0 }, DT);
    expect(Q.upOf(q).y).toBeCloseTo(1, 3);
    // Half way the skier is upside down.
    q = Q.spinBody(Q.identity(), { x: Math.PI, y: 0, z: 0 }, 1);
    expect(Q.upOf(q).y).toBeCloseTo(-1, 3);
  });
});

// Full physics: ride off the large kicker doing a trick, then let go.
const shape = createTerrainShape(T.slope, T.jumps);
const large = /** @type {import('../src/world/kickers.js').Kicker} */ (shape.kickers.find((kk) => kk.name === 'large'));

/**
 * @param {(s: import('../src/motion/state.js').SkierState, turned: number) => Partial<import('../src/motion/input.js').SkierInput>} control
 *   thumbs in the air, given how far (degrees) the skier has turned so far
 * @param {number} [after] seconds to keep riding after landing, with `ground` input
 * @param {Partial<import('../src/motion/input.js').SkierInput>} [ground]
 */
function ride(control, after = 0, ground = {}) {
  const t = tun();
  const s = createSkierState(shape, large.x, -(large.lip - 40), 14);
  const tracker = createTrickTracker(t);
  const input = noInput();
  /** @type {import('../src/tricks/tracker.js').TrickEvent | null} */
  let event = null;
  let turned = 0;
  let jumped = false;
  let landedAt = -1;
  for (let i = 0; i < 120 * 20; i++) {
    Object.assign(input, noInput());
    if (s.airborne) Object.assign(input, control(s, turned));
    else if (landedAt >= 0) Object.assign(input, ground);
    if (!jumped && !s.airborne && large.lip + s.z <= 1) { input.jump = 1; jumped = true; }
    stepSkier(s, input, shape, t, DT);
    turned += Math.hypot(s.wx, s.wy, s.wz) * DT * 180 / Math.PI;
    const ev = tracker.step(s, DT);
    if (ev) { event = ev; landedAt = i; }
    if (landedAt >= 0 && i - landedAt > after * 120) break;
  }
  return { event, s };
}

describe('tricks in the air', () => {
  it('a straight jump has no tricks', () => {
    const { event } = ride(() => ({}));
    expect(event?.grade).toBe('Perfect');
    expect(event?.name).toBe('');
  });
  it('holding both up for one turn lands a Backflip', () => {
    const { event, s } = ride((_, turned) => (turned < 300 ? { ...both, ly: 1, ry: 1 } : {}));
    expect(event?.name).toBe('Backflip');
    expect(['Perfect', 'Good']).toContain(event?.grade);
    expect(event?.points).toBeGreaterThan(0);
    expect(s.switch).toBe(false);
  });
  it('a 360 lands forwards, a 180 lands switch and pulling down switches back', () => {
    const r360 = ride((_, turned) => (turned < 320 ? { ...both, lx: 1, rx: 1 } : {}));
    expect(r360.event?.name).toBe('360');
    expect(r360.s.switch).toBe(false);
    const r180 = ride((_, turned) => (turned < 150 ? { rHeld: 1, rx: 1 } : {}), 0.3);
    expect(r180.event?.name).toBe('180');
    expect(r180.s.switch).toBe(true);
    const back = ride((_, turned) => (turned < 150 ? { rHeld: 1, rx: 1 } : {}), 0.3, { brake: 1 });
    expect(back.s.switch).toBe(false);
  });
  it('letting go half way through a flip crashes', () => {
    const { event } = ride((_, turned) => (turned < 170 ? { ...both, ly: 1, ry: 1 } : {}));
    expect(event?.grade).toBe('Crash');
  });
  it('long jump flies farther with arms out than arms in', () => {
    const far = ride(() => ({ ...both, lx: -1, rx: 1 }));
    const near = ride(() => ({ ...both, lx: 1, rx: -1 }));
    expect(far.event?.airTime).toBeGreaterThan((near.event?.airTime ?? 0) + 0.2);
  });
  it('holding both up when landing starts a press', () => {
    const hold = { ...both, ly: 0.8, ry: 0.8 };
    const { s, event } = ride((st) => (st.y - shape.heightAt(st.x, st.z) < 0.6 && st.vy < 0 ? hold : {}), 0.1, hold);
    expect(event?.grade).not.toBe('Crash');
    expect(s.press).toBeGreaterThan(0);
  });
});

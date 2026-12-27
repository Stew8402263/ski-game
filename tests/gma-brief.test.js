// The promises in the movement brief, tested end to end on the shared core:
// which turns keep speed, stopping, pushing, landings, and the same result at
// any frame rate. (Finer tests for each part sit in snow, air and touch tests.)
import { describe, it, expect } from 'vitest';
import { tuningDefaults as t } from '../src/config/tuning.js';
import { createSkierState } from '../src/motion/state.js';
import { noInput } from '../src/motion/input.js';
import { stepSkier } from '../src/motion/step.js';
import { setOrientation, leaveSnow } from '../src/motion/air/flight.js';
import { fromHeadingUp } from '../src/tricks/quat.js';
import { DEG } from '../src/motion/vec.js';

const DT = 1 / 120;

/** An even slope falling toward −z. @param {number} deg @returns {import('../src/motion/state.js').Terrain} */
function slope(deg) {
  const g = Math.tan(deg * DEG);
  const l = Math.hypot(1, g);
  return {
    heightAt: (_x, z) => z * g,
    normalAt: (_x, _z, out) => { out.x = 0; out.y = 1 / l; out.z = -g / l; return out; },
    trees: [], rails: [],
  };
}

/** Skis for a while with one fixed way of using the poles. @param {any} s @param {any} land @param {number} seconds @param {(i: number, input: ReturnType<typeof noInput>) => void} play */
function ski(s, land, seconds, play) {
  for (let i = 0; i < seconds / DT; i++) {
    const input = noInput();
    play(i * DT, input);
    stepSkier(s, input, land, t, DT);
  }
  return s;
}

describe('turns', () => {
  /** Linked turns, one second a side; returns the speed at the end. @param {'none' | 'sharp' | 'drift'} kind */
  const linked = (kind) => ski(createSkierState(slope(14), 0, 0, 15), slope(14), 6, (time, input) => {
    input.turn = Math.floor(time) % 2 ? 1 : -1;
    if (kind !== 'none') input[kind] = input.turn;
  }).speed;

  it('carving keeps more speed than a sharp turn, and a sharp turn more than a drift', () => {
    const carve = linked('none'), sharp = linked('sharp'), drift = linked('drift');
    expect(carve).toBeGreaterThan(sharp + 1);
    expect(sharp).toBeGreaterThan(drift + 1);
  });

  it('turning across the hill slows the skier', () => {
    const land = slope(14);
    const straight = ski(createSkierState(land, 0, 0, 15), land, 4, () => {});
    // Turn until pointing across the hill, then let go and glide.
    const across = createSkierState(land, 0, 0, 15);
    ski(across, land, 4, (_time, input) => { if (Math.abs(across.heading) < 80 * DEG) input.turn = 1; });
    expect(across.speed).toBeLessThan(straight.speed - 4);
  });
});

describe('stopping and pushing', () => {
  it.each([8, 16, 26, 34])('holding the brake reaches a full stop on a %i degree slope, and stays there', (deg) => {
    const land = slope(deg);
    const s = ski(createSkierState(land, 0, 0, 15), land, 9, (_time, input) => { input.brake = 1; });
    expect(s.speed).toBeLessThan(0.02);
    const at = { x: s.x, z: s.z };
    ski(s, land, 3, (_time, input) => { input.brake = 1; });
    expect(Math.hypot(s.x - at.x, s.z - at.z)).toBeLessThan(0.05);
  });

  it('pushing helps from a standstill and does nothing at high speed', () => {
    const land = slope(2);
    const push = (/** @type {number} */ speed, /** @type {number} */ strength) => ski(createSkierState(land, 0, 0, speed), land, 2,
      (time, input) => { if (Math.round(time / DT) % 45 === 0) input.push = strength; }).speed;
    expect(push(0, 1)).toBeGreaterThan(push(0, 0) + 2);
    expect(push(22, 1)).toBeCloseTo(push(22, 0), 6);
  });
});

describe('landings', () => {
  /** Comes down on a slope with the skis turned by some angle. @param {number} yaw degrees */
  function land(yaw) {
    const ground = slope(22);
    const s = createSkierState(ground, 0, 0, 14);
    s.airborne = true; s.airTime = 1.2; s.popUsed = true; s.tricked = true;
    s.y += 0.6; s.vy -= 2;
    setOrientation(s, fromHeadingUp(yaw * DEG, { x: s.nx, y: s.ny, z: s.nz }));
    /** @type {any} */
    let ev = null;
    ski(s, ground, 1, () => { if (s.landed && !ev) ev = { ...s.landed }; });
    return { s, grade: ev?.grade, crashed: s.crashed || s.fallTimer > 0 };
  }
  it('forwards and backwards (switch) are both clean', () => {
    const fwd = land(0), back = land(180);
    for (const l of [fwd, back]) { expect(['Perfect', 'Good']).toContain(l.grade); expect(l.crashed).toBe(false); }
    expect(fwd.s.switch).toBe(false);
    expect(back.s.switch).toBe(true);
    expect(back.s.speed).toBeCloseTo(fwd.s.speed, 1); // no penalty for switch
  });
  it('riding off something without asking for a trick never crashes, even tipped over and turning', () => {
    const ground = slope(22);
    for (const [yaw, roll] of [[60, 0], [0, 65], [-50, -60]]) {
      const s = createSkierState(ground, 0, 0, 14);
      s.y += 1.5; s.vy += 1;
      s.heading = yaw * DEG; s.turnRate = 1.5;
      s.ux = Math.sin(roll * DEG); s.uy = Math.cos(roll * DEG); s.uz = 0;
      leaveSnow(s);
      let crashed = false;
      ski(s, ground, 2.5, () => { crashed ||= s.crashed; });
      expect(crashed, `${yaw} ${roll}`).toBe(false);
      expect(s.airborne).toBe(false);
    }
  });
  it.each([90, -90])('sideways (%i) is not', (yaw) => {
    expect(['Perfect', 'Good']).not.toContain(land(yaw).grade);
    expect(land(yaw).crashed).toBe(true);
  });
});

// Crashes: a real tumble that always ends, on the snow, on the skis.
import { describe, it, expect } from 'vitest';
import { planeTerrain, createTerrainShape } from '../src/world/terrain-shape.js';
import { createSkierState } from '../src/motion/state.js';
import { stepSkier } from '../src/motion/step.js';
import { startCrash } from '../src/motion/crash.js';
import { takeOff } from '../src/motion/air/flight.js';
import { noInput } from '../src/motion/input.js';
import { DT, tun, shape } from './air-kit.js';

const t = tun();
/** @typedef {import('../src/motion/state.js').SkierState} SkierState */

/** Runs a crash to its end, checking every step. @param {SkierState} s @param {any} terrain */
function tumble(s, terrain) {
  let steps = 0, turned = 0, low = Infinity, z = s.z, far = 0;
  while (s.crashed) {
    stepSkier(s, noInput(), terrain, t, DT);
    steps++;
    if (steps > 120 * 12) throw new Error('never got up');
    for (const v of [s.x, s.y, s.z, s.vx, s.vy, s.vz, s.qx, s.qw, s.heading]) if (!Number.isFinite(v)) throw new Error('not a number');
    turned += Math.hypot(s.wx, s.wy, s.wz) * DT;
    low = Math.min(low, s.y - terrain.heightAt(s.x, s.z));
    far = z - s.z;
  }
  return { time: steps * DT, turned, low, far };
}

/** @param {any} terrain @param {number} speed */
function crashed(terrain, speed, heading = 0) {
  const s = createSkierState(terrain, 0, 0, speed);
  s.heading = heading;
  startCrash(s, 'impact', speed / 2, terrain, t);
  return s;
}

describe('a crash', () => {
  it('always ends in time, on the snow and upright, on any slope at any speed', () => {
    for (const slope of [0, 5, 17, 28, 38, 50]) {
      const terrain = planeTerrain(slope);
      for (const speed of [0, 2, 8, 16, 28]) {
        for (const heading of [0, 1.5, -2.5]) {
          const s = crashed(terrain, speed, heading);
          const r = tumble(s, terrain);
          expect(r.time).toBeLessThanOrEqual(t.fall.maxTime + 0.05);
          expect(r.low).toBeGreaterThan(-0.01);
          expect(s).toMatchObject({ crashed: false, airborne: false, skisOff: false, fallTimer: 0, rail: -1, switch: false });
          expect(s.y).toBeCloseTo(terrain.heightAt(s.x, s.z), 6);
          expect(s.ux * s.nx + s.uy * s.ny + s.uz * s.nz).toBeGreaterThan(0.999);
          // Never facing back up the hill, and across it where it's steep.
          if (slope > 5) expect(Math.abs(s.heading)).toBeLessThan(65 * Math.PI / 180);
          if (slope >= 38) expect(Math.abs(s.heading)).toBeGreaterThan(40 * Math.PI / 180);
        }
      }
    }
  });
  it('carries momentum: faster crashes slide and tumble farther, and downhill farther than on the flat', () => {
    const run = (/** @type {number} */ slope, /** @type {number} */ speed) => { const p = planeTerrain(slope); return tumble(crashed(p, speed), p); };
    expect(run(17, 18).far).toBeGreaterThan(run(17, 9).far + 4);
    expect(run(17, 18).turned).toBeGreaterThan(run(17, 9).turned);
    expect(run(28, 14).far).toBeGreaterThan(run(5, 14).far + 2);
    expect(run(17, 16).turned).toBeGreaterThan(Math.PI * 2);
  });
  it('skis come off only in big ones', () => {
    expect(crashed(planeTerrain(17), 18).skisOff).toBe(true);
    expect(crashed(planeTerrain(17), 6).skisOff).toBe(false);
  });
  it('gravity pulls it down: thrown in the air it comes down and bounces', () => {
    const terrain = planeTerrain(20), s = createSkierState(terrain, 0, 0, 12);
    takeOff(s, false, 0);
    s.y += 6; s.vy = 3; s.wx = 5;
    startCrash(s, 'tree', 12, terrain, t);
    let falling = 0, up = 0;
    for (let i = 0; i < 300; i++) { stepSkier(s, noInput(), terrain, t, DT); const out = s.vx * s.nx + s.vy * s.ny + s.vz * s.nz; if (out < -5) falling++; else if (falling && out > 1) up++; }
    expect(falling).toBeGreaterThan(5);
    expect(up).toBeGreaterThan(0);
    tumble(s, terrain);
  });
  it('trees stop it, and you get up clear of them', () => {
    const plane = planeTerrain(20), tree = { x: 0.1, z: -5, top: plane.heightAt(0, -5) + 6, height: 6, radius: 1.2, trunk: 0.35 };
    const terrain = { ...plane, trees: [tree] };
    const s = crashed(terrain, 14);
    const free = tumble(crashed(plane, 14), plane), hit = tumble(s, terrain);
    expect(hit.far).toBeLessThan(free.far);
    expect(Math.hypot(s.x - tree.x, s.z - tree.z)).toBeGreaterThan(tree.trunk + 0.5);
    // The way ahead is clear of the trunk.
    const dx = tree.x - s.x, dz = tree.z - s.z, ahead = dx * Math.sin(s.heading) - dz * Math.cos(s.heading);
    if (ahead > 0) expect(Math.abs(dx * -Math.cos(s.heading) - dz * Math.sin(s.heading))).toBeGreaterThan(tree.trunk);
  });
  it('gets up all over the test slope, bumps and jumps included, and can ski off', () => {
    const rough = createTerrainShape({ ...t.slope, mogulHeight: 1.2 }, t.jumps);
    for (const terrain of [shape, rough]) {
      for (let i = 0; i < 60; i++) {
        const s = createSkierState(terrain, ((i * 7.3) % 40) - 20, -20 - ((i * 53.7) % 900), 4 + ((i * 3.1) % 18));
        startCrash(s, 'impact', 8, terrain, t);
        const r = tumble(s, terrain);
        expect(r.low).toBeGreaterThan(-0.01);
        // Hands off for two seconds: no crashing again.
        for (let k = 0; k < 240; k++) { stepSkier(s, noInput(), terrain, t, DT); expect(s.crashed).toBe(false); }
      }
    }
  });
  it('the body never jumps from one pose to another', () => {
    const terrain = planeTerrain(25), s = crashed(terrain, 16);
    let q = [s.qx, s.qy, s.qz, s.qw], worst = 0;
    while (s.crashed) {
      stepSkier(s, noInput(), terrain, t, DT);
      const now = [s.qx, s.qy, s.qz, s.qw];
      worst = Math.max(worst, 2 * Math.acos(Math.min(1, Math.abs(now.reduce((a, v, i) => a + v * q[i], 0)))));
      q = now;
    }
    expect(worst).toBeLessThan(0.2);
  });
});

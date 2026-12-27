// Hitting things on the snow: light touches slow and steer you round, only
// hard straight hits crash, and nobody is ever left stuck.
import { describe, it, expect } from 'vitest';
import { hitObstacles } from '../src/motion/snow/obstacles.js';
import { tuningDefaults as T } from '../src/config/tuning.js';
import { DEG, DT, ski, skier, slope } from './snow-kit.js';

/** @typedef {import('../src/motion/state.js').Tree} Tree */
const DOWN = Math.tan(17 * DEG);
/** A post on the 17° hill. @param {number} x @param {number} s metres downhill @param {number} r @returns {Tree} */
const post = (x, s, r) => ({ x, z: -s, top: -s * DOWN + 8, height: 8, radius: r, trunk: r });
/** @param {Tree[]} trees */
const wood = (...trees) => ({ ...slope(17), trees });
const inside = (/** @type {{ x: number, z: number }} */ s, /** @type {Tree[]} */ trees) => trees.some((t) => Math.hypot(s.x - t.x, s.z - t.z) < (t.trunk ?? 0) - 1e-6);

describe('a light touch', () => {
  it('straight on, slows you, turns you aside and lets you ski on', () => {
    const w = wood(post(0, 6, 0.5)), s = skier(w, { x: 0.05, speed: 3 });
    let bump = 0;
    ski(s, w, 5, {}, () => { bump = Math.max(bump, s.bump); expect(inside(s, w.trees)).toBe(false); expect(s.crash).toBe(null); });
    expect(bump).toBeGreaterThan(2);
    expect(-s.z).toBeGreaterThan(8);
    expect(s.speed).toBeGreaterThan(2);
  });
  it('a glancing blow at speed deflects you with some speed lost, and never crashes', () => {
    const w = wood(post(0.6, 12, 0.7)), s = skier(w, { x: 0.02, speed: 18 });
    let before = 0, after = 0;
    ski(s, w, 1.5, {}, () => { if (s.bump && !after) after = Math.hypot(s.vx, s.vy, s.vz); else if (!after) before = s.speed; expect(s.crash).toBe(null); });
    expect(after).toBeGreaterThan(before * 0.4);
    expect(after).toBeLessThan(before - 1);
    expect(s.x).toBeLessThan(-0.1); // off to the open side
    expect(-s.z).toBeGreaterThan(14);
  });
  it('the harder and straighter the hit, the more it costs', () => {
    const keep = (/** @type {number} */ speed, /** @type {number} */ x) => {
      const w = wood(post(0, 0, 1)), s = skier(w, { x, z: 1, speed });
      while (!s.bump && s.z > -1) ski(s, w, DT);
      return Math.hypot(s.vx, s.vy, s.vz) / speed;
    };
    expect(keep(9, 0.9)).toBeGreaterThan(keep(9, 0.6));
    expect(keep(9, 0.6)).toBeGreaterThan(keep(9, 0.2));
    expect(keep(4, 0.1)).toBeLessThan(0.7);
    for (let x = 0; x < 1; x += 0.1) expect(keep(12, x)).toBeLessThan(1.04); // (the hill adds a little on the way in)
  });
});

describe('a hard hit', () => {
  it('crashes only when it is fast and fairly straight on', () => {
    const hit = (/** @type {number} */ speed, /** @type {number} */ x) => {
      const w = wood(post(0, 6, 1)), s = skier(w, { x, speed });
      let cause = '';
      ski(s, w, 1.5, {}, () => { if (s.crash && !cause) cause = s.crash.cause; });
      return cause;
    };
    expect(hit(16, 0.1)).toBe('tree');
    expect(hit(16, 0.9)).toBe('');
    expect(hit(T.bump.crashSpeed - 3, 0)).toBe('');
  });
  it('works for a flying hit too: deflected when light, crashed when hard', () => {
    const w = wood(post(0, 1, 0.5));
    for (const [speed, crashes] of /** @type {[number, boolean][]} */ ([[5, false], [18, true]])) {
      const s = skier(w, { x: 0.1, z: -0.7, speed });
      s.airborne = true; s.y += 2; s.vy = -1;
      expect(hitObstacles(s, w, T)).toBe(crashes);
      expect(inside(s, w.trees)).toBe(false);
      if (!crashes) { expect(s.airborne).toBe(true); expect(s.vy).toBe(-1); expect(s.vz).toBeGreaterThanOrEqual(-1); expect(s.vx).toBeGreaterThan(0); }
    }
    const over = skier(w, { x: 0.1, z: -0.7, speed: 18 });
    over.airborne = true; over.y += 7;
    expect(hitObstacles(over, w, T)).toBe(false);
  });
});

describe('never pinned', () => {
  // A person's way out: turn towards downhill, push when slow.
  const escape = (/** @type {number} */ time, /** @type {any} */ s) => {
    const off = Math.atan2(Math.sin(-s.heading), Math.cos(s.heading));
    return { turn: Math.abs(off) > 0.1 ? Math.sign(off) : 0, push: s.speed < 4 && Math.round(time * 120) % 48 === 0 ? 1 : 0 };
  };
  it('slides round one thing from every side, hands off or steering', () => {
    for (const r of [0.4, 1.5, 5]) {
      for (let x = -r; x <= r; x += r / 4) {
        const w = wood(post(0, r + 3, r));
        for (const press of [() => ({}), escape]) {
          const s = skier(w, { x, speed: 2 });
          ski(s, w, press === escape ? 14 : 8, press);
          expect(inside(s, w.trees)).toBe(false);
          if (press === escape) expect(-s.z, `r ${r} from ${x}`).toBeGreaterThan(2 * r + 4);
          else expect(Math.hypot(s.x, -s.z - r - 3)).toBeGreaterThan(r + 0.2);
        }
      }
    }
  });
  it('gets out of pockets between things standing close together', () => {
    const pockets = [
      [post(-1, 6, 0.9), post(1, 6, 0.9)],
      [post(-3.2, 9, 4.6), post(3.2, 9, 4.6)], // a building
      [post(-1.4, 5, 0.6), post(-0.6, 6, 0.7), post(0.7, 6, 0.7), post(1.5, 5, 0.6)],
    ];
    for (const trees of pockets) {
      const w = wood(...trees);
      for (const x of [-0.8, -0.2, 0, 0.3, 0.9]) {
        const s = skier(w, { x, speed: 3 });
        let time = 0;
        for (; time < 25 && -s.z < 16; time += 0.5) ski(s, w, 0.5, escape);
        expect(-s.z, `${trees.length} posts from ${x}`).toBeGreaterThan(15);
      }
    }
  });
  it('starting inside something, you come out at once', () => {
    const w = wood(post(0, 0, 0.6)), s = skier(w, { x: 0.1, z: 0.1 });
    ski(s, w, DT * 2);
    expect(inside(s, w.trees)).toBe(false);
  });
});

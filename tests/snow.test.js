// Skiing on snow: how each kind of turn, the brake, pushes and doing nothing
// must behave. Numbers are the feel the player asked for, not physics trivia.
import { describe, it, expect } from 'vitest';
import { DEG, DT, hold, ski, skier, slope, travel, tun, wrap } from './snow-kit.js';

const run = slope(17);
/** Holds a turn until the path has bent this far, and says how it went. @param {'sharp' | 'drift' | undefined} kind @param {number} bend degrees @param {boolean} [backwards] @param {number} [powder] */
function turnBy(kind, bend, backwards = false, powder = 0) {
  const hill = slope(17, powder), s = skier(hill, { speed: 16, heading: -0.5 * bend * DEG, backwards }), press = hold(1, kind);
  let time = 0, far = 0, skid = 0, slip = 0, last = travel(s), peak = 0;
  while (far < bend * DEG && time < 6) {
    ski(s, hill, DT, press(time));
    const now = travel(s), d = wrap(now - last);
    far += d; last = now; time += DT; peak = Math.max(peak, d / DT); skid = Math.max(skid, s.skid); slip = Math.max(slip, Math.abs(s.slip));
  }
  return { time, speed: s.speed, skid, slip: slip / DEG, peak: peak / DEG, far: far / DEG, s };
}

describe('three kinds of turn', () => {
  it.each([false, true])('gentle keeps nearly all its speed, sharp loses some, drift a lot (switch: %s)', (backwards) => {
    const gentle = turnBy(undefined, 60, backwards), sharp = turnBy('sharp', 60, backwards), drift = turnBy('drift', 60, backwards);
    expect(gentle.speed).toBeGreaterThan(16 * 0.97);
    expect(sharp.speed).toBeLessThan(gentle.speed - 1);
    expect(drift.speed).toBeLessThan(sharp.speed - 4);
    expect(drift.speed).toBeGreaterThan(0.5);
  });
  it('a sharp turn is tighter, and a drift swings the skis well past the way you slide', () => {
    const gentle = turnBy(undefined, 70), sharp = turnBy('sharp', 70), drift = turnBy('drift', 40);
    expect(gentle.peak).toBeGreaterThan(80);
    expect(gentle.peak).toBeLessThan(105);
    expect(sharp.peak).toBeGreaterThan(gentle.peak * 1.4);
    expect(sharp.peak).toBeLessThan(200);
    expect(sharp.time).toBeLessThan(gentle.time);
    expect(gentle.slip).toBeLessThan(14);
    expect(drift.slip).toBeGreaterThan(50);
    expect(drift.skid).toBeGreaterThan(sharp.skid);
    expect(sharp.skid).toBeGreaterThan(gentle.skid * 2);
  });
  it('blends from one to the next without a jump', () => {
    const s = skier(run, { speed: 15 });
    let last = 0, step = 0;
    ski(s, run, 3, (time) => ({ turn: Math.min(1, time * 4), sharp: Math.max(0, 1 - Math.abs(time - 1) * 3), drift: Math.max(0, Math.min(1, (time - 1.5) * 4)) }),
      () => { step = Math.max(step, Math.abs(s.turnRate - last)); last = s.turnRate; });
    expect(step / DEG).toBeLessThan(30);
  });
  it('holds a drift at its angle, across the hill at most, and never turns back up it or stalls', () => {
    for (const heading of [-1, -0.4, 0, 0.5]) {
      const s = skier(run, { speed: 16, heading });
      let least = 99, most = 0, uphill = 0;
      ski(s, run, 5, hold(1, 'drift'), (_, time) => {
        if (time > 0.9 && time < 1.4) { least = Math.min(least, -s.slip / DEG); most = Math.max(most, -s.slip / DEG); }
        uphill = Math.max(uphill, Math.abs(s.heading) / DEG);
      });
      if (heading < 0) { // (further round there's less hill left to swing across)
        expect(most - least).toBeLessThan(12);
        expect(least).toBeGreaterThan(50);
      }
      expect(uphill).toBeLessThan(97);
      expect(s.speed).toBeGreaterThan(0.5); // still slipping slowly down
      expect(s.speed).toBeLessThan(3);
    }
  });
  it('comes out of a drift smoothly: the path swings round without snapping, then runs true', () => {
    for (const backwards of [false, true]) {
      const s = skier(run, { speed: 16, heading: -0.3, backwards });
      ski(s, run, 0.9, hold(1, 'drift'));
      let last = travel(s), snap = 0, side = 0;
      ski(s, run, 1.2, {}, () => { snap = Math.max(snap, Math.abs(wrap(travel(s) - last))); last = travel(s); side = Math.max(side, s.slip); });
      expect(snap / DEG).toBeLessThan(2.5);
      expect(side / DEG).toBeLessThan(6); // no wobble past straight
      expect(Math.abs(s.slip) / DEG).toBeLessThan(1);
      expect(s.speed).toBeGreaterThan(6);
    }
  });
  it('turns wider the faster you go', () => {
    const radius = (/** @type {number} */ speed) => {
      const s = skier(run, { speed, heading: -0.8 });
      ski(s, run, 0.8, hold(1));
      const from = travel(s), v = s.speed;
      ski(s, run, 0.2, hold(1).call(null, 1));
      return (v * 0.2) / wrap(travel(s) - from);
    };
    expect(radius(12)).toBeGreaterThan(radius(7) * 1.3);
    expect(radius(24)).toBeGreaterThan(radius(12) * 1.5);
  });
  it('switches from one turn to the other in about half a second', () => {
    const s = skier(run, { speed: 16, heading: 0.8 });
    ski(s, run, 1, hold(-1));
    let last = travel(s), cross = 0, full = 0;
    ski(s, run, 1.2, hold(1), (_, time) => {
      const rate = wrap(travel(s) - last) / DT / DEG;
      last = travel(s);
      if (!cross && rate > 0) cross = time;
      if (!full && rate > 78) full = time;
    });
    expect(cross).toBeGreaterThan(0.08);
    expect(cross).toBeLessThan(0.35);
    expect(full).toBeGreaterThan(0.35);
    expect(full).toBeLessThan(0.8);
  });
  it('linked turns down the hill keep the speed up', () => {
    const s = skier(run, { speed: 16, heading: 0.6 });
    let least = 99, sum = 0, n = 0;
    ski(s, run, 14, (time) => { const k = time % 2.4; return k < 1.05 ? hold(-1)(k) : k < 1.2 ? {} : k < 2.25 ? hold(1)(k - 1.2) : {}; }, () => { least = Math.min(least, s.speed); sum += s.speed; n++; });
    expect(least).toBeGreaterThan(12.5);
    expect(sum / n).toBeGreaterThan(14);
    expect(sum / n).toBeLessThan(21);
  });
  it('the big sliders do what they say', () => {
    const peak = (/** @type {(t: ReturnType<typeof tun>) => void} */ set) => {
      const t = tun(), s = skier(run, { speed: 14, heading: -0.8 });
      set(t);
      let most = 0;
      ski(s, run, 1, hold(1), () => { most = Math.max(most, s.turnRate); }, t);
      return most;
    };
    expect(peak((t) => { t.knobs.turnSharpness = 1.4; })).toBeGreaterThan(peak(() => {}) * 1.2);
    const after = (/** @type {'grip' | 'turnSmoothness' | 'driftSlowdown' | 'topSpeed'} */ knob, /** @type {number} */ v, /** @type {any} */ press, seconds = 1) => {
      const t = tun(), s = skier(run, { speed: 14, heading: -0.8 });
      t.knobs[knob] = v;
      return ski(s, run, seconds, press, undefined, t);
    };
    expect(-after('grip', 0.6, hold(1)).slip).toBeGreaterThan(-after('grip', 1.4, hold(1)).slip);
    expect(after('turnSmoothness', 1.5, hold(1), 0.3).turnRate).toBeLessThan(after('turnSmoothness', 0.5, hold(1), 0.3).turnRate);
    expect(after('driftSlowdown', 1.5, hold(1, 'drift')).speed).toBeLessThan(after('driftSlowdown', 0.5, hold(1, 'drift')).speed);
    expect(after('topSpeed', 1.4, {}, 12).speed).toBeGreaterThan(after('topSpeed', 0.7, {}, 12).speed + 3);
  });
});

describe('gravity and gliding', () => {
  it('going across the hill slows you; pointing down it speeds you up', () => {
    const across = ski(skier(run, { speed: 16, heading: 85 * DEG }), run, 4), down = ski(skier(run, { speed: 10 }), run, 4);
    expect(across.speed).toBeLessThan(12);
    expect(down.speed).toBeGreaterThan(15);
  });
  it('with no input it runs true: the way the skis point, no turning, no sliding, no skid', () => {
    const s = skier(run, { speed: 12, heading: 0.9 }), from = s.heading;
    let slid = 0;
    ski(s, run, 0.3);
    ski(s, run, 5, {}, () => { slid = Math.max(slid, s.skid); });
    expect(s.heading).toBeCloseTo(from, 6);
    expect(Math.abs(s.slip) / DEG).toBeLessThan(0.5);
    expect(slid).toBe(0);
    expect(s.turn).toBe('glide');
  });
  it('letting go of a turn settles in about a quarter of a second, with no kick back', () => {
    const s = skier(run, { speed: 15, heading: -0.8 });
    ski(s, run, 1.2, hold(1));
    const rate = s.turnRate;
    let back = 0;
    ski(s, run, 0.25, {}, () => { back = Math.min(back, s.turnRate); });
    expect(s.turnRate).toBeLessThan(rate * 0.25);
    expect(s.turnRate).toBeGreaterThanOrEqual(0);
    ski(s, run, 0.6, {}, () => { back = Math.min(back, s.turnRate); });
    expect(back).toBeGreaterThan(-0.02);
    expect(Math.abs(s.turnRate)).toBeLessThan(0.02);
  });
  it('stands still across the hill without creeping or shaking', () => {
    for (const deg of [5, 17, 30, 40]) {
      const hill = slope(deg), s = ski(skier(hill, { heading: Math.PI / 2 }), hill, 4);
      expect(Math.hypot(s.x, s.z)).toBeLessThan(0.01);
      expect(s.speed).toBeLessThan(0.01);
      expect(s.turnRate).toBe(0);
    }
  });
  it('running out of speed facing up the hill leaves you standing, not sliding back', () => {
    const s = ski(skier(run, { speed: 6, heading: 150 * DEG }), run, 6);
    expect(s.speed).toBeLessThan(0.01);
    expect(s.heading / DEG).toBeCloseTo(150, 0);
  });
  it('powder is slower, softer and wider than groomed snow', () => {
    const go = (/** @type {number} */ p) => ski(skier(slope(17, p), { speed: 10 }), slope(17, p), 6).speed;
    expect(go(1)).toBeLessThan(go(0) - 1.5);
    const firm = turnBy(undefined, 70), soft = turnBy(undefined, 70, false, 1);
    expect(soft.time).toBeGreaterThan(firm.time * 1.05);
    expect(soft.slip).toBeGreaterThan(firm.slip);
    expect(soft.speed).toBeGreaterThan(13);
  });
  it('crossing from groomed into powder changes things gradually', () => {
    const edge = { ...run, powderAt: (/** @type {number} */ _x, /** @type {number} */ z) => (z < -20 ? 1 : 0) }, s = skier(edge, { speed: 15 });
    let last = 0, step = 0;
    ski(s, edge, 3, {}, () => { step = Math.max(step, Math.abs(s.powder - last)); last = s.powder; });
    expect(step).toBeLessThan(0.08);
    expect(s.powder).toBeGreaterThan(0.95);
  });
});

describe('brake and push', () => {
  it.each([4, 17, 32, 42])('holding the brake stops you dead on a %i° slope and keeps you there', (deg) => {
    for (const pull of [1, 0.35]) {
      const hill = slope(deg), s = skier(hill, { speed: 14, heading: 0.3 });
      ski(s, hill, pull === 1 ? 2 : 5, { brake: pull });
      const { x, z } = s;
      expect(s.speed).toBe(0);
      ski(s, hill, 3, { brake: pull });
      expect([s.x, s.z]).toEqual([x, z]);
      // Letting go starts you off smoothly.
      let jerk = 0, last = 0;
      ski(s, hill, 1, {}, () => { jerk = Math.max(jerk, s.speed - last); last = s.speed; });
      expect(s.speed).toBeGreaterThan(deg > 5 ? 0.5 : 0);
      expect(jerk).toBeLessThan(9.81 * DT);
    }
  });
  it('stops from cruising speed in a sensible distance', () => {
    const s = ski(skier(run, { speed: 16 }), run, 3, { brake: 1 });
    expect(-s.z).toBeGreaterThan(8);
    expect(-s.z).toBeLessThan(20);
  });
  it('a short press only trims the speed', () => {
    const s = skier(run, { speed: 16 }), free = ski(skier(run, { speed: 16 }), run, 0.6);
    ski(s, run, 0.6, (time) => ({ brake: time < 0.2 ? 0.8 : 0 }));
    expect(s.speed).toBeLessThan(free.speed - 1);
    expect(s.speed).toBeGreaterThan(free.speed - 4);
    expect(s.brake).toBeLessThan(0.05);
  });
  it('pulling down in switch turns you forwards first; pulling again brakes', () => {
    const s = skier(run, { speed: 10, backwards: true });
    ski(s, run, 0.5, { brake: 1 });
    expect(s.switch).toBe(false);
    expect(Math.abs(s.heading)).toBeLessThan(0.05);
    expect(s.speed).toBeGreaterThan(10);
    ski(s, run, 0.05);
    ski(s, run, 2, { brake: 1 });
    expect(s.speed).toBe(0);
  });
  it('pushing gets you going on the flat, fades with speed and does nothing when fast', () => {
    const flat = slope(0), tap = (/** @type {number} */ time) => ({ push: Math.round(time * 120) % 44 === 0 ? 1 : 0 });
    expect(ski(skier(flat), flat, 3, tap).speed).toBeGreaterThan(5);
    const gain = (/** @type {number} */ speed) => ski(skier(flat, { speed }), flat, DT, { push: 1 }).speed - ski(skier(flat, { speed }), flat, DT).speed;
    expect(gain(0)).toBeGreaterThan(gain(5));
    expect(gain(5)).toBeGreaterThan(0.2);
    expect(gain(11.1)).toBe(0);
    expect(gain(20)).toBe(0);
    const back = ski(skier(flat, { backwards: true, speed: 1 }), flat, 1, tap);
    expect(back.vz).toBeLessThan(-1.5); // switch: pushes the way you're riding
  });
  it('pushing gets you out of a stall facing nearly straight uphill', () => {
    for (const heading of [140, 175, -160]) {
      const s = skier(run, { heading: heading * DEG });
      ski(s, run, 7, (time) => ({ push: Math.round(time * 120) % 44 === 0 ? 1 : 0 }));
      expect(s.speed).toBeGreaterThan(3);
      expect(Math.abs(s.heading) / DEG).toBeLessThan(100);
    }
  });
});

describe('always the same', () => {
  it('the same inputs give exactly the same run, also from a copy half way', () => {
    const press = (/** @type {number} */ time) => ({ ...hold(Math.floor(time) % 2 ? 1 : -1, Math.floor(time) % 3 === 0 ? 'drift' : undefined)(time % 1), push: time < 0.01 ? 1 : 0, brake: time > 5 && time < 5.3 ? 1 : 0 });
    const a = skier(run, { speed: 12 }), b = skier(run, { speed: 12 });
    ski(a, run, 8, press);
    ski(b, run, 4, press);
    const c = { ...b };
    const later = (/** @type {number} */ time) => press((Math.round(time * 120) + 480) * DT);
    ski(b, run, 4, later);
    ski(c, run, 4, later);
    expect(b).toEqual(a);
    expect(c).toEqual(a);
  });
  it('the way you go never jumps, whatever the thumbs do', () => {
    let seed = 7;
    const chance = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    for (let k = 0; k < 25; k++) {
      const hill = slope(5 + chance() * 30, chance()), s = skier(hill, { speed: 4 + chance() * 20, heading: (chance() - 0.5) * 3, backwards: chance() < 0.3 });
      let press = {}, next = 0, way = travel(s), worst = 0;
      ski(s, hill, 10, (time) => {
        if (time < next) return press;
        next = time + 0.1 + chance() * 0.8;
        const side = chance() < 0.5 ? -1 : 1, kind = chance();
        press = kind < 0.3 ? { turn: side } : kind < 0.5 ? { turn: side, sharp: side } : kind < 0.7 ? { turn: side, drift: side } : kind < 0.8 ? { brake: 1 } : {};
        return press;
      }, () => { if (s.speed > 2) worst = Math.max(worst, Math.abs(wrap(travel(s) - way))); way = travel(s); });
      expect(worst / DEG).toBeLessThan(5);
    }
  });
});

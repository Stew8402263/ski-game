// How the skis meet the ground: small bumps are soaked up, real lips and
// fast crests throw you at their true angle, and nothing falls through.
import { describe, it, expect } from 'vitest';
import { slopeUnder } from '../src/motion/snow/contact.js';
import { createPowder } from '../src/world/mountain/powder.js';
import { DEG, DT, ground, hold, ski, skier, slope, travel, tun, wrap } from './snow-kit.js';

const fall = Math.tan(15 * DEG);
/** A 15° hill with something on top. @param {(x: number, s: number) => number} extra */
const hill = (extra) => ground((x, s) => -s * fall + extra(x, s));
/** Small, sharp, uneven chop, 6 cm high. */
const chop = hill((x, s) => 0.03 * Math.sin(s * 4.1) * Math.cos(x * 3.3) + 0.03 * Math.sin(s * 2.3 + x * 5));
const smoothHill = hill(() => 0);
/** A kicker: its lip 20 m down, `up` degrees steeper than the hill there. @param {number} up */
const kicker = (up) => { const L = 7, H = (Math.tan(up * DEG) * L) / 2; return hill((_x, s) => (s > 20 - L && s <= 20 ? H * ((s - 20 + L) / L) ** 2 : 0)); };
const climb = (/** @type {{ vx: number, vy: number, vz: number }} */ s) => Math.atan2(s.vy, Math.hypot(s.vx, s.vz)) / DEG;

describe('the slope under the skis', () => {
  it('is exact on a plain slope, whichever way the skis point', () => {
    for (const h of [0, 1, 2.5, -1.2]) {
      const n = slopeUnder(slope(25), 3, -8, h, 2.2, { x: 0, y: 1, z: 0 });
      expect(n.x).toBeCloseTo(0, 9); expect(n.y).toBeCloseTo(Math.cos(25 * DEG), 9); expect(n.z).toBeCloseTo(-Math.sin(25 * DEG), 9);
    }
  });
  it('evens out small bumps', () => {
    const n = { x: 0, y: 1, z: 0 }, raw = { x: 0, y: 1, z: 0 };
    let averaged = 0, true_ = 0;
    for (let s = 0; s < 30; s += 0.13) {
      slopeUnder(chop, 0.4, -s, 0, tun().glide.skiLength, n); chop.normalAt(0.4, -s, raw);
      averaged = Math.max(averaged, Math.abs(Math.asin(-n.z) / DEG - 15)); true_ = Math.max(true_, Math.abs(Math.asin(-raw.z) / DEG - 15));
    }
    expect(averaged).toBeLessThan(true_ * 0.5);
  });
});

describe('bumps', () => {
  it('small ones never lift you, and hardly touch your speed or your line', () => {
    for (const press of [() => ({}), hold(1)]) {
      const rough = skier(chop, { speed: 16, heading: -0.5 }), plain = skier(smoothHill, { speed: 16, heading: -0.5 });
      let air = 0, kick = 0, turn = 0, last = 16, rate = 0;
      ski(rough, chop, 2, press, (s) => {
        if (s.airborne) air++;
        kick = Math.max(kick, Math.abs(s.speed - last)); last = s.speed;
        turn = Math.max(turn, Math.abs(s.turnRate - rate)); rate = s.turnRate;
      });
      ski(plain, smoothHill, 2, press);
      expect(air).toBe(0);
      expect(kick).toBeLessThan(0.12);
      expect(turn).toBeLessThan(0.3);
      expect(Math.abs(rough.speed - plain.speed)).toBeLessThan(0.6);
      expect(Math.abs(wrap(travel(rough) - travel(plain))) / DEG).toBeLessThan(6);
    }
  });
  it('a rolling crest keeps you on the snow when slow and throws you when fast', () => {
    const roller = hill((_x, s) => 1.5 * Math.exp(-(((s - 25) / 6) ** 2)));
    const flights = (/** @type {number} */ speed) => { let n = 0; ski(skier(roller, { speed }), roller, 40 / speed, {}, (s) => { if (s.takeoff) n++; }); return n; };
    expect(flights(5)).toBe(0);
    for (const fast of [15, 18, 24, 28]) expect(flights(fast), `${fast} m/s`).toBe(1); // once, not a string of tiny hops
  });
});

describe('lips', () => {
  it.each([[12, 9], [20, 14], [30, 18], [40, 16]])('a ramp %i° steeper than the hill throws you off at its true angle at %i m/s', (up, speed) => {
    const ramp = kicker(up), s = skier(ramp, { z: -8, speed });
    /** @type {{ at: number, angle: number, z: number, body: number } | null} */ let off = null;
    let before = 0;
    ski(s, ramp, 3, {}, () => {
      if (s.takeoff && !off) off = { at: s.takeoff.speed, angle: climb(s), z: -s.z, body: Math.atan2(-s.uz, s.uy) / DEG };
      if (!off) before = s.speed;
    });
    const o = /** @type {any} */ (off), lip = Math.atan(Math.tan(up * DEG) - fall) / DEG;
    expect(o, 'took off').not.toBe(null);
    expect(o.z).toBeGreaterThan(19.5);
    expect(o.z).toBeLessThan(20.6);
    expect(Math.abs(o.angle - lip)).toBeLessThan(2);
    expect(Math.abs(o.at - before)).toBeLessThan(0.2);
    expect(Math.abs(-o.body - lip)).toBeLessThan(3); // the skis leave level with the ramp too
  });
  it('also leaves the ramp at its true angle when crossing it at a slant in a turn', () => {
    const ramp = kicker(30), s = skier(ramp, { z: -8, speed: 15, heading: 0.4 });
    let angle = NaN;
    ski(s, ramp, 2, { turn: 0.3 }, () => { if (s.takeoff) angle = climb(s); });
    const way = Math.cos(travel(s));
    expect(Math.abs(angle - Math.atan((Math.tan(30 * DEG) - fall) * way) / DEG)).toBeLessThan(3);
  });
  it('drops off an edge, going the way you were going', () => {
    const cliff = hill((_x, s) => (s > 15 ? -8 : 0)), s = skier(cliff, { speed: 12 });
    let angle = NaN;
    ski(s, cliff, 1.4, {}, () => { if (s.takeoff) angle = climb(s); });
    expect(angle).toBeCloseTo(-15, 0);
  });
  it('moves on the very step it takes off', () => {
    const ramp = kicker(30), s = skier(ramp, { z: -8, speed: 14 });
    let z = s.z, least = 9;
    ski(s, ramp, 1.2, {}, () => { least = Math.min(least, Math.hypot(z - s.z)); z = s.z; });
    expect(least).toBeGreaterThan(0.05);
  });
});

describe('never through the snow', () => {
  it('stays on or above rough, steep and broken ground, whatever you do', () => {
    const wild = hill((x, s) => 1.2 * Math.sin(s / 4) * Math.cos(x / 5) + (Math.floor(s / 30) % 2 ? 1.5 : 0) - (x > 10 ? (x - 10) * 0.8 : 0));
    for (let k = 0; k < 12; k++) {
      const s = skier(wild, { x: k - 6, speed: 6 + k * 2, heading: (k - 6) / 5 });
      let deepest = 0;
      ski(s, wild, 12, (time) => (Math.floor(time + k) % 3 === 0 ? { turn: 1, drift: k % 2 } : Math.floor(time) % 4 === 1 ? { turn: -1, sharp: -1 } : { jump: Math.round(time * 120) % 300 === 0 ? 1 : 0 }), () => {
        if (s.fallTimer <= 0 && !s.airborne) deepest = Math.min(deepest, s.y - wild.heightAt(s.x, s.z));
        expect(Number.isFinite(s.x + s.y + s.z + s.vx + s.vy + s.vz + s.heading)).toBe(true);
      });
      expect(deepest).toBeGreaterThan(-0.01);
    }
  });
  it('right after a landing, skis a little off line do not scrub off speed', () => {
    const s = skier(slope(17), { speed: 18 }), easy = tun();
    s.heading = 12 * DEG; s.ease = 0.25;
    ski(s, slope(17), 0.3, {}, undefined, easy);
    expect(s.speed).toBeGreaterThan(18);
    expect(Math.abs(s.slip) / DEG).toBeLessThan(2);
  });
});

describe('how deep the snow is', () => {
  it('deepens steadily outside a run, from whatever the run has', () => {
    const nx = 21, nz = 2, cell = 2;
    for (const groomed of [0, 1]) {
      const edge = Float32Array.from({ length: nx * nz }, (_, k) => ((k % nx) - 5) * cell), groomMask = new Uint8Array(nx * nz).fill(groomed);
      const at = createPowder({ grid: { nx, nz, cell, xMin: 0, zMin: 0 }, groomMask, edge });
      expect(at(4, 0.5)).toBeCloseTo(groomed ? 0 : 0.5, 2);
      expect(at(30, 0.5)).toBe(1);
      for (let x = 0; x < 38; x += 0.25) {
        expect(at(x + 0.25, 0.5)).toBeGreaterThanOrEqual(at(x, 0.5) - 1e-9);
        expect(at(x + 0.25, 0.5) - at(x, 0.5)).toBeLessThan(0.05);
      }
    }
  });
});

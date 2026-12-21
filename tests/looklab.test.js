import { describe, it, expect } from 'vitest';
import { groundHeight, groundNormal, carveAt, loopTime, SLOPE_DEG } from '../src/looklab/lab-world.js';
import { tuningDefaults, ranges, groupLabels } from '../src/config/tuning.js';
import { lookRanges } from '../src/config/tuning-look.js';
import { isColorRange, folderPath, valuesForCopy, mergeSaved, changedValues } from '../src/config/tuning-store.js';

const L = tuningDefaults.lookLab;
const carve = () => ({ x: 0, z: 0, vx: 0, vz: 0, speed: 0, heading: 0, turnRate: 0 });

describe('look lab slope', () => {
  it('drops toward -z at about the lab slope angle', () => {
    // Measured over 400 m so the gentle rolls hardly count.
    const drop = groundHeight(0, 200) - groundHeight(0, -200);
    expect(Math.abs((Math.atan2(drop, 400) * 180) / Math.PI - SLOPE_DEG)).toBeLessThan(0.5);
  });

  it('has an upward unit normal that leans downhill', () => {
    const n = groundNormal(3, -7, { x: 0, y: 1, z: 0 });
    expect(Math.hypot(n.x, n.y, n.z)).toBeCloseTo(1, 6);
    expect(n.y).toBeGreaterThan(0.8);
    expect(n.z).toBeLessThan(0); // facing down the hill (-z)
  });
});

describe('look lab carve', () => {
  it('passes the reference spot at time 0, heading down and to the left, still turning left', () => {
    const c = carveAt(0, L, carve());
    expect(c.x).toBeCloseTo(0, 9);
    expect(c.z).toBeCloseTo(0, 9);
    expect((c.heading * 180) / Math.PI).toBeLessThan(-20);
    expect((c.heading * 180) / Math.PI).toBeGreaterThan(-50);
    expect(c.turnRate).toBeLessThan(0);
  });

  it('turn rate is the change of heading over time', () => {
    for (const t of [-3, -1.2, 0, 0.7, 2]) {
      const h = 1e-4;
      const a = carveAt(t - h, L, carve()).heading, b = carveAt(t + h, L, carve()).heading;
      expect(carveAt(t, L, carve()).turnRate).toBeCloseTo((b - a) / (2 * h), 4);
    }
  });

  it('moves smoothly: no jumps between frames', () => {
    let last = carveAt(-L.before, L, carve());
    for (let t = -L.before; t <= L.after; t += 1 / 60) {
      const c = carveAt(t, L, carve());
      expect(Math.hypot(c.x - last.x, c.z - last.z)).toBeLessThan((c.speed + 1) / 60 + 1e-6);
      last = c;
    }
  });

  it('swings from side to side by the turn width', () => {
    let min = Infinity, max = -Infinity;
    for (let t = 0; t < L.turnTime; t += 0.01) {
      const c = carveAt(t, L, carve());
      min = Math.min(min, c.x); max = Math.max(max, c.x);
    }
    expect(max - min).toBeCloseTo(2 * L.turnWidth, 1);
  });

  it('loops from before the pose to after it', () => {
    expect(loopTime(0, L)).toBeCloseTo(-L.before);
    expect(loopTime(L.before, L)).toBeCloseTo(0);
    expect(loopTime(L.before + L.after + 0.25, L)).toBeCloseTo(-L.before + 0.25);
  });
});

describe('Look section of the tuning panel', () => {
  it('every Look value has a slider or colour picker, and every one points at a number', () => {
    for (const [group, values] of Object.entries(tuningDefaults)) {
      if (!group.startsWith('look')) continue;
      for (const [key, v] of Object.entries(/** @type {Record<string, number>} */ (values))) {
        const r = ranges[`${group}.${key}`];
        expect(r, `${group}.${key}`).toBeDefined();
        expect(typeof v).toBe('number');
        expect(v, `${group}.${key} default inside its range`).toBeGreaterThanOrEqual(r[0]);
        expect(v, `${group}.${key} default inside its range`).toBeLessThanOrEqual(r[1]);
      }
    }
  });

  it('colour ranges cover all colours', () => {
    for (const [path, r] of Object.entries(lookRanges)) {
      if (!isColorRange(r)) continue;
      expect(r[0], path).toBe(0);
      expect(r[1], path).toBe(0xffffff);
    }
  });

  it('every look group sits in the Look folder', () => {
    for (const group of Object.keys(tuningDefaults)) {
      if (!group.startsWith('look')) continue;
      expect(folderPath(/** @type {Record<string, string>} */ (groupLabels)[group])[0], group).toBe('Look');
    }
  });

  it('splits folder names into the outer folder and its own name', () => {
    expect(folderPath('Look › Shadows')).toEqual(['Look', 'Shadows']);
    expect(folderPath('Turning')).toEqual(['', 'Turning']);
  });

  it('Copy values writes colours as #rrggbb and numbers as they are', () => {
    const r = { 'a.color': /** @type {[number, number, number, string]} */ ([0, 0xffffff, 0, 'Colour']), 'a.n': /** @type {[number, number, number, string]} */ ([0, 10, 0.1, 'Number']) };
    expect(valuesForCopy({ 'a.color': 0x0a3bff, 'a.n': 2.5 }, r)).toEqual({ 'a.color': '#0a3bff', 'a.n': 2.5 });
  });

  it('saved colours load back, and only changes are saved', () => {
    const t = JSON.parse(JSON.stringify(tuningDefaults));
    const r = { ...ranges, 'lookLab.testColor': /** @type {[number, number, number, string]} */ ([0, 0xffffff, 0, 'Test']) };
    t.lookLab.testColor = 0x123456;
    const defaults = JSON.parse(JSON.stringify(t));
    expect(mergeSaved(t, { 'lookLab.testColor': 0xabcdef }, r)).toBe(1);
    expect(t.lookLab.testColor).toBe(0xabcdef);
    expect(changedValues(t, defaults, r)).toEqual({ 'lookLab.testColor': 0xabcdef });
  });
});

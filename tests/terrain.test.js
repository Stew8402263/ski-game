import { describe, it, expect } from 'vitest';
import { tuningDefaults, ranges } from '../src/config/tuning.js';
import { createTerrainShape, sections } from '../src/world/terrain-shape.js';
import { mergeSaved, changedValues } from '../src/config/tuning-store.js';

const p = tuningDefaults.slope;
const shape = createTerrainShape(p);

describe('test slope shape', () => {
  it('is as long as all its sections added up', () => {
    const total = sections(p).reduce((sum, s) => sum + s.length, 0);
    expect(shape.length).toBeCloseTo(total);
  });

  it('has gentle, medium, steep, flat and bumpy pitches in order', () => {
    const mid = (/** @type {string} */ name) => {
      let start = 0;
      for (const s of sections(p)) {
        if (s.name === name) return start + s.length / 2;
        start += s.length;
      }
      throw new Error(name);
    };
    expect(shape.pitchAt(mid('gentle'))).toBeCloseTo(p.gentleAngle, 1);
    expect(shape.pitchAt(mid('medium'))).toBeCloseTo(p.mediumAngle, 1);
    expect(shape.pitchAt(mid('steep'))).toBeCloseTo(p.steepAngle, 1);
    expect(shape.pitchAt(mid('flat'))).toBeCloseTo(0, 1);
    expect(shape.pitchAt(mid('runout'))).toBeLessThan(0); // uphill at the end
  });

  it('height has no jumps or cliffs along the run', () => {
    let last = shape.heightAt(0, 0);
    for (let s = 0.25; s < shape.length; s += 0.25) {
      const h = shape.heightAt(0, -s);
      expect(Math.abs(h - last)).toBeLessThan(0.25); // never steeper than 45°
      last = h;
    }
  });

  it('has moguls in the bumpy section only', () => {
    const spread = (/** @type {number} */ s0) => {
      let min = Infinity, max = -Infinity;
      for (let x = -20; x <= 20; x += 0.5) {
        const h = shape.heightAt(x, -s0);
        min = Math.min(min, h);
        max = Math.max(max, h);
      }
      return max - min;
    };
    const bumpyMid = (shape.bumpy.start + shape.bumpy.end) / 2;
    expect(spread(bumpyMid)).toBeGreaterThan(p.mogulHeight * 0.5);
    expect(spread(p.gentleLength / 2)).toBeLessThan(0.01);
  });

  it('puts rollers in the medium section', () => {
    expect(shape.rollers.length).toBe(p.rollerCount);
    const r = shape.rollers[0];
    const base = (shape.heightAt(0, -(r - 20)) + shape.heightAt(0, -(r + 20))) / 2;
    expect(shape.heightAt(0, -r)).toBeGreaterThan(base + p.rollerHeight * 0.5);
  });

  it('banks rise past the edges of the run', () => {
    const edge = p.width / 2;
    expect(shape.heightAt(edge + p.bankWidth, -50)).toBeCloseTo(shape.heightAt(0, -50) + p.bankHeight, 1);
  });

  it('normals point up and lean downhill on a slope', () => {
    const n = shape.normalAt(0, -(p.gentleLength + 100), { x: 0, y: 0, z: 0 });
    expect(Math.hypot(n.x, n.y, n.z)).toBeCloseTo(1);
    expect(n.y).toBeGreaterThan(0.5);
    expect(n.z).toBeLessThan(0); // downhill is -z
  });
});

describe('tuning store', () => {
  it('applies saved values, clamped, and ignores junk', () => {
    const t = JSON.parse(JSON.stringify(tuningDefaults));
    const applied = mergeSaved(t, {
      'turn.gentleRate': 2.5,
      'turn.driftScrub': 99,
      'nope.missing': 3,
      'carving.carveGrip': 3, // a slider from before version 0.20.0
      'glide.drag': 'fast',
    }, ranges);
    expect(applied).toBe(2);
    expect(t.turn.gentleRate).toBe(2.5);
    expect(t.turn.driftScrub).toBe(ranges['turn.driftScrub'][1]);
    expect(t.glide.drag).toBe(tuningDefaults.glide.drag);
  });

  it('lists only changed values', () => {
    const t = JSON.parse(JSON.stringify(tuningDefaults));
    expect(changedValues(t, tuningDefaults, ranges)).toEqual({});
    t.push.impulse = 2;
    expect(changedValues(t, tuningDefaults, ranges)).toEqual({ 'push.impulse': 2 });
  });

  it('every slider points at a real number in tuning', () => {
    for (const path of Object.keys(ranges)) {
      const [group, key] = path.split('.');
      expect(typeof (/** @type {any} */ (tuningDefaults))[group]?.[key], path).toBe('number');
    }
  });
});

describe('kickers', () => {
  const j = tuningDefaults.jumps;
  const withJumps = createTerrainShape(p, j);
  const plain = createTerrainShape(p);

  it('has small, medium and large kickers, each bigger than the last', () => {
    expect(withJumps.kickers.map((k) => k.name)).toEqual(['small', 'medium', 'large']);
    const [s, m, l] = withJumps.kickers;
    expect(s.height).toBeLessThan(m.height);
    expect(m.height).toBeLessThan(l.height);
  });

  it('raises the snow at each lip by the lip height, and nowhere far from them', () => {
    for (const k of withJumps.kickers) {
      const lift = withJumps.heightAt(k.x, -k.lip) - plain.heightAt(k.x, -k.lip);
      expect(lift).toBeCloseTo(k.height, 5);
      const beside = k.x + k.halfWidth + 2;
      expect(withJumps.heightAt(beside, -k.lip)).toBeCloseTo(plain.heightAt(beside, -k.lip), 6);
      expect(withJumps.heightAt(k.x, -(k.lip - k.length - 1))).toBeCloseTo(plain.heightAt(k.x, -(k.lip - k.length - 1)), 6);
    }
  });

  it('leaves out a kicker set to 0', () => {
    expect(createTerrainShape(p, { ...j, mediumAt: 0 }).kickers.map((k) => k.name)).toEqual(['small', 'large']);
  });
});

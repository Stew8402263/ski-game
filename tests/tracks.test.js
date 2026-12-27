// Ski tracks and spray: how wide, how much, which way, and how long they last.
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { acrossAngle, markFor, landingStamp, rough } from '../src/fx/track-math.js';
import { createTracks } from '../src/fx/tracks.js';
import { sprayThrow } from '../src/look/plume.js';
import { tuningDefaults as tuning } from '../src/config/tuning.js';

const T = tuning.tracks, DEG = Math.PI / 180;
const S = { slip: 0, skid: 0, brake: 0, powder: 0 };
/** @param {Partial<typeof S>} s @param {number} [stamp] */
const mark = (s, stamp = 0) => markFor({ ...S, ...s }, T, tuning.brake, stamp, { width: 0, gap: 0, strength: 0 });

describe('the shape of a track', () => {
  it('two thin lines in a carve, a wide smear in a drift or a hard stop', () => {
    const carve = mark({ slip: 7 * DEG }), drift = mark({ slip: 50 * DEG }), stop = mark({ brake: 1 });
    expect(carve.width).toBeCloseTo(T.carveWidth, 2);
    expect(carve.width).toBeLessThan(carve.gap);
    expect(drift.width).toBeGreaterThan(carve.width * 4);
    expect(drift.width).toBeGreaterThan(drift.gap); // the two run into one
    expect(stop.width).toBeGreaterThan(carve.width * 4);
    expect(drift.strength).toBeLessThan(carve.strength);
  });
  it('opens up smoothly as the skis turn across', () => {
    let last = mark({}).width;
    for (let a = 1; a <= 90; a++) {
      const w = mark({ slip: a * DEG }).width;
      expect(w).toBeGreaterThanOrEqual(last - 1e-9);
      expect(w - last).toBeLessThan(0.08);
      last = w;
    }
    expect(acrossAngle({ slip: -0.4, brake: 0 }, tuning.brake)).toBeCloseTo(0.4);
  });
  it('wider and softer in powder, dented by a hard landing', () => {
    expect(mark({ powder: 1 }).width).toBeGreaterThan(mark({}).width * 1.5);
    expect(mark({ powder: 1 }).strength).toBeLessThan(mark({}).strength);
    expect(landingStamp(0.5, T)).toBe(0);
    expect(landingStamp(8, T)).toBeGreaterThan(landingStamp(3, T));
  });
  it('roughness repeats exactly and stays within -1..1', () => {
    for (let i = 0; i < 200; i++) { expect(Math.abs(rough(i, 1))).toBeLessThanOrEqual(1); expect(rough(i, 2)).toBe(rough(i, 2)); }
  });
});

/** The game's tracks on a plain slope. */
function laid() {
  const scene = new THREE.Scene();
  const settings = { ...structuredClone(T), width: 0.2, gap: 0.4 };
  const tracks = createTracks(scene, (_x, z) => z * 0.3, /** @type {any} */ ({ material: new THREE.MeshBasicMaterial(), uniforms: { uTime: { value: 0 }, uFade: { value: 1 } }, settings }), tuning);
  const s = /** @type {any} */ ({ ...S, vx: 0, vy: -3, vz: -12, speed: 12.4, heading: 0, airborne: false, crashed: false, rail: -1, turnRate: 0 });
  const at = new THREE.Vector3();
  /** Slides on a number of metres. @param {number} metres @param {any} [change] */
  const slide = (metres, change = {}) => {
    Object.assign(s, change);
    for (let d = 0; d < metres; d += 0.2) { at.z -= 0.2; at.y = at.z * 0.3 + (s.airborne ? 2 : 0); tracks.update(at, s, 1 / 60, true); }
  };
  return { tracks, slide, used: () => tracks.blocks.reduce((n, b) => n + b.used, 0), scene, at, s };
}

describe('laying tracks', () => {
  it('none in the air or on a rail, and they start again on landing', () => {
    const { slide, used, tracks } = laid();
    slide(10);
    const before = used();
    expect(before).toBeGreaterThan(10);
    slide(10, { airborne: true });
    slide(5, { airborne: false, rail: 0 });
    expect(used()).toBe(before);
    tracks.stamp(0.5);
    slide(5, { rail: -1 });
    expect(used()).toBeGreaterThan(before);
    // Nothing was drawn across the jump: no piece is longer than a step.
    const p = tracks.blocks[0].mesh.geometry.attributes.position;
    for (let q = 0; q < tracks.blocks[0].used; q++) expect(Math.abs(p.getZ(q * 4) - p.getZ(q * 4 + 2))).toBeLessThan(1.2);
  });
  it('lie on the snow', () => {
    const { slide, tracks } = laid();
    slide(20, { slip: 0.8, skid: 1 });
    const g = tracks.blocks[0].mesh.geometry, p = g.attributes.position, n = g.attributes.normal, want = new THREE.Vector3(0, 1, -0.3).normalize();
    for (let v = 0; v < tracks.blocks[0].used * 4; v++) {
      expect(p.getY(v) - p.getZ(v) * 0.3).toBeCloseTo(T.lift, 4);
      expect(n.getX(v) * want.x + n.getY(v) * want.y + n.getZ(v) * want.z).toBeGreaterThan(0.99);
    }
  });
  it('a whole run fits: over 2 km of straight track before the oldest goes', () => {
    const { slide, used, tracks } = laid();
    slide(2000);
    const all = used();
    expect(tracks.blocks.every((b) => b.used > 0)).toBe(false); // still an empty block left
    slide(5000);
    expect(used()).toBeLessThanOrEqual(12000);
    expect(used()).toBeGreaterThan(all * 0.8);
  });
  it('a fall leaves one messy trench, and clearing takes everything away', () => {
    const { slide, used, tracks } = laid();
    slide(10, { crashed: true });
    expect(used()).toBeGreaterThan(20);
    const p = tracks.blocks[0].mesh.geometry.attributes.position, widths = new Set();
    for (let q = 0; q < used(); q += 3) widths.add(p.getX(q * 4).toFixed(2));
    expect(widths.size).toBeGreaterThan(4); // it wanders
    tracks.clear();
    expect(used()).toBe(0);
  });
});

describe('thrown snow', () => {
  const base = { skid: 0, brake: 0, turnRate: 0, speed: 14, vx: 0, vz: -14, heading: 0, edge: 0, slip: 0, sideSpeed: 0 };
  /** @param {any} s */
  const thrown = (s) => sprayThrow({ ...base, ...s }, tuning.lookSpray, { thrown: 0, heavy: 0, side: 0 });
  it('goes to the outside of the turn', () => {
    expect(thrown({ edge: 0.4, turnRate: 0.8 }).side).toBe(-1); // turning right throws it left
    expect(thrown({ edge: -0.4, turnRate: -0.8 }).side).toBe(1);
    // Skis turned right across the travel are sliding to their left.
    expect(thrown({ heading: 0.7, slip: 0.7, skid: 1, sideSpeed: 9, turnRate: 0.8 }).side).toBe(-1);
  });
  it('is heavy in drifts and hard stops, grows with speed, and not thrown when straight', () => {
    expect(thrown({}).thrown).toBe(0);
    expect(thrown({ slip: 0.8, skid: 1, sideSpeed: 9 }).heavy).toBeGreaterThan(0.9);
    expect(thrown({ brake: 1 }).heavy).toBeGreaterThan(0.9);
    expect(thrown({ brake: 1, speed: 2 }).heavy).toBeLessThan(0.4);
    expect(thrown({ edge: 0.4 }).heavy).toBe(0);
  });
});

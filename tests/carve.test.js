// The pressed-in ski tracks: their shape for each kind of skiing, how they
// fade, how the pieces join up, and that Rewind finds its way back along them.
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { bermAcross, bermLeft, grooveAcross, grooveLeft, readMove, ridgeAcross, skiPress, stillMove } from '../src/fx/carve/shape.js';
import { createStrips, PIECES } from '../src/fx/carve/strips.js';
import { createTrail } from '../src/fx/carve/trail.js';
import { createTracks } from '../src/fx/tracks.js';
import { PRESS_SPAN, PRESS_TEXEL, pressCorner } from '../src/fx/carve/press.js';
import { tuningDefaults as T, ranges } from '../src/config/tuning.js';

const C = T.carve, GAP = T.lookSnow.grooveGap;
/** A skier's state. @param {Record<string, unknown>} [o] @returns {any} */
const state = (o = {}) => ({ x: 0, y: 0, z: 0, vx: 0, vz: -10, heading: 0, turnRate: 0, sideSpeed: 0, skid: 0, brake: 0, fallTimer: 0, airborne: false, airTime: 0, crashed: false, rail: -1, ...o });
/** What they press. @param {Record<string, unknown>} o @param {number} [drop] */
const pressed = (o, drop = 0) => skiPress(readMove(state(o), drop, C, stillMove()), C, GAP, T.tracks.skidWidth, { half: 0, depth: 0, ridge: 0, left: 0, right: 0 });

describe('what the skis press', () => {
  const straight = pressed({});
  it('straight on: two even grooves with a ridge between', () => {
    expect(straight.left).toBeCloseTo(straight.right, 6);
    expect(straight.ridge).toBeGreaterThan(0.8);
    expect(straight.half).toBeCloseTo((GAP + C.width) / 2, 6);
  });
  it('a carved turn: deeper, wider, and the snow goes to the outside', () => {
    const right = pressed({ turnRate: 2 }), left = pressed({ turnRate: -2 });
    for (const p of [right, left]) {
      expect(p.depth).toBeGreaterThan(straight.depth);
      expect(p.half).toBeGreaterThan(straight.half);
      expect(p.ridge).toBeGreaterThan(0.2); // still two grooves, as in GMA
    }
    expect(right.left).toBeGreaterThan(2 * right.right);
    expect(left.right).toBeGreaterThan(2 * left.left);
  });
  it('turning on the spot carves nothing', () => {
    expect(pressed({ turnRate: 2, vz: -0.1 }).depth).toBeCloseTo(straight.depth, 1);
  });
  it('skidding: wide, shallow, no ridge, and the snow on the side the skis push it to', () => {
    // Sliding down the run with the skis pointing right.
    const p = pressed({ heading: Math.PI / 2, sideSpeed: 10 });
    expect(p.half).toBeGreaterThan(1.4 * straight.half);
    expect(p.depth).toBeLessThan(straight.depth);
    expect(p.ridge).toBe(0);
    expect(p.left).toBeGreaterThan(2 * p.right);
  });
  it('braking straight across a hill leaves the snow on the lower side', () => {
    const p = pressed({ brake: 1 }, 0.5);
    expect(p.right).toBeGreaterThan(1.5 * p.left);
    const flat = pressed({ brake: 1 });
    expect(flat.right).toBeCloseTo(flat.left, 6);
  });
  it('never leaves 0 to 1', () => {
    for (const turnRate of [-9, 0, 9]) for (const brake of [0, 0.5, 1]) for (const heading of [-3, 0, 1.6]) for (const drop of [-3, 3]) {
      const p = pressed({ turnRate, brake, heading, sideSpeed: 6 }, drop);
      for (const v of [p.depth, p.ridge, p.left, p.right]) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); }
    }
  });
});

describe('the shape across and its age', () => {
  it('is flat in the middle, gone outside, and level where the berm ends', () => {
    expect(grooveAcross(0.05, 0.3, C.wall)).toBe(1);
    expect(grooveAcross(0.3 + C.wall / 2, 0.3, C.wall)).toBe(0);
    expect(bermAcross(0.3, 0.3, C.bermWidth)).toBe(0);
    expect(Math.max(...Array.from({ length: 50 }, (_, i) => bermAcross(0.3 + (i / 50) * C.bermWidth, 0.3, C.bermWidth)))).toBeGreaterThan(0.95);
    const e = 0.3 + C.bermWidth;
    expect(bermAcross(e, 0.3, C.bermWidth)).toBe(0);
    expect(bermAcross(e - 0.002, 0.3, C.bermWidth) / 0.002).toBeLessThan(0.3);
    expect(ridgeAcross(0, C.ridgeWidth)).toBe(1);
  });
  it('no part is thinner than the map can show (two points)', () => {
    for (const w of [C.wall, C.width, C.ridgeWidth, C.bermWidth]) expect(w).toBeGreaterThanOrEqual(2 * PRESS_TEXEL);
  });
  it('fades steadily to nothing, the berms first', () => {
    let g = 1, b = 1;
    for (let a = 0; a <= 1.2; a += 0.01) {
      const g2 = grooveLeft(a, C), b2 = bermLeft(a, C);
      expect(g2).toBeLessThanOrEqual(g); expect(b2).toBeLessThanOrEqual(b); expect(b2).toBeLessThanOrEqual(g2);
      expect(g - g2).toBeLessThan(0.05);
      g = g2; b = b2;
    }
    expect(g).toBe(0); expect(b).toBe(0);
  });
  it('every setting has a slider', () => {
    for (const k of Object.keys(C)) expect(ranges[`carve.${k}`], k).toBeDefined();
  });
});

/** Tracks with the pressed-in pieces, and a skier to move. */
function ride() {
  const material = new THREE.MeshBasicMaterial(), scene = new THREE.Scene();
  const settings = Object.create(T.tracks, { width: { value: 0.4 }, gap: { value: 0.4 } });
  const tracks = createTracks(scene, () => 0, { material, uniforms: { uTime: { value: 0 }, uFade: { value: 1 } }, settings });
  const strips = createStrips(T);
  strips.on = true;
  tracks.press(strips);
  const s = state();
  /** @type {any[]} */ const saved = [];
  return {
    tracks, strips, s, saved,
    /** @param {number} frames @param {Record<string, unknown>} [o] */
    ski(frames, o = {}) {
      for (let i = 0; i < frames; i++) {
        Object.assign(s, o);
        s.heading += s.turnRate / 60;
        s.vx = Math.sin(s.heading) * 12; s.vz = -Math.cos(s.heading) * 12;
        s.x += s.vx / 60; s.z += s.vz / 60;
        tracks.update(/** @type {any} */ ({ x: s.x, y: 0, z: s.z }), s, 1 / 60, true);
        saved.push({ ...s });
      }
    },
    /** Goes back as Rewind does, some saved moments at a time; the last one is shown as ordinary skiing. @param {number} frames @param {number} [step] */
    rewind(frames, step = 7) {
      tracks.lift();
      const to = saved.length - 1 - frames;
      for (let i = saved.length - 1; ; i = Math.max(to, i - step)) {
        Object.assign(s, saved[i]);
        tracks.update(/** @type {any} */ ({ x: s.x, y: 0, z: s.z }), s, 1 / 60, i === to);
        if (i === to) break;
      }
      saved.length = to + 1;
    },
    /** Every piece on show: where its old and new ends are. */
    pieces() {
      const { place, ridge } = strips.lists, run = strips.near(pressCorner(s.x), pressCorner(s.z), tracks.time, { start: 0, count: 0 });
      return Array.from({ length: run.count }, (_, i) => {
        const q = ((run.start + i) % PIECES) * 4, mid = (/** @type {number} */ c, /** @type {number} */ d) => (place[(q + c) * 4 + d] + place[(q + c + 1) * 4 + d]) / 2;
        return { x0: mid(0, 0), z0: mid(0, 1), x1: mid(2, 0), z1: mid(2, 1), share0: ridge[q * 2 + 1], share1: ridge[(q + 2) * 2 + 1], corners: Array.from(place.subarray(q * 4, q * 4 + 16)) };
      });
    },
  };
}

describe('the pieces', () => {
  it('share their edges round a bend, with soft ends', () => {
    const r = ride();
    r.ski(60, { turnRate: 1.8 });
    const p = r.pieces();
    expect(p.length).toBeGreaterThan(25);
    for (let i = 1; i < p.length; i++) expect(p[i].corners.slice(0, 8)).toEqual(p[i - 1].corners.slice(8));
    expect(p[0].share0).toBe(0);
    expect(p[p.length - 1].share1).toBe(0);
    expect(p.slice(1, -1).every((q) => q.share0 === 1 && q.share1 === 1)).toBe(true);
    // The newest full edge is right under the skier.
    expect(Math.hypot(p[p.length - 1].x0 - r.s.x, p[p.length - 1].z0 - r.s.z)).toBeLessThan(1e-3);
  });
  it('leave a gap under a jump, and a teleport no streak', () => {
    const r = ride();
    r.ski(40);
    const off = r.s.z;
    r.ski(30, { airborne: true, airTime: 0.5 });
    const on = r.s.z;
    r.ski(20, { airborne: false });
    r.s.x += 20;
    r.ski(20);
    for (const q of r.pieces()) {
      expect(Math.hypot(q.x1 - q.x0, q.z1 - q.z0)).toBeLessThan(1);
      if (q.x0 < 1) expect(q.z1 < off - C.soft - 0.01 && q.z0 > on + C.soft + 0.21).toBe(false);
    }
  });
  it('only the ones near the map and still alive are drawn, all in one run', () => {
    const r = ride();
    r.ski(60 * 12);
    const p = r.pieces();
    expect(p.length).toBeLessThan(PRESS_SPAN / T.tracks.segmentLength);
    expect(p[0].z0 - r.s.z).toBeGreaterThan(PRESS_SPAN / 2);
    expect(p[0].z0 - r.s.z).toBeLessThan(PRESS_SPAN / 2 + 3);
  });
  it('carry on when the ring goes round', () => {
    const r = ride();
    r.ski(60 * 90);
    expect(r.strips.laid).toBeGreaterThan(PIECES);
    const p = r.pieces();
    for (let i = 1; i < p.length; i++) expect(p[i].corners.slice(0, 8)).toEqual(p[i - 1].corners.slice(8));
  });
  it('clear away completely', () => {
    const r = ride();
    r.ski(60);
    r.tracks.clear();
    expect(r.pieces().length).toBe(0);
  });
});

describe('Rewind', () => {
  for (const [name, o] of /** @type {[string, Record<string, unknown>][]} */ ([['straight', {}], ['round a loop', { turnRate: 3 }]])) {
    it(`takes back the track ahead and carries on, ${name}`, () => {
      const r = ride();
      r.ski(200, o);
      const laid = r.strips.laid, ribbon = r.tracks.pieces;
      r.rewind(120);
      const p = r.pieces(), end = p[p.length - 1];
      expect(r.strips.laid).toBeLessThan(laid * 0.5);
      expect(r.tracks.pieces).toBeLessThan(ribbon * 0.5);
      expect(Math.hypot(end.x0 - r.s.x, end.z0 - r.s.z)).toBeLessThan(0.25);
      for (let i = 1; i < p.length; i++) expect(p[i].corners.slice(0, 8)).toEqual(p[i - 1].corners.slice(8));
      r.ski(30, o);
      const on = r.pieces();
      for (let i = 1; i < on.length; i++) expect(on[i].corners.slice(0, 8)).toEqual(on[i - 1].corners.slice(8));
      // And again, further back.
      r.rewind(60);
      expect(r.pieces().length).toBeLessThan(p.length);
    });
  }
  it('works back past a jump', () => {
    const r = ride();
    r.ski(60);
    const before = r.strips.laid;
    r.ski(30, { airborne: true });
    r.ski(60, { airborne: false });
    r.rewind(75); // back into the air
    expect(r.strips.laid).toBeGreaterThanOrEqual(before);
    expect(r.strips.laid).toBeLessThan(before + 4);
  });
  it('a lift ride over the track takes nothing back', () => {
    const r = ride();
    r.ski(200);
    r.tracks.lift();
    const laid = r.strips.laid;
    for (let i = 200; i > 0; i--) {
      const p = r.saved[i - 1], hang = state({ x: p.x, z: p.z, y: 9, vx: 0, vz: 0 });
      r.tracks.update(/** @type {any} */ (hang), hang, 1 / 60, false);
    }
    expect(r.strips.laid).toBe(laid);
  });
  it('arriving at the same place a lap later keeps the last lap’s track', () => {
    const r = ride();
    r.ski(600);
    const laid = r.strips.laid;
    r.tracks.lift();
    Object.assign(r.s, r.saved[10]);
    r.ski(5);
    expect(r.strips.laid).toBeGreaterThan(laid);
  });
  it('with "Carved tracks" off, the old ribbon stays as it always did', () => {
    const r = ride();
    r.strips.on = false;
    r.ski(200);
    const ribbon = r.tracks.pieces;
    r.rewind(120);
    expect(r.tracks.pieces).toBeGreaterThanOrEqual(ribbon);
  });
  it('tells crossing ways apart by the speed', () => {
    const trail = createTrail(), marks = { a: 0, b: 0 };
    for (let i = 0; i <= 20; i++) trail.note({ x: i / 5 - 2, y: 0, z: 0, vx: 12, vz: 0 }, i / 60, i, i);
    for (let i = 0; i <= 20; i++) trail.note({ x: 0, y: 0, z: i / 5 - 2, vx: 0, vz: 12 }, 1 + i / 60, 100 + i, 0);
    expect(trail.find({ x: 0, y: 0, z: 0, vx: 12, vz: 0 }, 0, marks)).toBe(true);
    expect(marks.a).toBeLessThan(20);
    expect(trail.find({ x: 5, y: 0, z: 5, vx: 12, vz: 0 }, 0, marks)).toBe(false);
  });
});

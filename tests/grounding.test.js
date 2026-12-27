// Puffy spray and contact shadows: which side the snow flies to, how much of
// it, that 30 and 60 fps throw the same, when it must stop, and that contact
// shadows lie on the snow round the thing they belong to.
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { tuning } from '../src/config/tuning.js';
import { offSnow, sprayAmount, sprayThrow } from '../src/look/plume.js';
import { createPuffs } from '../src/look/puffs/index.js';
import { clumpRecipe, createSpacer, flown, presence, straightAmount, swollen } from '../src/look/puffs/math.js';
import { BAND, DISC, RIM, discIndex, discPatch, rimIndex, rimPatch, stoneOutline, wallsOutline } from '../src/look/contact/patches.js';
import { createAtmosphere } from '../src/look/atmosphere/index.js';

const F = { size: 8, solid: 11, age: 6 };

const slope = (/** @type {number} */ x, /** @type {number} */ z) => 0.3 * z + 0.05 * x + Math.sin(x) * 0.1;

/** A skier's state: heading 0 goes towards -z, and right is +x. @param {object} [more] */
const skier = (more = {}) => ({ airborne: false, rail: -1, speed: 12, turnRate: 0, heading: 0, vx: 0, vz: -12, fallTimer: 0, crashed: false, ux: 0, uy: 1, uz: 0, edge: 0, slip: 0, skid: 0, sideSpeed: 0, brake: 0, powder: 0, ...more });

describe('how much', () => {
  const P = tuning.puffySpray;
  it('streaks only fast, straight and on the snow', () => {
    expect(straightAmount(skier({ speed: P.fastFrom }), 0, P)).toBe(0);
    expect(straightAmount(skier({ speed: P.fastFull }), 0, P)).toBe(1);
    expect(straightAmount(skier({ speed: 30 }), 1, P)).toBe(0);
    for (const s of [{ airborne: true }, { rail: 0 }, { fallTimer: 1 }]) expect(straightAmount(skier({ speed: 30, ...s }), 0, P)).toBe(0);
  });
  it('puffs grow and then thin out to nothing', () => {
    expect(swollen(0, P)).toBeCloseTo(P.startSize);
    expect(swollen(P.swell, P)).toBeCloseTo(1);
    expect(presence(0)).toBe(0);
    expect(presence(0.3)).toBe(1);
    expect(presence(1)).toBe(0);
    for (let t = 0.5; t < 1; t += 0.05) expect(presence(t + 0.05)).toBeLessThan(presence(t));
  });
  it('the air stops a throw after speed / drag metres', () => {
    expect(flown(6, 0, 3, 100)).toBeCloseTo(2);
    expect(flown(6, 0, 3, 0)).toBe(0);
  });
});

it('births are evenly spaced however the way is cut up', () => {
  const run = (/** @type {number[]} */ moves) => {
    const s = createSpacer(0.6), at = /** @type {number[]} */ ([]);
    let gone = 0;
    for (const m of moves) { s.step(m, (f) => at.push(gone + f * m)); gone += m; }
    return at;
  };
  const once = run([12]), many = run(Array.from({ length: 97 }, () => 12 / 97));
  expect(once.length).toBeGreaterThanOrEqual(19);
  expect(Math.abs(once.length - many.length)).toBeLessThanOrEqual(1); // the last may fall on the very end
  many.slice(0, 19).forEach((v, i) => expect(v).toBeCloseTo((i + 1) * 0.6, 6));
});

/** Skis a steady right-hand turn with the real puffs. @param {number} fps @param {number} seconds @param {(t: number, s: any) => void} [change] @param {number} [flying] 1.5 m up from this time on */
function ski(fps, seconds, change, flying = Infinity) {
  const scene = new THREE.Scene(), puffs = createPuffs(scene, tuning, slope, { amountOf: sprayAmount, throwOf: sprayThrow, offSnow });
  const kept = /** @type {any} */ (scene.children.find((o) => o.userData.puffs)).userData.puffs;
  const at = new THREE.Vector3(), v = 12, turn = 1.2, r = v / turn;
  let s = skier();
  for (let i = 0; i <= Math.round(seconds * fps); i++) {
    const t = i / fps, h = turn * t;
    at.set(r - r * Math.cos(h), 0, -r * Math.sin(h));
    at.y = slope(at.x, at.z) + (t > flying ? 1.5 : 0);
    s = skier({ turnRate: turn, heading: h, vx: v * Math.sin(h), vz: -v * Math.cos(h), edge: 0.6 });
    change?.(t, s);
    puffs.update(at, s, i ? 1 / fps : 0);
  }
  /** Each piece there now. */
  const all = () => [...kept.live].flatMap((on, i) => (on ? [kept.data.slice(i * kept.F, (i + 1) * kept.F)] : []));
  return { puffs, at, s, all, middle: new THREE.Vector3(r, 0, 0), r };
}

describe('the real puffs in a turn', () => {
  it('start on the snow and fly outwards', () => {
    const { all, middle } = ski(60, 1.2), list = all();
    expect(list.length).toBeGreaterThan(30);
    for (const d of list) {
      expect(d.every(Number.isFinite)).toBe(true);
      expect(Math.abs(d[1] - slope(d[0], d[2]))).toBeLessThan(0.2);
      expect((d[0] - middle.x) * d[3] + (d[2] - middle.z) * d[5]).toBeGreaterThan(0);
    }
  });
  it('are the same at 30, 60 and 120 fps', () => {
    const [a, b, c] = [30, 60, 120].map((fps) => ski(fps, 1.2).all());
    for (const other of [a, c]) {
      expect(Math.abs(other.length - b.length) / b.length).toBeLessThan(0.08);
      const mean = (/** @type {Float32Array[]} */ l, /** @type {number} */ k) => l.reduce((s, d) => s + d[k], 0) / l.length;
      for (const k of [0, 2]) expect(Math.abs(mean(other, k) - mean(b, k))).toBeLessThan(0.4); // where, metres
      expect(mean(other, 6)).toBeCloseTo(mean(b, 6), 1); // how old, seconds
      expect(Math.abs(mean(other, 8) / mean(b, 8) - 1)).toBeLessThan(0.05); // how big
    }
  });
  it('nothing new in the air, on a rail or tumbling through the air', () => {
    for (const how of [{ airborne: true }, { rail: 0 }, { crashed: true, fallTimer: 2, tumbling: true }]) {
      const list = ski(60, 1.2, (t, s) => { if (t > 0.8) Object.assign(s, how); }, 'tumbling' in how ? 0.8 : Infinity).all();
      expect(list.length).toBeGreaterThan(5); // what was there floats on
      expect(Math.min(...list.map((d) => d[6]))).toBeGreaterThan(0.36);
    }
  });
  it('fly outwards riding switch and drifting too', () => {
    for (const how of [(/** @type {any} */ s) => { s.heading += Math.PI; s.edge = -0.6; }, (/** @type {any} */ s) => { s.heading += 0.7; Object.assign(s, { slip: -0.7, skid: 1, sideSpeed: 7 }); }]) {
      const { all, middle } = ski(60, 1.2, (_t, s) => how(s)), list = all();
      expect(list.length).toBeGreaterThan(20);
      // Along the skis some may go either way; out of the turn nearly all.
      const out = list.filter((d) => (d[0] + d[3] * 0.1 - middle.x) ** 2 + (d[2] + d[5] * 0.1 - middle.z) ** 2 > (d[0] - middle.x) ** 2 + (d[2] - middle.z) ** 2);
      expect(out.length / list.length).toBeGreaterThan(0.95);
    }
  });
  it('a drift or hard stop throws a heavier wall than a turn', () => {
    const mean = (/** @type {Float32Array[]} */ l, /** @type {number} */ k) => l.reduce((s, d) => s + d[k], 0) / l.length;
    const turn = ski(60, 1.2).all();
    for (const how of [{ slip: -0.7, skid: 1, sideSpeed: 7 }, { turnRate: 0, brake: 1 }]) {
      const wall = ski(60, 1.2, (_t, s) => Object.assign(s, how)).all();
      expect(wall.length).toBeGreaterThan(turn.length * 1.4);
      expect(mean(wall, F.size)).toBeGreaterThan(mean(turn, F.size) * 1.2);
    }
  });
  it('powder throws a bit more, and softer', () => {
    const P = tuning.puffySpray, make = (/** @type {number} */ heavy, /** @type {number} */ powder, fallen = false) => clumpRecipe(heavy, powder, fallen, P, { puffs: 0, size: 0, out: 0, up: 0, lasts: 0, solid: 0, chunks: 0 });
    expect(make(0, 0)).toEqual({ puffs: 1, size: 1, out: 1, up: 1, lasts: 1, solid: 1, chunks: 1 });
    const deep = make(0, 1);
    for (const k of /** @type {const} */ (['puffs', 'size', 'lasts'])) expect(deep[k]).toBeGreaterThan(1);
    for (const k of /** @type {const} */ (['out', 'solid', 'chunks'])) expect(deep[k]).toBeLessThan(1);
    expect(make(1, 1).puffs).toBeGreaterThan(make(1, 0).puffs);
    const dust = make(0, 0, true);
    expect(dust.solid).toBeLessThan(1);
    expect(dust.up).toBeLessThan(1);
  });
  it('sliding after a fall raises dust all the while, rolling head over heels or not', () => {
    const list = ski(60, 1.2, (t, s) => { if (t > 0.3) Object.assign(s, { crashed: true, fallTimer: 2, turnRate: 0, edge: 0, uy: Math.cos(t * 12), uz: Math.sin(t * 12) }); }).all();
    for (const from of [0.05, 0.25, 0.45, 0.65]) expect(list.some((d) => d[F.age] >= from && d[F.age] < from + 0.2)).toBe(true);
  });
  it('a jump of more than 5 m clears it, and being pulled back by Rewind adds nothing', () => {
    const one = ski(60, 1.2);
    one.at.x += 6;
    one.puffs.update(one.at, one.s, 1 / 60);
    expect(one.all().length).toBe(0);
    for (let i = 0; i < 40; i++) {
      one.at.x -= one.s.vx / 60;
      one.at.z -= one.s.vz / 60;
      one.puffs.update(one.at, one.s, 1 / 60);
    }
    expect(one.all().length).toBe(0);
  });
  it('waiting under a menu keeps everything where it is', () => {
    const one = ski(60, 1.2), before = one.all();
    for (let i = 0; i < 20; i++) one.puffs.update(one.at, one.s, 0);
    expect(one.all()).toEqual(before);
  });
});

describe('contact shadows', () => {
  /** @param {import('../src/look/contact/patches.js').Patch} p */
  const onSnow = (p) => { for (let i = 0; i < p.at.length; i += 3) expect(p.at[i + 1]).toBeCloseTo(slope(p.at[i], p.at[i + 2]), 4); };
  it('round a tree: on the snow, and faded out at its rim', () => {
    const p = discPatch(slope, 10, -20, 1.8, 0.1, 1);
    onSnow(p);
    expect([p.at[0], p.at[2]]).toEqual([10, -20]);
    for (let i = DISC.corners - 8; i < DISC.corners; i++) expect(Math.hypot(p.shape[i * 4], p.shape[i * 4 + 1])).toBeGreaterThanOrEqual(1);
  });
  it('triangles only use corners there are', () => {
    expect(discIndex().length).toBe(DISC.triangles * 3);
    expect(Math.max(...discIndex())).toBe(DISC.corners - 1);
    expect(rimIndex().length).toBe(RIM.triangles * 3);
    expect(Math.max(...rimIndex())).toBe(RIM.corners - 1);
  });
  it('a stone\'s outline is where it goes into the snow', () => {
    // A ball of radius 1 whose middle is 0.6 under the snow: a circle of radius 0.8.
    const ball = new THREE.IcosahedronGeometry(1, 5).toNonIndexed().getAttribute('position').array;
    const m = new THREE.Matrix4().makeTranslation(3, 1.4, 4).elements;
    const edge = stoneOutline(ball, m, 3, 2, 4, 0, 0);
    for (let i = 0; i < BAND; i++) expect(Math.hypot(edge[i * 2], edge[i * 2 + 1])).toBeCloseTo(0.8, 1);
    const p = rimPatch(slope, 3, 4, edge, 0.5, 1);
    onSnow(p);
    for (let i = 0; i < BAND; i++) expect(p.shape[(RIM.corners - BAND + i) * 4]).toBe(1);
  });
  it('a building\'s outline lies on its walls, turned with it', () => {
    const straight = wallsOutline(6, 4, 0);
    for (let i = 0; i < BAND; i++) expect(Math.max(Math.abs(straight[i * 2]) / 6, Math.abs(straight[i * 2 + 1]) / 4)).toBeCloseTo(1);
    const turned = wallsOutline(6, 4, Math.PI / 2);
    expect(Math.max(...[...turned].filter((_, i) => i % 2 === 0))).toBeCloseTo(4);
    expect(Math.max(...[...turned].filter((_, i) => i % 2 === 1))).toBeCloseTo(6);
  });
});

describe('the tint and the melting distance', () => {
  it('do nothing until turned up', () => {
    const { airTintMix, airMelt } = tuning.grounding;
    expect([airTintMix, airMelt]).toEqual([0, 0]);
  });
  it('melting leaves near things alone and hides far ones, and neither changes the light', () => {
    const own = Object.create(tuning, { grounding: { value: { ...tuning.grounding } } });
    const a = createAtmosphere(own);
    a.update('morning');
    const before = [100, 4000].map((d) => a.hazeLeft(d)), light = a.skyColor.toArray();
    Object.assign(own.grounding, { airMelt: 1, airTintMix: 0.8 });
    a.update('morning');
    expect(a.hazeLeft(100)).toEqual(before[0]);
    expect(Math.max(...a.hazeLeft(4000))).toBe(0);
    expect(Math.max(...before[1])).toBeGreaterThan(0);
    expect(a.skyColor.toArray()).toEqual(light);
    expect(a.uniforms.uAirTint.value.w).toBe(0.8);
  });
});

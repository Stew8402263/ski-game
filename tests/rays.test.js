// Sunbeams: where the sun is on the screen and how the beams fade with it,
// that nothing is drawn when they're off or useless, and that shafts of light
// only stand where the sun really shines and never on jumps, landings or rails.
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { sunFade, sunOnScreen } from '../src/look/rays/sun-on-screen.js';
import { chooseShafts, gapAt, keepClear, seesSun, staysClear } from '../src/look/rays/spots.js';
import { createRays } from '../src/look/rays/index.js';
import { markSky } from '../src/look/rays/beams.js';
import { createAtmosphere } from '../src/look/atmosphere/index.js';
import { sunDirection } from '../src/look/light.js';
import { buildMountain } from '../src/world/mountain/mountain-build.js';
import { savedDressing } from '../src/world/mountain/dressing/saved.js';
import { tuningDefaults, ranges, groupLabels } from '../src/config/tuning.js';
import { raysTuning } from '../src/config/tuning-rays.js';
import { defaultGraphics } from '../src/core/graphics.js';

/** @returns {typeof tuningDefaults} */
const fresh = () => JSON.parse(JSON.stringify(tuningDefaults));
const golden = sunDirection(tuningDefaults.skyGolden.azimuth, tuningDefaults.skyGolden.elevation, { x: 0, y: 0, z: 0 });

/** A camera turned so many degrees away from golden hour's sun. @param {number} turn */
function camera(turn) {
  const c = new THREE.PerspectiveCamera(60, 1, 0.1, 1000), d = sunDirection(tuningDefaults.skyGolden.azimuth + turn, tuningDefaults.skyGolden.elevation, { x: 0, y: 0, z: 0 });
  c.position.set(5, 50, 9);
  c.lookAt(5 + d.x, 50 + d.y, 9 + d.z);
  c.updateMatrixWorld();
  return c;
}

describe('the sun on the screen', () => {
  it('is found where three.js would draw it', () => {
    const c = camera(17), at = { x: 0, y: 0 }, far = new THREE.Vector3().copy(golden).multiplyScalar(1e6).add(c.position).project(c);
    expect(sunOnScreen(c, golden, at)).toBe(at);
    expect(at.x).toBeCloseTo(far.x, 4);
    expect(at.y).toBeCloseTo(far.y, 4);
    expect(sunOnScreen(camera(180), golden, at)).toBeNull();
  });
  it('fades its beams smoothly to exactly nothing past the edge', () => {
    expect(sunFade(0, 0, 0.5)).toBe(1);
    expect(sunFade(-1, 0.4, 0.5)).toBe(1);
    expect(sunFade(0, 1.5, 0.5)).toBe(0);
    let last = 1;
    for (let x = 1; x < 1.6; x += 0.01) { const f = sunFade(x, 0, 0.5); expect(last - f).toBeGreaterThanOrEqual(0); expect(last - f).toBeLessThan(0.04); last = f; }
  });
});

describe('when beams are drawn', () => {
  /** @param {Partial<import('../src/core/graphics.js').Graphics>} on */
  function setup(on) {
    const tuning = fresh(), graphics = { ...defaultGraphics(), sky: true, rays: true, skyPreset: /** @type {const} */ ('golden'), ...on };
    const air = createAtmosphere(tuning), scene = new THREE.Scene();
    air.update(graphics.skyPreset, graphics.sky);
    const rays = createRays({ scene, renderer: /** @type {any} */ (null), tuning, graphics, air, dome: null });
    const focus = new THREE.Vector3(0, 45, 0), mesh = scene.children[0];
    return { rays, mesh, graphics, frame: (/** @type {number} */ turn, share = 1) => rays.update(camera(turn), focus, share) };
  }
  it('warms up once, then only when the sun is on or near the screen', () => {
    const s = setup({});
    s.frame(180);
    expect([s.rays.active, s.rays.strength]).toEqual([true, 0]); // the first frame makes the shaders, with no light
    expect(s.rays.color.toArray()).toEqual([0, 0, 0]);
    s.frame(180);
    expect([s.rays.active, s.rays.passes, s.mesh.visible]).toEqual([false, 0, false]);
    s.frame(10);
    expect([s.rays.active, s.rays.passes]).toEqual([true, 2]);
    const full = s.rays.strength;
    s.frame(10, 0.5);
    expect(s.rays.strength).toBeCloseTo(full / 2, 9);
  });
  it('draws nothing at all when switched off, not allowed, or under the plain sky', () => {
    for (const [on, share] of /** @type {[Partial<import('../src/core/graphics.js').Graphics>, number][]} */ ([[{ rays: false }, 1], [{ sky: false }, 1], [{}, 0]])) {
      const s = setup(on);
      for (let i = 0; i < 3; i++) s.frame(0, share);
      expect([s.rays.active, s.rays.passes, s.mesh.visible]).toEqual([false, 0, false]);
    }
  });
  it('marks the sky in the picture without touching its colours', () => {
    const m = new THREE.ShaderMaterial();
    markSky(m);
    expect([m.blendSrc, m.blendDst, m.blendSrcAlpha, m.blendDstAlpha]).toEqual([THREE.OneFactor, THREE.ZeroFactor, THREE.ZeroFactor, THREE.ZeroFactor]);
    expect(m.transparent).toBe(false);
  });
});

describe('shafts of light between the trees', () => {
  const M = buildMountain(tuningDefaults), saved = /** @type {NonNullable<typeof savedDressing>} */ (savedDressing), T = tuningDefaults.mountain, S = tuningDefaults.rays;
  /** @type {import('../src/look/rays/spots.js').SpotWorld} */
  const W = {
    heightfield: M.hf, trees: M.trees, paths: M.ground.paths, jumps: M.jumps, rails: M.rails, lines: saved.lines, kickers: saved.kickers,
    thingsNear: (x, z, r) => M.shape.treesNear?.(x, z, r) ?? [],
  };
  const shafts = chooseShafts(W, T, golden, S);
  it('are the same every time, and well spread', () => {
    expect(chooseShafts(W, T, golden, S)).toEqual(shafts);
    expect(shafts.length).toBeGreaterThan(100);
    for (const p of W.paths) expect(shafts.some((s) => p.x.some((x, i) => Math.hypot(x - s.x, p.z[i] - s.z) < 25)), p.def.name).toBe(true);
    for (const a of shafts) for (const b of shafts) if (a !== b) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThanOrEqual(S.shaftSpacing);
  });
  it('stand on the snow, in the sun, in a gap between trees', () => {
    for (const s of shafts) {
      expect(s.y).toBeCloseTo(M.hf.heightAt(s.x, s.z), 6);
      expect(seesSun(M.hf, s.x, s.y + 0.5, s.z, golden)).toBe(true);
      expect(gapAt(W, T, s.x, s.y + 0.5, s.z, golden, [])).toBeGreaterThan(0);
      expect(s.width).toBeLessThanOrEqual(S.shaftWidth);
    }
  });
  it('never cross a jump, its landing, a rail or a boulder', () => {
    const strips = keepClear(W);
    for (const s of shafts) {
      expect(staysClear(strips, s.x, s.z, s.x + golden.x * S.shaftLength, s.z + golden.z * S.shaftLength)).toBe(true);
      for (let d = 0; d < S.shaftLength; d += 2) {
        const x = s.x + golden.x * d, z = s.z + golden.z * d;
        for (const j of W.jumps) expect(Math.hypot(x - j.x, z - j.z)).toBeGreaterThan(2);
        for (const o of W.thingsNear(x, z, 0)) expect(o.trunk).not.toBe(o.radius);
      }
    }
  });
  it('need slanting light', () => expect(chooseShafts(W, T, { x: 0, y: 1, z: 0 }, S)).toEqual([]));
});

describe('the settings', () => {
  it('all have a label and a range they sit inside', () => {
    for (const [group, values] of Object.entries(raysTuning)) {
      expect(/** @type {Record<string, string>} */ (groupLabels)[group], group).toBeTruthy();
      for (const [k, v] of Object.entries(values)) {
        const r = ranges[`${group}.${k}`];
        expect(r, `${group}.${k}`).toBeTruthy();
        expect(v).toBeGreaterThanOrEqual(r[0]);
        expect(v).toBeLessThanOrEqual(r[1]);
      }
    }
  });
});

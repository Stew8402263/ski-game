// The physical sky and haze: the air's physics, what the light and haze do
// with it, and that it only recalculates when something changed.
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { RAYLEIGH, createAir, miePhase, rayleighPhase, transmittance } from '../src/look/atmosphere/air.js';
import { createAtmosphere, PRESET_GROUPS } from '../src/look/atmosphere/index.js';
import { gradeWithSky } from '../src/look/world-look.js';
import { tuningDefaults, ranges, groupLabels } from '../src/config/tuning.js';
import { defaultGraphics } from '../src/core/graphics.js';

/** @typedef {import('../src/core/graphics.js').SkyPreset} SkyPreset */
const PRESETS = /** @type {SkyPreset[]} */ (Object.keys(PRESET_GROUPS));
/** @returns {typeof tuningDefaults} */
const fresh = () => JSON.parse(JSON.stringify(tuningDefaults));
const CLEAN = { mie: 1, ozone: 1 };
const sin = (/** @type {number} */ deg) => Math.sin((deg * Math.PI) / 180);

describe('the air', () => {
  it('scatters blue more than green more than red, by about the fourth power of the wavelength', () => {
    expect(RAYLEIGH[2]).toBeGreaterThan(RAYLEIGH[1]);
    expect(RAYLEIGH[1]).toBeGreaterThan(RAYLEIGH[0]);
    expect(RAYLEIGH[2] / RAYLEIGH[0]).toBeCloseTo((680 / 440) ** 4, 0);
  });
  it('lets less light through a longer path, and turns a low sun red', () => {
    const high = transmittance(0, 1, CLEAN), mid = transmittance(0, sin(30), CLEAN), low = transmittance(0, sin(5), CLEAN);
    for (let c = 0; c < 3; c++) {
      expect(high[c]).toBeLessThan(1);
      expect(mid[c]).toBeLessThan(high[c]);
      expect(low[c]).toBeLessThan(mid[c]);
    }
    expect(low[0] / low[2]).toBeGreaterThan(2 * (high[0] / high[2]));
    expect(transmittance(3000, sin(30), CLEAN)[2]).toBeGreaterThan(mid[2]); // thinner air higher up
    expect(transmittance(1000, -0.5, CLEAN)).toEqual([0, 0, 0]); // the ground is in the way
  });
  it('spreads all the light it scatters over the whole sphere', () => {
    for (const phase of [rayleighPhase, (/** @type {number} */ c) => miePhase(c, 0.75)]) {
      let sum = 0;
      const n = 4000;
      for (let i = 0; i < n; i++) sum += phase(-1 + (2 * (i + 0.5)) / n) * 2 * Math.PI * (2 / n);
      expect(sum).toBeCloseTo(1, 2);
    }
    expect(miePhase(1, 0.75)).toBeGreaterThan(20 * miePhase(0, 0.75)); // the glow round the sun
  });
  it('the quick table agrees with the exact sums', () => {
    const air = createAir(CLEAN), out = /** @type {[number, number, number]} */ ([0, 0, 0]);
    for (const deg of [5, 13, 33, 57]) {
      air.sunAt(2500, sin(deg), out);
      const exact = transmittance(2500, sin(deg), CLEAN);
      for (let c = 0; c < 3; c++) expect(Math.abs(out[c] - exact[c])).toBeLessThan(0.02);
    }
  });
});

describe.each(PRESETS)('the %s sky', (preset) => {
  const a = createAtmosphere(fresh());
  a.update(preset);
  const S = tuningDefaults[PRESET_GROUPS[preset]];
  it('is bluer overhead than at the horizon, and brighter towards the sun', () => {
    const up = a.skyRadiance({ x: 0, y: 1, z: 0 }, new THREE.Color());
    const side = a.skyRadiance({ x: 1, y: 0, z: 0 }, new THREE.Color());
    expect(up.b / up.r).toBeGreaterThan(1.2 * (side.b / side.r));
    expect(up.b).toBeGreaterThan(up.g);
    expect(up.g).toBeGreaterThan(up.r);
    const s = a.sunDir, near = a.skyRadiance(s, new THREE.Color());
    const far = a.skyRadiance({ x: -s.x, y: s.y, z: -s.z }, new THREE.Color());
    expect(near.r).toBeGreaterThan(far.r);
  });
  it('gives a sun and shade the lights can use', () => {
    expect(a.sunDir.length()).toBeCloseTo(1, 6);
    expect(a.sunDir.y).toBeCloseTo(sin(S.elevation), 6);
    expect(Math.max(...a.sunColor.toArray())).toBeCloseTo(1, 6);
    expect(a.sunColor.r).toBeGreaterThan(a.sunColor.b); // never colder than white
    expect(a.skyColor.b).toBeGreaterThan(1.5 * a.skyColor.r); // blue shade
    for (const v of [...a.skyColor.toArray(), ...a.horizonColor.toArray(), ...a.groundBounce.toArray()]) expect(v > 0 && v < 10).toBe(true);
  });
  it('keeps near things clear and turns far ones blue', () => {
    expect(a.hazeLeft(0)).toEqual([1, 1, 1]);
    let last = [1, 1, 1];
    for (let d = 10; d <= 1500; d += 10) {
      const left = a.hazeLeft(d);
      for (let c = 0; c < 3; c++) expect(left[c]).toBeLessThan(last[c]);
      expect(left[2]).toBeLessThan(left[1]); // blue is replaced by the sky's blue first
      expect(left[1]).toBeLessThan(left[0]);
      last = left;
    }
    for (const v of a.hazeLeft(100)) expect(v).toBeGreaterThan(0.85);
    expect(a.hazeLeft(1100)[2]).toBeLessThan(0.4);
    // The added light is blue on average, all the way round.
    expect(a.horizonColor.b).toBeGreaterThan(a.horizonColor.r);
  });
});

describe('low sun', () => {
  it('golden hour has the warmest sunlight, midday the whitest', () => {
    const a = createAtmosphere(fresh());
    const warm = Object.fromEntries(PRESETS.map((p) => { a.update(p); return [p, a.sunColor.r / a.sunColor.b]; }));
    expect(warm.golden).toBeGreaterThan(warm.morning * 1.3);
    expect(warm.morning).toBeGreaterThan(warm.midday);
  });
});

describe('recalculating', () => {
  it('only when the preset or a slider changes, and the table only when the sun or air changes', () => {
    const t = fresh(), a = createAtmosphere(t);
    a.update('morning');
    const first = [a.version, a.tables];
    for (let i = 0; i < 5; i++) a.update('morning', i % 2 === 0);
    expect([a.version, a.tables]).toEqual(first);
    a.update('golden');
    expect([a.version, a.tables]).toEqual([first[0] + 1, first[1] + 1]);
    t.sky.haze += 10;
    a.update('golden');
    expect([a.version, a.tables]).toEqual([first[0] + 2, first[1] + 1]);
    t.skyGolden.elevation += 5;
    a.update('golden');
    expect([a.version, a.tables]).toEqual([first[0] + 3, first[1] + 2]);
  });
  it('gives the same sky every time', () => {
    const a = createAtmosphere(fresh()), b = createAtmosphere(fresh());
    a.update('golden'); a.update('morning'); b.update('morning');
    expect(a.skyColor.toArray()).toEqual(b.skyColor.toArray());
    expect(a.uniforms.uAirTable.value.image).toEqual(b.uniforms.uAirTable.value.image);
  });
});

describe('giving materials the haze', () => {
  const a = createAtmosphere(fresh());
  it('keeps what a material already changes, and never does it twice', () => {
    const m = new THREE.MeshLambertMaterial();
    m.onBeforeCompile = (s) => { s.vertexShader += '// mine'; };
    m.customProgramCacheKey = () => 'mine';
    expect(a.attach(m)).toBe(true);
    expect(a.attach(m)).toBe(false);
    expect(m.customProgramCacheKey()).toBe('air|mine');
    const s = /** @type {any} */ ({ uniforms: {}, vertexShader: THREE.ShaderLib.lambert.vertexShader, fragmentShader: THREE.ShaderLib.lambert.fragmentShader });
    m.onBeforeCompile(s, /** @type {any} */ (null));
    expect(s.vertexShader).toContain('// mine');
    expect(s.vertexShader).toContain('vAirRay = mvPosition.xyz');
    expect(s.fragmentShader.match(/#include <fog_fragment>/g)).toHaveLength(1); // three.js's own, for when the switch is off
    expect(s.uniforms.uAirHaze).toBe(a.uniforms.uAirHaze); // shared, so changes are live
  });
  it('tells apart plain materials with different changes, and leaves the rest alone', () => {
    const one = new THREE.MeshBasicMaterial(), two = new THREE.MeshBasicMaterial();
    two.onBeforeCompile = (s) => { s.fragmentShader += '// two'; };
    a.attach(one); a.attach(two);
    expect(one.customProgramCacheKey()).not.toBe(two.customProgramCacheKey());
    expect(a.attach(new THREE.ShaderMaterial())).toBe(false);
    expect(a.attach(new THREE.MeshBasicMaterial({ fog: false }))).toBe(false);
  });
});

describe('settings', () => {
  it('the picture\'s brightness follows the switch, and the saved sliders stay as they were', () => {
    const t = fresh(), g = { ...defaultGraphics(), sky: false, gma: false, powder: false }, G = gradeWithSky(t, g).lookGrade;
    expect(G.exposure).toBe(t.lookGrade.exposure);
    g.sky = true;
    g.skyPreset = 'golden';
    expect(G.exposure).toBe(t.skyGolden.exposure);
    expect(G.brightest).toBe(t.sky.brightest);
    expect(G.dither).toBe(t.lookGrade.dither);
    expect(t).toEqual(tuningDefaults);
  });
  it('every number has a slider that covers it, in a named folder', () => {
    for (const group of /** @type {const} */ (['sky', ...Object.values(PRESET_GROUPS)])) {
      expect(groupLabels[/** @type {keyof typeof groupLabels} */ (group)]).toBeTruthy();
      for (const [k, v] of Object.entries(tuningDefaults[group])) {
        const r = ranges[`${group}.${k}`];
        expect(r, `${group}.${k}`).toBeTruthy();
        expect(v >= r[0] && v <= r[1], `${group}.${k}`).toBe(true);
      }
    }
  });
});

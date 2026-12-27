// Light from the sky: the capture's directions and light, that it follows the
// sky and leaves things alone when off, and the curve that keeps texture in
// bright snow.
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { SIZES, capture, createCapture, faceDirection, lightOn, pixelAt, skyline } from '../src/look/ibl/environment.js';
import { createIbl, iblPreset } from '../src/look/ibl/index.js';
import { createAtmosphere } from '../src/look/atmosphere/index.js';
import { snowCurve } from '../src/look/composite.js';
import { skyWithIbl, snowTone } from '../src/look/world-look.js';
import { createFigure, figureGeometry } from '../src/look/skier-figure.js';
import { tuningDefaults, ranges, groupLabels } from '../src/config/tuning.js';
import { iblTuning } from '../src/config/tuning-ibl.js';
import { defaultGraphics } from '../src/core/graphics.js';

/** @returns {typeof tuningDefaults} */
const fresh = () => JSON.parse(JSON.stringify(tuningDefaults));
const PRESETS = /** @type {const} */ (['morning', 'midday', 'golden']);
const SKIES = /** @type {const} */ ([...PRESETS, 'plain']);

/** Everything the light needs, for one sky. @param {typeof SKIES[number]} name */
function setup(name) {
  const t = fresh(), graphics = { ...defaultGraphics(), ibl: true, sky: name !== 'plain', gma: false }; // the sky's own colours; GMA's are in snowlook.test.js
  if (name !== 'plain') graphics.skyPreset = name;
  const scene = new THREE.Scene(), ibl = createIbl(scene, t, graphics), air = createAtmosphere(skyWithIbl(t, graphics));
  const sun = new THREE.DirectionalLight(), hemi = new THREE.HemisphereLight(), dir = new THREE.Vector3();
  const frame = () => {
    air.update(graphics.skyPreset, graphics.sky);
    dir.copy(air.sunDir);
    sun.color.copy(air.sunColor);
    sun.intensity = air.sunIntensity;
    if (!graphics.sky) { sun.color.setHex(t.lookLight.sunColor); sun.intensity = t.lookLight.sunIntensity; }
    hemi.color.setHex(t.lookLight.skyColor);
    hemi.intensity = t.lookLight.skyIntensity;
    ibl.update(sun, hemi, dir, graphics.sky ? air : null);
  };
  frame();
  return { t, graphics, scene, ibl, air, sun, hemi, dir, frame, on: (/** @type {number[]} */ n) => lightOn(ibl.probe.sh.coefficients, n[0], n[1], n[2]) };
}

describe('the capture', () => {
  it('finds each pixel again from its direction', () => {
    const d = new Float64Array(3), n = 8;
    for (let f = 0; f < 6; f++) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      faceDirection(f, (2 * (i + 0.5)) / n - 1, (2 * (j + 0.5)) / n - 1, d);
      expect(Math.hypot(d[0], d[1], d[2])).toBeCloseTo(1, 9);
      expect(pixelAt(d[0], d[1], d[2], n)).toBe((f * n + j) * n + i);
    }
  });
  it('lights evenly under an even sky, and its blurred copies keep the brightness', () => {
    const c = createCapture();
    capture(c, (_x, _y, _z, out, i) => { out[i] = 0.5; out[i + 1] = 1; out[i + 2] = 2; }, [0.5, 1, 2], 0);
    const sh = Array.from({ length: 9 }, (_, i) => ({ x: c.sky[i * 3] + 0.5 * c.ground[i], y: c.sky[i * 3 + 1] + c.ground[i], z: c.sky[i * 3 + 2] + 2 * c.ground[i] }));
    for (const n of [[0, 1, 0], [0, -1, 0], [0.6, 0, 0.8]]) lightOn(sh, n[0], n[1], n[2]).forEach((v, i) => expect(v).toBeCloseTo(Math.PI * [0.5, 1, 2][i], 1));
    c.levels.forEach((l, k) => { expect(l.length).toBe(6 * SIZES[k] ** 2 * 3); expect(l[1]).toBeCloseTo(1, 5); });
  });
  it('blurs more at each level', () => {
    const c = createCapture();
    capture(c, (_x, y, _z, out, i) => { out[i] = out[i + 1] = out[i + 2] = y > 0.8 ? 1 : 0; }, [0, 0, 0], 1);
    const top = c.levels.map((l) => Math.max(...l));
    for (let i = 2; i < top.length; i++) expect(top[i]).toBeLessThanOrEqual(top[i - 1] + 1e-6);
    expect(top[top.length - 1]).toBeLessThan(0.6);
  });
  it('has a skyline of low mountains that joins up all round', () => {
    for (let a = -3.14; a < 3.14; a += 0.05) { const h = skyline(Math.cos(a), Math.sin(a)); expect(h).toBeGreaterThan(0.02); expect(h).toBeLessThan(0.18); }
    expect(skyline(-1, 1e-9)).toBeCloseTo(skyline(-1, -1e-9), 6);
  });
});

describe.each(SKIES)('light from the %s sky', (name) => {
  const s = setup(name);
  it('lights level ground as much as the sky does, and is never negative', () => {
    const up = s.on([0, 1, 0]), sky = name === 'plain' ? s.hemi.color.clone().multiplyScalar(s.hemi.intensity) : s.air.skyColor, k = iblPreset(s.t, s.graphics).sky;
    [sky.r, sky.g, sky.b].forEach((v, i) => expect(Math.abs(up[i] / (v * k) - 1)).toBeLessThan(name === 'plain' ? 0.35 : 0.15));
    for (let y = -1; y <= 1; y += 0.25) for (let a = 0; a < 6.3; a += 0.4) {
      const r = Math.sqrt(1 - y * y);
      for (const v of s.on([Math.cos(a) * r, y, Math.sin(a) * r])) expect(v).toBeGreaterThan(0);
    }
  });
  it('is blue in the shade, and stronger on the side towards the sun', () => {
    const up = s.on([0, 1, 0]), f = Math.hypot(s.dir.x, s.dir.z), sum = (/** @type {number[]} */ v) => v[0] + v[1] + v[2];
    expect(up[2]).toBeGreaterThan(1.3 * up[0]);
    const to = s.on([(0.6 * s.dir.x) / f, 0.8, (0.6 * s.dir.z) / f]), off = s.on([(-0.6 * s.dir.x) / f, 0.8, (-0.6 * s.dir.z) / f]);
    expect(sum(to)).toBeGreaterThan(1.1 * sum(off));
  });
  it('is captured once, and again only when a setting changes', () => {
    for (let i = 0; i < 5; i++) s.frame();
    expect(s.ibl.version).toBe(1);
    iblPreset(s.t, s.graphics).bounce += 0.1;
    s.frame();
    s.frame();
    expect(s.ibl.version).toBe(2);
  });
  it('replaces the plain sky light, and hands it back when switched off', () => {
    const map = s.ibl.uniforms.uIblMap.value;
    expect([s.hemi.visible, s.ibl.probe.visible, s.ibl.uniforms.uIblOn.value]).toEqual([false, true, 1]);
    s.graphics.ibl = false;
    s.frame();
    expect([s.hemi.visible, s.ibl.probe.visible, s.ibl.uniforms.uIblOn.value]).toEqual([true, false, 0]);
    if (name !== 'plain') {
      const plain = createAtmosphere(fresh());
      plain.update(name);
      expect(s.sun.intensity).toBe(plain.sunIntensity);
      expect(s.air.sunDir.toArray()).toEqual(plain.sunDir.toArray());
      expect(s.air.skyColor.toArray()).toEqual(plain.skyColor.toArray());
    }
    s.graphics.ibl = true;
    s.frame();
    expect(s.ibl.uniforms.uIblMap.value).toBe(map);
  });
  it('keeps the order of brightnesses in the picture, and never quite reaches white', () => {
    const tone = snowTone(s.t, s.graphics);
    let last = 0;
    for (let v = 0.01; v <= 1.5; v += 0.01) { const y = snowCurve(v, tone); expect(y).toBeGreaterThan(last); expect(y).toBeLessThan(1); last = y; }
  });
});

describe('the skier', () => {
  it('wears a mirrored visor only while the light comes from the sky', () => {
    const F = tuningDefaults.lookSkier, plain = figureGeometry(F).head, visor = figureGeometry(F, true).head;
    expect(plain.getAttribute('lens')).toBeUndefined();
    const lens = visor.getAttribute('lens'), p = visor.getAttribute('position');
    let n = 0;
    for (let i = 0; i < lens.count; i++) if (lens.getX(i)) { n++; expect(p.getZ(i)).toBeLessThan(0); }
    expect(n).toBeGreaterThan(100);
    expect(n / 3).toBeLessThan(200); // triangles
  });
  it('keeps the plain material in the look lab, where nothing hands it the sky', () => {
    const m = /** @type {THREE.Material} */ (createFigure(tuningDefaults.lookSkier).model.head.material);
    expect(m.onBeforeCompile).toBe(THREE.Material.prototype.onBeforeCompile);
  });
});

it('every setting has a slider, and every group a name', () => {
  for (const [g, set] of Object.entries(iblTuning)) {
    expect(/** @type {Record<string, string>} */ (groupLabels)[g]).toBeTruthy();
    for (const [k, v] of Object.entries(set)) {
      const r = ranges[`${g}.${k}`];
      expect(r, `${g}.${k}`).toBeTruthy();
      expect(v).toBeGreaterThanOrEqual(r[0]);
      expect(v).toBeLessThanOrEqual(r[1]);
    }
  }
});

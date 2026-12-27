// Deep powder snow: the soft patterns (look/splat/powder-maps.js), the numbers
// handed to the shader (powder.js), GMA's colours (look/ibl/gma.js and the
// stand-ins in world-look.js), and that every slider is left as it was saved.
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { waves, softHeights, softLayer } from '../src/look/splat/powder-maps.js';
import { snowLayer } from '../src/look/splat/layers.js';
import { packSlopes } from '../src/look/snow-maps.js';
import { createPowder } from '../src/look/splat/powder.js';
import { carveColor, powderPars, softLight } from '../src/look/splat/powder-glsl.js';
import { createAirTint, gmaNow, iblWithGma } from '../src/look/ibl/gma.js';
import { gradeWithSky, skyWithIbl, snowTone } from '../src/look/world-look.js';
import { snowlookRanges, snowlookTuning } from '../src/config/tuning-snowlook.js';
import { tuning } from '../src/config/tuning.js';

const N = 128;
/** The switches, on unless told otherwise. @param {object} [more] */
const flags = (more = {}) => /** @type {import('../src/core/graphics.js').Graphics} */ (/** @type {unknown} */ ({ sky: true, ibl: true, skyPreset: 'morning', powder: true, gma: true, carve: true, ...more }));
const PRESETS = /** @type {const} */ ([['morning', 'skyMorning', 'iblMorning'], ['midday', 'skyMidday', 'iblMidday'], ['golden', 'skyGolden', 'iblGolden']]);

/** @param {any} light one time of day in a stand-in; the saved groups have no such number */
const shadeTint = (light) => light.skyTint;

/** The biggest step between neighbours: inside the tile, and across its edges. @param {ArrayLike<number>} a @param {number} n @param {number} [stride] @param {number} [from] */
function steps(a, n, stride = 1, from = 0) {
  let inside = 0, seam = 0;
  const at = (/** @type {number} */ i, /** @type {number} */ j) => a[(j * n + i) * stride + from];
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n - 1; i++) inside = Math.max(inside, Math.abs(at(i + 1, j) - at(i, j)), Math.abs(at(j, i + 1) - at(j, i)));
    seam = Math.max(seam, Math.abs(at(0, j) - at(n - 1, j)), Math.abs(at(j, 0) - at(j, n - 1)));
  }
  return { inside, seam };
}

describe('soft patterns', () => {
  it('waves average out to nothing, are as strong as promised, and are the same every time', () => {
    const o = { from: 4, to: 12, turn: 0.5, spread: 0.8, falloff: 1, count: 40, seed: 5 }, a = waves(N, o);
    let sum = 0, square = 0;
    for (const v of a) { sum += v; square += v * v; }
    expect(Math.abs(sum / a.length)).toBeLessThan(0.02);
    expect(Math.sqrt(square / a.length)).toBeCloseTo(0.4, 1);
    expect(waves(N, o)).toEqual(a);
  });
  it('join up without a seam', () => {
    const { ripple, streak } = softHeights(N), { data } = softLayer(N);
    for (const s of [steps(ripple, N), steps(streak, N), steps(data, N, 4, 0), steps(data, N, 4, 1)]) {
      expect(s.inside).toBeGreaterThan(0);
      expect(s.seam).toBeLessThanOrEqual(s.inside * 1.1);
    }
  });
  it('the soft layer keeps the cloudy patches, and its specks are softer than the needles', () => {
    const soft = softLayer(N), plain = snowLayer(N);
    expect(soft.data.length).toBe(plain.data.length);
    expect(soft.slopeMax).toBeGreaterThan(0);
    let marks = 0;
    for (let k = 0; k < soft.data.length; k += 4) { if (soft.data[k + 2] !== plain.data[k + 2]) throw new Error('clouds moved'); if (soft.data[k + 3] > 20) marks++; }
    expect(marks).toBeGreaterThan(0);
    expect(steps(soft.data, N, 4, 3).inside).toBeLessThan(steps(plain.data, N, 4, 3).inside);
  });
});

describe('the shader', () => {
  it("still finds three.js's light sum to soften", () => {
    expect(softLight).not.toBe(THREE.ShaderChunk.lights_lambert_pars_fragment);
    expect(softLight).toContain('uPowder.y');
  });
  it('reads the snow-depth map three times, and only where there is one', () => {
    const glsl = carveColor(true);
    expect(glsl.match(/pressAt\(/g)?.length).toBe(3);
    expect(glsl).toContain('uPressMap.w');
    expect(powderPars).toContain('uCarve');
  });
});

describe('the numbers for the shader', () => {
  const plain = new THREE.Texture(), made = new THREE.DataTexture();
  /** @param {object} more */
  function run(more) {
    const snow = { uRelief: { value: plain }, uTile: { value: 7 }, uRipple: { value: 0.11 }, uStreaks: { value: 0.22 } };
    const p = createPowder(tuning, flags(more), () => made, 64);
    p.update(/** @type {any} */ (snow), null, plain);
    return { snow, u: p.uniforms };
  }
  it('off, the plain snow keeps its own numbers and pattern', () => {
    const { snow, u } = run({ powder: false, carve: false });
    expect(snow).toEqual({ uRelief: { value: plain }, uTile: { value: 7 }, uRipple: { value: 0.11 }, uStreaks: { value: 0.22 } });
    expect(u.uPowder.value.x).toBe(0);
    expect(u.uCarve.value.x).toBe(0);
    expect(u.uCarve.value.y).toBe(0);
  });
  it('on, the soft pattern takes over, at the height of the slider', () => {
    const { snow, u } = run({}), soft = packSlopes(softHeights(64), 64);
    expect(snow.uRelief.value).toBe(made);
    expect(snow.uRipple.value).toBeCloseTo((soft.rippleMax * tuning.snowlook.ripples) / 100 / 7, 6);
    expect(u.uPowder.value.x).toBe(1);
  });
  it('tracks are as deep as the Deep powder sliders say, in metres', () => {
    const { u } = run({ powder: false }), D = tuning.powder;
    expect(u.uCarve.value.x).toBeCloseTo((D.carveDepth * D.depth) / 100, 6);
    expect(u.uCarve.value.y).toBeCloseTo((D.bermHeight * D.depth) / 100, 6);
  });
});

describe("GMA's colours", () => {
  it('off, everything reads the saved sliders', () => {
    const f = flags({ gma: false, powder: false }), light = iblWithGma(tuning, f), grade = gradeWithSky(tuning, f).lookGrade, sky = skyWithIbl(tuning, f);
    expect(light.ibl.skierLight).toBe(tuning.ibl.skierLight);
    expect(grade.brightest).toBe(tuning.sky.brightest);
    expect(grade.darkest).toBe(tuning.sky.darkest);
    expect(sky.sky.hazeBlue).toBe(tuning.sky.hazeBlue);
    for (const [preset, S, I] of PRESETS) {
      f.skyPreset = preset;
      for (const k of /** @type {const} */ (['sunTint', 'lean', 'exposure', 'snowContrast'])) expect(light[I][k]).toBe(tuning[I][k]);
      expect(shadeTint(light[I])).toBe(0xffffff);
      for (const k of /** @type {const} */ (['dust', 'sunlight', 'skylight'])) expect(sky[S][k]).toBe(tuning[S][k]);
      expect(sky[S].haze).toBe(tuning[S].haze * tuning.powder.haze);
      expect(grade.exposure).toBe(tuning[S].exposure);
      expect(grade.contrast).toBe(tuning[S].contrast);
    }
    expect(snowTone(tuning, f).from).toBe(tuning.ibl.snowFrom);
  });
  it('on, they come from the gma sliders, live, and no saved slider moves', () => {
    const saved = JSON.stringify(tuning), f = flags(), light = iblWithGma(tuning, f), grade = gradeWithSky(tuning, f).lookGrade, sky = skyWithIbl(tuning, f);
    expect(grade.brightest).toBe(tuning.gma.brightest);
    expect(shadeTint(light.iblMorning)).toBe(tuning.gmaMorning.skyTint);
    expect(sky.skyMorning.sunlight).toBeCloseTo(tuning.skyMorning.sunlight * tuning.gmaMorning.sunlight, 9);
    expect(snowTone(tuning, f).at).toBe(tuning.gma.snowAt);
    f.gma = false;
    expect(shadeTint(light.iblMorning)).toBe(0xffffff);
    expect(JSON.stringify(tuning)).toBe(saved);
  });
  it('the plain sky is left alone', () => {
    const f = flags({ sky: false });
    expect(gmaNow(tuning, f)).toBe(null);
    expect(gradeWithSky(tuning, f).lookGrade.brightest).toBe(tuning.lookGrade.brightest);
  });
  it('Powder snow alone only keeps snow from turning pure white', () => {
    const grade = gradeWithSky(tuning, flags({ gma: false })).lookGrade;
    expect(grade.brightest).toBe(Math.min(tuning.sky.brightest, tuning.snowlook.whitest));
    expect(grade.exposure).toBe(tuning.skyMorning.exposure);
  });
  it('the tint of sky and haze comes off again before light is taken from the sky', () => {
    const v = () => ({ value: new THREE.Vector3(0.2, 0.3, 0.4) }), air = { version: 1, uniforms: { uAirGain: v(), uAirGlow: v(), uAirBlue: v() } }, f = flags();
    const tint = createAirTint(/** @type {any} */ (air), tuning, f), gain = air.uniforms.uAirGain.value;
    for (let i = 0; i < 3; i++) {
      tint.clear();
      expect(gain.toArray()).toEqual([0.2, 0.3, 0.4]);
      tint.tint();
      expect(gain.x).not.toBe(0.2);
    }
    // Worked out afresh: the new numbers count.
    air.version = 2; gain.set(1, 1, 1);
    tint.clear();
    expect(gain.toArray()).toEqual([1, 1, 1]);
    f.gma = false;
    tint.tint();
    expect(gain.toArray()).toEqual([1, 1, 1]);
  });
});

it('every slider has a range that holds its value', () => {
  for (const [group, values] of Object.entries(snowlookTuning)) {
    for (const [key, value] of Object.entries(values)) {
      const r = snowlookRanges[`${group}.${key}`];
      expect(r, `${group}.${key}`).toBeDefined();
      expect(value).toBeGreaterThanOrEqual(r[0]);
      expect(value).toBeLessThanOrEqual(r[1]);
    }
  }
});

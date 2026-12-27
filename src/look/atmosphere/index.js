// One physical model of the air for the sky, the distance haze and the
// light, so they always agree. From the sun's height it works out the sky's
// colours (sky-table.js), the sun's colour after crossing the air, and the
// blue light the sky sends into the shade. It only recalculates when the
// preset or a slider changes.
import * as THREE from 'three';
import { sunDirection } from '../light.js';
import { createAir, lossAt, miePhase, transmittance } from './air.js';
import { createSkyTable } from './sky-table.js';
import { airGlsl, createAttach, createUniforms } from './shader.js';

/** @typedef {import('./air.js').RGB} RGB */
/** @typedef {import('../../config/tuning.js').Tuning} Tuning */
/** @typedef {import('../../core/graphics.js').SkyPreset} SkyPreset */

/**
 * What everything else may use. Colours are linear. Brightness is in the same
 * units as three.js lights: a surface facing the sun shows
 * `its colour × sunColor × sunIntensity / π`.
 * Read the objects live: they are updated in place, never replaced.
 * @typedef {object} Atmosphere
 * @property {SkyPreset} preset the sky showing now
 * @property {THREE.Vector3} sunDir towards the sun, length 1, world space
 * @property {THREE.Color} sunColor sunlight's colour, brightest channel 1
 * @property {number} sunIntensity for a DirectionalLight
 * @property {THREE.Color} skyColor all the light the sky dome sends onto level ground (for a white HemisphereLight of intensity 1; can be over 1)
 * @property {THREE.Color} horizonColor the sky at the horizon all the way round, averaged (sky light, before the soft limit in `airSky`)
 * @property {THREE.Color} groundBounce the light level snow throws back up, in the same units as skyColor
 * @property {(dir: { x: number, y: number, z: number }, out: THREE.Color) => THREE.Color} skyRadiance the sky's light from a
 *   direction, without the sun's disc; below the horizon it settles to the horizon's. Matches `airSkyLight` in the shader. The look's own tint isn't in it, so it never colours what the sky lights
 * @property {number} version goes up whenever anything above changed: redo work made from the sky when it does
 * @property {number} tables how many times the sky's table has been worked out
 * @property {import('./shader.js').AirUniforms} uniforms shared uniform objects: put these same objects in your shader
 * @property {string} glsl declares the sky's uniforms and `airSkyLight(dir)`, `airSky(dir)`, `airDither(colour)`
 * @property {(material: THREE.Material) => boolean} attach gives a built-in material the haze (once; false if it has it or has no fog)
 * @property {(metres: number, out?: RGB) => RGB} hazeLeft how much of a thing's own colour is left at a distance, 0..1
 * @property {(preset: SkyPreset, on?: boolean) => void} update each frame: follows the switches and sliders
 */

/** The settings group of each preset. */
export const PRESET_GROUPS = /** @type {const} */ ({ morning: 'skyMorning', midday: 'skyMidday', golden: 'skyGolden' });

/** How bright a colour looks. @param {ArrayLike<number>} c */
const brightness = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

/** Holds a colour softly under 1 without changing its hue (`airSoft` in the shader). @param {number[]} v */
export function soft(v) {
  const top = Math.max(...v, 1e-4), k = (1 - Math.exp(-top)) / top;
  return v.map((x) => x * k);
}

/**
 * Which height in the sky to show for a direction: near its own height up
 * high, and never quite down to the horizon below it (the shader's `up` does
 * the same). @param {number} y the direction's upward part @param {number} spread
 */
export const softUp = (y, spread) => Math.min(1, (y + Math.sqrt(y * y + spread * spread)) / 2);

/** Share of light fresh snow throws back. */
const SNOW = 0.85;

/** @param {Tuning} tuning read live @returns {Atmosphere} */
export function createAtmosphere(tuning) {
  const S = tuning.sky, G = tuning.grounding, table = createSkyTable(), uniforms = createUniforms(table.texture);
  /** The parts that don't depend on the sun, kept for each mix of dust and ozone used. @type {Map<string, import('./air.js').Air>} */ const airs = new Map();
  /** The numbers the current colours were made from: everything, and those the sky's table depends on. */
  const used = new Float64Array(40).fill(NaN);
  let madeFor = '', spread = 0;
  const haze = /** @type {RGB} */ ([0, 0, 0]), clear = /** @type {RGB} */ ([0, 0, 0]), dust = /** @type {RGB} */ ([0, 0, 0]);
  const around = (/** @type {{ x: number, z: number }} */ d) =>
    (d.x * uniforms.uAirSunFlat.value.x + d.z * uniforms.uAirSunFlat.value.y) / Math.max(1e-4, Math.hypot(d.x, d.z));

  /** @type {Atmosphere} */
  const a = {
    preset: 'morning', sunDir: new THREE.Vector3(0, 1, 0), sunColor: new THREE.Color(1, 1, 1), sunIntensity: 1,
    skyColor: new THREE.Color(), horizonColor: new THREE.Color(), groundBounce: new THREE.Color(),
    version: 0, tables: 0, uniforms, glsl: airGlsl, attach: createAttach(uniforms),
    skyRadiance(dir, out) {
      const s = a.sunDir, g = uniforms.uAirGain.value, w = uniforms.uAirGlow.value;
      table.sample(around(dir), softUp(dir.y, spread), clear, dust);
      const glow = miePhase(dir.x * s.x + dir.y * s.y + dir.z * s.z, S.glow);
      return out.setRGB(clear[0] * g.x + dust[0] * w.x * glow, clear[1] * g.y + dust[1] * w.y * glow, clear[2] * g.z + dust[2] * w.z * glow);
    },
    hazeLeft(metres, out = [0, 0, 0]) {
      const d = metres > 0 ? (metres * metres) / (metres + S.hazeNear) : 0;
      for (let i = 0; i < 3; i++) out[i] = Math.exp(-haze[i] * d);
      if (G.airMelt > 0) {
        const t = Math.min(1, Math.max(0, (metres - G.airMeltFrom) / Math.max(1, G.airMeltTo - G.airMeltFrom)));
        for (let i = 0; i < 3; i++) out[i] *= 1 - G.airMelt * t * t * (3 - 2 * t);
      }
      return out;
    },
    update(preset, on = true) {
      uniforms.uAirOn.value = on ? 1 : 0;
      if (follow(preset)) { make(tuning[PRESET_GROUPS[preset]]); a.preset = preset; a.version++; }
    },
  };

  /** Whether the preset or any slider changed since last time. @param {SkyPreset} preset */
  function follow(preset) {
    let changed = false, i = 0;
    const P = /** @type {Record<string, number>} */ (/** @type {unknown} */ (tuning[PRESET_GROUPS[preset]]));
    const look = (/** @type {number} */ v) => { if (used[i] !== v) { used[i] = v; changed = true; } i++; };
    for (const k in P) look(P[k]);
    for (const k in S) look(/** @type {Record<string, number>} */ (S)[k]);
    look(G.airTint); look(G.airTintMix); look(G.airMelt); look(G.airMeltFrom); look(G.airMeltTo);
    return changed || preset !== a.preset;
  }

  /** Works everything out again. @param {import('../../config/tuning-sky.js').SkyPresetTuning} P */
  function make(P) {
    const mix = { mie: P.dust, ozone: P.ozone }, mixKey = `${mix.mie},${mix.ozone}`;
    let air = airs.get(mixKey);
    if (!air) {
      if (airs.size > 8) airs.clear(); // a slider being dragged
      airs.set(mixKey, air = createAir(mix));
    }
    sunDirection(P.azimuth, P.elevation, a.sunDir);
    const s = a.sunDir, flat = Math.hypot(s.x, s.z) || 1;
    const airUp = Math.sin((Math.max(0.5, P.elevation - P.lower) * Math.PI) / 180);
    uniforms.uAirSun.value.copy(s);
    uniforms.uAirSunFlat.value.set(s.x / flat, s.z / flat);
    uniforms.uAirG.value = S.glow;
    spread = P.horizonSoft;
    uniforms.uAirSpread.value = P.horizonSoft * P.horizonSoft;
    const key = [mixKey, S.altitude, P.elevation - P.lower].join();
    if (key !== madeFor) { table.compute(air, airUp, S.altitude); madeFor = key; a.tables++; }

    // The sunlight that gets through, and the camera's white balance, which the sky gets too.
    const sun = transmittance(S.altitude, airUp, mix), top = Math.max(...sun, 1e-6);
    const balance = sun.map((v) => Math.pow(top / Math.max(v, 1e-6), P.balance));
    const seen = sun.map((v, i) => v * balance[i]), peak = Math.max(...seen, 1e-6);
    a.sunColor.setRGB(seen[0] / peak, seen[1] / peak, seen[2] / peak);
    a.sunIntensity = P.sunlight;
    const gain = (P.sunlight / peak) * P.skylight;
    uniforms.uAirGain.value.set(balance[0] * gain, balance[1] * gain, balance[2] * gain);
    uniforms.uAirGlow.value.setScalar(gain * P.warmth);

    addUpSky();
    const lit = P.sunlight * s.y;
    a.groundBounce.setRGB(
      SNOW * (a.sunColor.r * lit + a.skyColor.r), SNOW * (a.sunColor.g * lit + a.skyColor.g), SNOW * (a.sunColor.b * lit + a.skyColor.b));

    // Haze: the same air as the sky at this height, with the distance stretched.
    lossAt(S.altitude, mix, haze);
    for (let i = 0; i < 3; i++) haze[i] *= S.haze * P.haze;
    uniforms.uAirHaze.value.fromArray(haze);
    uniforms.uAirNear.value = Math.max(0.01, S.hazeNear);
    // The open sky's blue, as bright as the horizon, softly limited like the sky is drawn.
    const blue = a.skyColor.toArray(), level = brightness(a.horizonColor.toArray()) / Math.max(1e-6, brightness(blue));
    // The look's own tint for the sky you see and the haze (Contact shadows and air › Sky and haze tint).
    const tint = new THREE.Color(G.airTint).toArray(), t = brightness(tint);
    uniforms.uAirTint.value.set(tint[0] / t || 1, tint[1] / t || 1, tint[2] / t || 1, G.airTintMix);
    uniforms.uAirMelt.value.set(G.airMelt, G.airMeltFrom, 1 / Math.max(1, G.airMeltTo - G.airMeltFrom));
    const mix1 = G.airTintMix, lit1 = level * brightness(blue);
    uniforms.uAirBlue.value.fromArray(soft(blue.map((v, i) => (mix1 > 0 ? v * level * (1 - mix1) + (tint[i] / t) * lit1 * mix1 : v * level))));
    uniforms.uAirBlueMix.value = S.hazeBlue;
  }

  /** Adds up the sky's light over the whole dome, and along the horizon. */
  function addUpSky() {
    const dir = new THREE.Vector3(), one = new THREE.Color(), RINGS = 12, TURNS = 16;
    a.skyColor.setRGB(0, 0, 0);
    a.horizonColor.setRGB(0, 0, 0);
    for (let k = 0; k < TURNS; k++) {
      const turn = ((k + 0.5) / TURNS) * Math.PI * 2;
      for (let j = 0; j < RINGS; j++) {
        // Rings of equal weight on level ground.
        const side = Math.sqrt((j + 0.5) / RINGS);
        dir.set(Math.cos(turn) * side, Math.sqrt(1 - side * side), Math.sin(turn) * side);
        a.skyColor.add(a.skyRadiance(dir, one).multiplyScalar(Math.PI / RINGS / TURNS));
      }
      a.horizonColor.add(a.skyRadiance(dir.set(Math.cos(turn), 0, Math.sin(turn)), one).multiplyScalar(1 / TURNS));
    }
  }
  return a;
}

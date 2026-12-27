// Light from the sky ("image-based light"). Captures the sky and the snow
// below it into a tiny picture of the surroundings (environment.js), lights
// everything softly with it in place of the plain sky light, and offers a
// blurred copy of it for reflections. It's captured again only when the sun
// preset or a slider changes, never while you just ski.
import * as THREE from 'three';
import { SIZES, capture, createCapture } from './environment.js';

/** @typedef {typeof import('../../config/tuning.js').tuning} Tuning */
/** @typedef {import('../../core/graphics.js').Graphics} Graphics */
/** `skyTint` is only there with GMA's colours (gma.js). @typedef {import('../../config/tuning-ibl.js').IblPreset & { skyTint?: number }} IblPreset */

/** The settings group for each sky preset, and for the sliders' plain sky. */
export const IBL_GROUPS = /** @type {const} */ ({ morning: 'iblMorning', midday: 'iblMidday', golden: 'iblGolden', plain: 'iblPlain' });

/** Which settings are in use now. @param {Tuning} tuning @param {Graphics} graphics @returns {IblPreset} */
export const iblPreset = (tuning, graphics) => tuning[IBL_GROUPS[graphics.sky ? graphics.skyPreset : 'plain']];

/**
 * GLSL for any shader that has the shared uniforms (and three.js's
 * `viewMatrix`). Everything gives 0, or no change, while the switch is off.
 *
 * `iblReflect(dir, rough)`: what a mirror facing that way shows. World direction, length 1; rough 0 = clear, 1 = fully blurred. Linear colour.
 * `iblIce(colour, ice, normal, toEye)`: a lit colour with the sky's soft reflection laid over it where `ice` is 1. Both directions
 *   in the camera's axes, as three.js has them; strengths come from the "Light from the sky" sliders.
 *
 * To join it to the snow's ice (src/look/snow.js), these lines are all it takes:
 *   Object.assign(shader.uniforms, ibl.uniforms);                                  // in onBeforeCompile
 *   .replace('#include <common>', `#include <common>\n${ibl.glsl}`)                 // fragment shader
 *   .replace('#include <opaque_fragment>',                                          // fragment shader, before the haze is added
 *     'outgoingLight = iblIce(outgoingLight, snowIce, normal, normalize(vViewPosition));\n#include <opaque_fragment>')
 */
export const iblGlsl = /* glsl */ `
  uniform samplerCube uIblMap;
  uniform float uIblOn;
  uniform vec3 uIblIce; // how much ice reflects seen straight on, and edge on; how blurred
  vec3 iblReflect(vec3 dir, float rough) {
    return uIblOn > 0.5 ? textureLod(uIblMap, dir, rough * ${SIZES.length - 1}.0).rgb : vec3(0.0);
  }
  vec3 iblIce(vec3 color, float ice, vec3 n, vec3 toEye) {
    if (uIblOn < 0.5 || ice < 0.01) return color;
    float edge = 1.0 - clamp(dot(n, toEye), 0.0, 1.0), e2 = edge * edge;
    vec3 back = (vec4(reflect(-toEye, n), 0.0) * viewMatrix).xyz;
    return mix(color, iblReflect(back, uIblIce.z), ice * mix(uIblIce.x, uIblIce.y, e2 * e2 * edge));
  }`;

/** Light fresh snow throws back. */
const SNOW = 0.85;

/**
 * @param {THREE.Scene} scene
 * @param {Tuning} tuning read live
 * @param {Graphics} graphics read live
 */
export function createIbl(scene, tuning, graphics) {
  const S = tuning.ibl, shot = createCapture();
  const probe = new THREE.LightProbe();
  probe.visible = false; // three.js skips it, and builds its shaders without it
  scene.add(probe);

  // Half floats: every iPhone can blend them smoothly (it can't with full floats).
  const halves = SIZES.map((n) => Array.from({ length: 6 }, () => new Uint16Array(n * n * 4).fill(THREE.DataUtils.toHalfFloat(1))));
  const cubes = halves.map((faces, l) => {
    const cube = new THREE.CubeTexture(/** @type {any} */ (faces.map((data) => new THREE.DataTexture(data, SIZES[l], SIZES[l], THREE.RGBAFormat, THREE.HalfFloatType))));
    cube.format = THREE.RGBAFormat;
    cube.type = THREE.HalfFloatType;
    cube.colorSpace = THREE.NoColorSpace;
    cube.magFilter = THREE.LinearFilter;
    cube.minFilter = THREE.LinearMipmapLinearFilter;
    cube.generateMipmaps = false;
    return cube;
  });
  const map = cubes[0];
  map.mipmaps = /** @type {any} */ (cubes.slice(1));

  /** Shared with every shader that uses them: changed in place, never replaced. */
  const uniforms = {
    uIblMap: { value: map },
    /** 1 while the switch is on. */
    uIblOn: { value: 0 },
    uIblIce: { value: new THREE.Vector3() },
    /** Towards the sun, and its light, for a glint. */
    uIblSun: { value: new THREE.Vector3(0, 1, 0) },
    uIblSunLight: { value: new THREE.Color() },
    /** The skier: soft light ×; the goggles' reflection seen straight on, its blur, and the sun's glint. */
    uIblSkier: { value: 1 },
    uIblGoggles: { value: new THREE.Vector3() },
    uIblLens: { value: new THREE.Color() },
  };

  /** The numbers the capture was made from. */
  const used = new Float64Array(64).fill(NaN);
  let at = 0, changed = false;
  const look = (/** @type {number} */ v) => { if (used[at] !== v) { used[at] = v; changed = true; } at++; };
  const one = new THREE.Color(), dir = new THREE.Vector3(), tint = new THREE.Color(), shade = new THREE.Color();
  const sunLevel = [0, 0, 0], snow = [0, 0, 0];

  /**
   * @param {THREE.DirectionalLight} sun already in the preset's colours
   * @param {THREE.HemisphereLight} hemi the plain sky light: what the plain sky is made from
   * @param {THREE.Vector3} toSun
   * @param {IblPreset} P
   * @param {import('../atmosphere/index.js').Atmosphere | null} air
   */
  function make(sun, hemi, toSun, P, air) {
    // The plain sky: the sky light's colour overhead, paler and a little brighter low down.
    const k = hemi.intensity / Math.PI, r = hemi.color.r * k, g = hemi.color.g * k, b = hemi.color.b * k;
    const grey = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const up = air ? air.skyColor.toArray() : [r * Math.PI, g * Math.PI, b * Math.PI];
    // GMA's colours (gma.js) tint the soft light itself, not the picture of the sky it's taken from.
    shade.setHex(P.skyTint ?? 0xffffff);
    for (let c = 0; c < 3; c++) {
      sunLevel[c] = sun.intensity * sun.color.toArray()[c] * Math.max(0, toSun.y);
      snow[c] = (SNOW * (sunLevel[c] + up[c] * P.sky)) / Math.PI;
    }
    capture(shot, (x, y, z, out, i) => {
      if (air) {
        air.skyRadiance(dir.set(x, y, z), one);
        out[i] = one.r * P.sky; out[i + 1] = one.g * P.sky; out[i + 2] = one.b * P.sky;
      } else {
        const pale = 0.6 * (1 - y) ** 3;
        out[i] = (r + (1.3 * grey - r) * pale) * P.sky; out[i + 1] = (g + (1.3 * grey - g) * pale) * P.sky; out[i + 2] = (b + (1.3 * grey - b) * pale) * P.sky;
      }
    }, snow, S.farHaze);

    // The nine colours: the sky, the light the snow throws back up, and a lean towards the sun that shows relief in the shade.
    const sh = probe.sh.coefficients, flat = Math.hypot(toSun.x, toSun.z) || 1;
    for (let i = 0; i < 9; i++) {
      const q = shot.ground[i] * P.bounce;
      sh[i].set(shot.sky[i * 3] + snow[0] * q, shot.sky[i * 3 + 1] + snow[1] * q, shot.sky[i * 3 + 2] + snow[2] * q);
    }
    const lean = (P.lean * P.sky) / 1.023328;
    sh[3].x += (up[0] * lean * toSun.x) / flat; sh[3].y += (up[1] * lean * toSun.x) / flat; sh[3].z += (up[2] * lean * toSun.x) / flat;
    sh[2].x += (up[0] * lean * toSun.z) / flat; sh[2].y += (up[1] * lean * toSun.z) / flat; sh[2].z += (up[2] * lean * toSun.z) / flat;

    for (let i = 0; i < 9; i++) { sh[i].x *= shade.r; sh[i].y *= shade.g; sh[i].z *= shade.b; }

    for (let l = 0; l < SIZES.length; l++) {
      const from = shot.levels[l], n = SIZES[l] * SIZES[l];
      for (let f = 0; f < 6; f++) {
        const to = halves[l][f];
        for (let p = 0; p < n; p++) for (let c = 0; c < 3; c++) to[p * 4 + c] = THREE.DataUtils.toHalfFloat(from[(f * n + p) * 3 + c]);
      }
    }
    map.needsUpdate = true;
    uniforms.uIblSun.value.copy(toSun);
    uniforms.uIblSunLight.value.copy(sun.color).multiplyScalar(sun.intensity / Math.PI);
    uniforms.uIblIce.value.set(S.ice, S.iceEdge, S.iceBlur);
    uniforms.uIblSkier.value = S.skierLight;
    uniforms.uIblGoggles.value.set(S.goggles, S.gogglesBlur, S.gogglesGlint);
    uniforms.uIblLens.value.setHex(S.gogglesColor);
  }

  const ibl = {
    uniforms, glsl: iblGlsl, probe,
    /** Goes up with each capture. */
    version: 0,
    /** How long the last capture took, ms. */
    ms: 0,
    /**
     * Each frame, once the sun and the plain sky light are set: swaps the
     * plain sky light for the captured one, or puts it back.
     * @param {THREE.DirectionalLight} sun @param {THREE.HemisphereLight} hemi @param {THREE.Vector3} toSun
     * @param {import('../atmosphere/index.js').Atmosphere | null} air the physical sky, or null for the plain one
     */
    update(sun, hemi, toSun, air) {
      const on = graphics.ibl;
      uniforms.uIblOn.value = on ? 1 : 0;
      probe.visible = on;
      hemi.visible = !on;
      if (!on) return;
      const P = iblPreset(tuning, graphics);
      sun.color.multiply(tint.setHex(P.sunTint));
      sun.intensity *= P.sun;
      at = 0;
      changed = false;
      look(air ? air.version : -1);
      look(sun.intensity); look(sun.color.r); look(sun.color.g); look(sun.color.b);
      look(toSun.x); look(toSun.y); look(toSun.z);
      if (!air) { look(hemi.intensity); look(hemi.color.r); look(hemi.color.g); look(hemi.color.b); }
      for (const k in S) look(/** @type {Record<string, number>} */ (S)[k]);
      for (const k in P) look(/** @type {Record<string, number>} */ (/** @type {unknown} */ (P))[k]);
      if (!changed) return;
      const t = performance.now();
      make(sun, hemi, toSun, P, air);
      ibl.version++;
      ibl.ms = performance.now() - t;
    },
  };
  probe.userData.ibl = ibl; // for scripts/graphics/ibl.mjs
  return ibl;
}
/** @typedef {ReturnType<typeof createIbl>} Ibl */

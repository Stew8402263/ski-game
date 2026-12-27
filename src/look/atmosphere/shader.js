// The atmosphere on the graphics chip: the sky's colour by direction, and
// the distance haze added to every ordinary material. Haze does two things
// to something far away: it takes away some of its own colour (blue first),
// and adds the colour of the sky behind it. So far ridges turn blue and then
// melt into the sky, whichever way the sun is.
import * as THREE from 'three';
import { COLS, ROWS } from './sky-table.js';

/**
 * The shared uniforms: one set of objects for the sky and every material, so
 * a change shows everywhere at once.
 * @param {THREE.Texture} table
 */
export function createUniforms(table) {
  return {
    /** 1 = our haze, 0 = three.js's own fog, exactly as before. */
    uAirOn: { value: 0 },
    uAirTable: { value: table },
    /** Towards the sun, and the same on the level (length 1). */
    uAirSun: { value: new THREE.Vector3(0, 1, 0) },
    uAirSunFlat: { value: new THREE.Vector2(1, 0) },
    /** The sky's brightness and white balance. */
    uAirGain: { value: new THREE.Vector3(1, 1, 1) },
    /** The same for the dust's glow. */
    uAirGlow: { value: new THREE.Vector3(1, 1, 1) },
    uAirG: { value: 0.75 },
    /** How far the horizon's band spreads, squared. */
    uAirSpread: { value: 0.01 },
    /** Haze per metre for red, green and blue; and how far off it starts to build up (m). */
    uAirHaze: { value: new THREE.Vector3() },
    uAirNear: { value: 1 },
    /** Leans the haze towards the blue of the open sky: its colour, and how much (0..1). */
    uAirBlue: { value: new THREE.Vector3() },
    uAirBlueMix: { value: 0 },
    /** Leans the sky and the haze to a colour of the look's own, keeping their brightness: the colour (brightness 1), and how much (0..1, 0 = not at all). */
    uAirTint: { value: new THREE.Vector4(1, 1, 1, 0) },
    /** Hides the far distance: how much (0..1, 0 = not at all), from how far (m), and 1 / the metres it takes. Past that there's only sky. */
    uAirMelt: { value: new THREE.Vector3(0, 1000, 0.001) },
  };
}
/** @typedef {ReturnType<typeof createUniforms>} AirUniforms */

/**
 * GLSL for any shader that has the shared uniforms:
 * `airSkyLight(dir)`: the sky's light from a direction (world space, length 1), can be over 1;
 * `airTone(light)`: that light leaned to the look's own colour, for the sky you see (never for what lights things);
 * `airSky(dir)`: the same as drawn, softly held under 1; below the horizon it settles to the horizon's colour;
 * `airDither(colour)`: noise of half a step of an 8-bit sRGB picture, so smooth gradients don't show bands.
 */
export const airGlsl = /* glsl */ `
  uniform sampler2D uAirTable;
  uniform vec3 uAirSun, uAirGain, uAirGlow;
  uniform vec2 uAirSunFlat;
  uniform float uAirG, uAirSpread;
  uniform vec4 uAirTint;
  vec3 airSkyLight(vec3 d) {
    float around = dot(d.xz, uAirSunFlat) / max(length(d.xz), 1e-4);
    // The horizon's band is spread softly below and above the true horizon (softUp in index.js).
    float up = 0.5 * (d.y + sqrt(d.y * d.y + uAirSpread));
    vec2 at = vec2(sqrt(clamp(0.5 - 0.5 * around, 0.0, 1.0)), sqrt(clamp(up, 0.0, 1.0)));
    at = (at * vec2(${COLS - 1}.0, ${ROWS - 1}.0) + 0.5) / vec2(${COLS}.0, ${ROWS * 2}.0);
    float s = dot(d, uAirSun), g2 = uAirG * uAirG;
    float k = max(1.0 + g2 - 2.0 * uAirG * s, 1e-3);
    float glow = 0.1193662 * (1.0 - g2) * (1.0 + s * s) / ((2.0 + g2) * k * sqrt(k));
    return texture2D(uAirTable, at).rgb * uAirGain + texture2D(uAirTable, at + vec2(0.0, 0.5)).rgb * uAirGlow * glow;
  }
  vec3 airSoft(vec3 c) { float top = max(max(c.r, c.g), max(c.b, 1e-4)); return c * ((1.0 - exp(-top)) / top); }
  vec3 airTone(vec3 c) { return uAirTint.w > 0.0 ? mix(c, uAirTint.rgb * dot(c, vec3(0.2126, 0.7152, 0.0722)), uAirTint.w) : c; }
  vec3 airSky(vec3 d) { return airSoft(airTone(airSkyLight(d))); }
  vec3 airDither(vec3 c) {
    float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
    // One 8-bit step of a screen colour is about this much light.
    return max(c + n * (2.2 / 255.0) * pow(max(c, vec3(0.0)), vec3(0.545)), 0.0);
  }`;

/** @param {string} s @param {string} at @param {string} code */
const after = (s, at, code) => s.replace(at, `${at}\n${code}`);

/**
 * Makes the function that gives a material the haze.
 * @param {AirUniforms} uniforms
 */
export function createAttach(uniforms) {
  /** @type {WeakSet<THREE.Material>} */
  const done = new WeakSet();
  /**
   * Swaps a built-in material's fog for the haze (while the sky switch is
   * on). Keeps whatever the material already changes in its shader. It needs
   * three.js's fog includes and `mvPosition` to be there. Safe to call twice.
   * @param {THREE.Material} material
   * @returns {boolean} whether it was changed now
   */
  return function attach(material) {
    if (done.has(material) || material instanceof THREE.ShaderMaterial || !(/** @type {any} */ (material).fog)) return false;
    done.add(material);
    const compile = material.onBeforeCompile;
    const ownKey = material.customProgramCacheKey !== THREE.Material.prototype.customProgramCacheKey;
    const key = material.customProgramCacheKey;
    material.onBeforeCompile = (shader, renderer) => {
      compile.call(material, shader, renderer);
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = after(after(shader.vertexShader,
        '#include <fog_pars_vertex>', '#ifdef USE_FOG\nvarying vec3 vAirRay;\n#endif'),
        // The line from the camera, turned from the camera's axes to the world's. Works for trees drawn in batches too.
        '#include <fog_vertex>', '#ifdef USE_FOG\nvAirRay = mvPosition.xyz * mat3(viewMatrix);\n#endif');
      shader.fragmentShader = after(shader.fragmentShader, '#include <fog_pars_fragment>', `#ifdef USE_FOG
          varying vec3 vAirRay;
          uniform float uAirOn, uAirNear, uAirBlueMix; uniform vec3 uAirHaze, uAirBlue, uAirMelt;
          ${airGlsl}
        #endif`).replace('#include <fog_fragment>', `#ifdef USE_FOG
          if (uAirOn > 0.5) {
            float airFar = length(vAirRay);
            vec3 airLeft = exp(-uAirHaze * (airFar * airFar / (airFar + uAirNear)));
            float airGone = 1.0;
            if (uAirMelt.x > 0.0) { float t = clamp((airFar - uAirMelt.y) * uAirMelt.z, 0.0, 1.0); airGone -= uAirMelt.x * t * t * (3.0 - 2.0 * t); airLeft *= airGone; }
            vec3 airColor = mix(airSky(vAirRay / max(airFar, 1e-4)), uAirBlue, uAirBlueMix * airGone);
            gl_FragColor.rgb = airDither(mix(airColor, gl_FragColor.rgb, airLeft));
          } else {
            #include <fog_fragment>
          }
        #endif`);
    };
    material.customProgramCacheKey = () => `air|${ownKey ? key.call(material) : compile.toString()}`;
    material.needsUpdate = true;
    return true;
  };
}

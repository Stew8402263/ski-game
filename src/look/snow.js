// The matched look's snow: a lit surface with real relief. Wind ripples,
// fine wind streaks and broad soft bumps tilt the snow's normal, so the low sun
// lights one side of every ripple and leaves the other dark, strongly in
// sunlight and faintly in shade, as in GMA. Ski grooves are drawn with the
// same light: a bright wall facing the sun and a dark one facing away.
import * as THREE from 'three';
import { reliefHeights, packSlopes, grooveNormals } from './snow-maps.js';

/** @typedef {typeof import('../config/tuning.js').tuning} Tuning */

/** Texels across the relief tile, and across a groove. */
const SIZE = 512;
const GROOVE = 64;

/** The relief texture's bytes, made once (about 0.1 s) and kept while the game runs. */
/** @type {ReturnType<typeof packSlopes> | null} */
let relief = null;

// Added to the snow's fragment shader just after three.js sets up the normal.
const reliefGlsl = /* glsl */ `
  {
    vec2 wp = vSnowPos.xz;
    vec4 a = texture2D(uRelief, wp / uTile);
    // A second, bigger and turned look at the same tile hides its repeats.
    const mat2 turn = mat2(0.906, 0.423, -0.423, 0.906);
    vec4 b = texture2D(uRelief, (turn * wp) / (uTile * 1.37) + vec2(0.37, 0.71));
    vec2 rip = (a.rg - 0.5) * 2.0 + ((b.rg - 0.5) * 2.0 * turn) / 1.37;
    // Fine wind streaks, smaller and turned to run a little uphill to the right, as in GMA.
    const mat2 streakTurn = mat2(0.883, 0.469, -0.469, 0.883);
    vec2 str = ((texture2D(uRelief, (streakTurn * wp) / (uTile * 0.5) + vec2(0.13, 0.59)).ba - 0.5) * 2.0 * streakTurn) * 2.0;
    // Three long, gentle waves for broad bumps; together they never repeat in view.
    const vec2 k1 = vec2(0.61, 0.37), k2 = vec2(-0.29, 0.53), k3 = vec2(0.17, -0.71);
    vec2 bump = k1 * cos(dot(wp, k1)) + k2 * cos(dot(wp, k2) + 1.3) + k3 * cos(dot(wp, k3) + 2.1);
    vec2 slope = rip * uRipple + str * uStreaks + bump * uBumps;
    vec3 n = normalize(vSnowN / max(vSnowN.y, 0.2) - vec3(slope.x, 0.0, slope.y));
    normal = normalize((viewMatrix * vec4(n, 0.0)).xyz);
  }`;

/**
 * The ground's snow and the ski grooves' material.
 * @param {Tuning} tuning read live (`update` each frame)
 */
export function createSnowSurface(tuning) {
  const S = tuning.lookSnow;
  relief ||= packSlopes(reliefHeights(SIZE), SIZE);
  const tex = new THREE.DataTexture(relief.data, SIZE, SIZE, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;

  const uniforms = {
    uRelief: { value: tex }, uTile: { value: 6 }, uRipple: { value: 0 }, uStreaks: { value: 0 }, uBumps: { value: 0 },
  };
  const ground = new THREE.MeshLambertMaterial();
  ground.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSnowPos; varying vec3 vSnowN;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vSnowPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vSnowN = normalize(mat3(modelMatrix) * objectNormal);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D uRelief; uniform float uTile, uRipple, uStreaks, uBumps;
        varying vec3 vSnowPos; varying vec3 vSnowN;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${reliefGlsl}`);
  };
  ground.customProgramCacheKey = () => 'look-snow';

  const grooveTex = new THREE.DataTexture(grooveNormals(GROOVE), GROOVE, 1, THREE.RGBAFormat, THREE.UnsignedByteType);
  grooveTex.magFilter = THREE.LinearFilter;
  grooveTex.minFilter = THREE.LinearMipmapLinearFilter;
  grooveTex.generateMipmaps = true;
  grooveTex.colorSpace = THREE.NoColorSpace;
  grooveTex.needsUpdate = true;
  /** @type {{ material: THREE.MeshLambertMaterial, uniforms: { uTime: { value: number }, uFade: { value: number }, uFull: { value: number } }, settings: Tuning['tracks'] }[]} */
  const grooveSets = [];

  /**
   * A material for one set of ski tracks (see fx/tracks.js): the snow's
   * colour and light, a groove across each track, fading with age.
   */
  function grooves() {
    const u = { uTime: { value: 0 }, uFade: { value: 30 }, uFull: { value: 1 } };
    const material = new THREE.MeshLambertMaterial({
      normalMap: grooveTex, transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, u);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
          attribute vec2 aInfo; attribute float aSide;
          uniform float uTime, uFade, uFull;
          varying float vAlpha; varying float vSide;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float age = (uTime - aInfo.x) / uFade;
          vAlpha = min(1.0, aInfo.y / uFull) * clamp(1.0 - age, 0.0, 1.0) * clamp(1.0 - age * age, 0.0, 1.0);
          vSide = aSide;`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vAlpha; varying float vSide;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          diffuseColor.a *= vAlpha * (1.0 - smoothstep(0.85, 1.0, abs(vSide)));
          if (diffuseColor.a < 0.005) discard;`);
    };
    material.customProgramCacheKey = () => 'look-grooves';
    const set = { material, uniforms: u, settings };
    grooveSets.push(set);
    return set;
  }

  /** Today's track settings, with the matched look's groove size. */
  const settings = Object.create(tuning.tracks, {
    width: { get: () => S.grooveWidth },
    gap: { get: () => S.grooveGap },
  });

  function update() {
    const tile = Math.max(0.5, S.rippleSize);
    const r = /** @type {NonNullable<typeof relief>} */ (relief);
    uniforms.uTile.value = tile;
    uniforms.uRipple.value = (r.rippleMax * S.rippleHeight) / 100 / tile;
    uniforms.uStreaks.value = (r.streakMax * S.streaks) / 100 / tile;
    uniforms.uBumps.value = S.bumps / 100;
    ground.color.setHex(S.color);
    // Normal scale = real steepness: depth per half-width of the groove.
    const steep = (S.grooveDepth / 100) / Math.max(0.02, S.grooveWidth / 2);
    for (const g of grooveSets) {
      g.material.color.setHex(S.color);
      g.material.normalScale.set(steep, steep);
      g.uniforms.uFull.value = Math.max(0.01, tuning.tracks.darkness);
    }
  }
  update();

  return {
    ground,
    grooves,
    update,
    dispose() {
      tex.dispose();
      grooveTex.dispose();
      ground.dispose();
      for (const g of grooveSets) g.material.dispose();
    },
  };
}

// The matched look's snow: a lit surface with real relief. Wind ripples,
// fine wind streaks and broad soft bumps tilt the snow's normal, so the low sun
// lights one side of every ripple and leaves the other dark, strongly in
// sunlight and faintly in shade, as in GMA. Ski grooves are drawn with the
// same light: a bright wall facing the sun and a dark one facing away.
// The mountain's version (`terrain`) adds corduroy lines on groomed runs and
// dark, mottled rock with snow caught in it where the ground is steep. The
// clipmap ground (world/clipmap/) uses the same code, but reads the slope, tint
// and grooming from textures instead of from each corner of the mesh.
// While "Snow and rock types" is on, the mountain's version is a second program
// (splat/), with its own rock and corduroy; off, nothing of it is there.
// "Powder snow", "Carved tracks" and the ice's GMA colour are part of the
// mountain's shader all the time and only change numbers (splat/powder.js,
// splat/powder-glsl.js). The look lab's snow has none of it.
import * as THREE from 'three';
import { reliefHeights, packSlopes, grooveNormals } from './snow-maps.js';
import { splatColor, splatPars, splatRelief, splatShine } from './splat/glsl.js';
import { createPowder } from './splat/powder.js';
import { carveColor, powderCrest, powderPars, powderShine, powderSlope, softLight } from './splat/powder-glsl.js';
import { pressGlsl } from '../fx/carve/press.js';
import { ringFragment, ringFragmentPars, ringNormalVertex, ringPositionVertex, ringVertexPars } from '../world/clipmap/ring-glsl.js';

/** @typedef {typeof import('../config/tuning.js').tuning} Tuning */

/** Texels across the relief tile, and across a groove. */
const SIZE = 512;
const GROOVE = 64;

/** The relief texture's bytes, made once (about 0.1 s) and kept while the game runs. */
/** @type {ReturnType<typeof packSlopes> | null} */
let relief = null;

/** The snow's relief as a texture. @param {ReturnType<typeof packSlopes>} from */
function reliefTexture(from) {
  const tex = new THREE.DataTexture(from.data, SIZE, SIZE, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// The mountain only: how rocky this spot is, and the rock's colour. The edge
// between snow and rock is broken up by the relief texture, so it's ragged.
const rockGlsl = /* glsl */ `
  {
    vec2 rp = vSnowPos.xz / uTile;
    float big = texture2D(uRelief, rp * 0.21 + vec2(0.31, 0.17)).r + texture2D(uRelief, rp.yx * 0.33).g - 1.0;
    float small = texture2D(uRelief, rp * 0.9).b + texture2D(uRelief, rp.yx * 1.3).a - 1.0;
    float rocky = min(clamp(-vGroom.x, 0.0, 1.0), 1.0 - uRockSnow);
    snowRock = smoothstep(0.42, 0.58, rocky + (big + small * 0.6) * 0.75 * smoothstep(0.0, 0.25, rocky));
    diffuseColor.rgb = mix(diffuseColor.rgb, uRock * (1.0 + big * 0.8 + small * 0.8), snowRock);
  }`;

// The mountain only: corduroy along the run. Its direction snaps to sixteenths
// of a turn, so a bend is made of patches of straight lines with a seam between
// them, like a groomer's passes. It fades out where the lines would be too fine to draw.
const cordGlsl = /* glsl */ `
    float groomed = clamp(vGroom.x, 0.0, 1.0);
    float a0 = floor(atan(vGroom.z, vGroom.y) / 0.3927 + 0.5) * 0.3927;
    vec2 over = vec2(-sin(a0), cos(a0)); // across the lines
    float fine = max(length(dFdx(wp)), length(dFdy(wp))) / uCordSpacing;
    float cord = uCord * groomed * clamp(1.6 - fine * 3.0, 0.0, 1.0);
    slope = slope * (1.0 - 0.7 * groomed) + bump * uBumps * 0.7 * groomed
      + cord * over * sin(dot(wp, over) / uCordSpacing * 6.2832);
    // Rock has the streaks' rough grain, not the wind's ripples.
    slope = mix(slope, str * uStreaks * uRockRough, snowRock);`;

// Added to the snow's fragment shader just after three.js sets up the normal.
/** @param {boolean} terrain the mountain's version @param {boolean} splat with the snow and rock types @param {boolean} deep with the deep powder upgrade */
const reliefGlsl = (terrain, splat, deep) => /* glsl */ `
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
    ${splat ? `${splatRelief(deep ? powderSlope(true) : '')}
    vec3 n = normalize(tilted);` : `vec2 slope = rip * uRipple + str * uStreaks + bump * uBumps;
    ${terrain ? cordGlsl : ''}
    ${deep ? powderSlope(false) : ''}
    vec3 n = normalize(vSnowN / max(vSnowN.y, 0.2) - vec3(slope.x, 0.0, slope.y));`}
    ${deep ? powderCrest : ''}
    normal = normalize((viewMatrix * vec4(n, 0.0)).xyz);
  }`;

/**
 * The ground's snow and the ski grooves' material.
 * @param {Tuning} tuning read live (`update` each frame)
 * @param {{ press: import('../fx/carve/press.js').Press, graphics: import('../core/graphics.js').Graphics } | null} [deep] the deep powder upgrade: the snow-depth map and its switches, read live (the look lab has none)
 */
export function createSnowSurface(tuning, deep = null) {
  const S = tuning.lookSnow;
  relief ||= packSlopes(reliefHeights(SIZE), SIZE);
  const plainTex = reliefTexture(relief);

  const uniforms = {
    uRelief: { value: plainTex }, uTile: { value: 6 }, uRipple: { value: 0 }, uStreaks: { value: 0 }, uBumps: { value: 0 },
    uCord: { value: 0 }, uCordSpacing: { value: 1 },
    uRock: { value: new THREE.Color() }, uRockSnow: { value: 0 }, uRockRough: { value: 0 },
  };
  /** The deep powder upgrade's numbers for the shader; the look lab has none. */
  const powder = deep && createPowder(tuning, deep.graphics, reliefTexture, SIZE);
  /** The snow and rock types, once there's a mountain, and whether they show. @type {import('./splat/index.js').Splat | null} */
  let types = null;
  let typesOn = false;
  /** The sky's reflection for the ice, once there's a sky (world-look.js hands it over; the look lab has none). @type {import('./ibl/index.js').Ibl | null} */
  let ibl = null;

  /**
   * A snow material with relief. The mountain's one also takes a colour per
   * vertex (a tint of the snow's colour) and a `groom` attribute: how groomed
   * or rocky, and the run's direction (terrain-mesh.js, Surface).
   * @param {boolean} terrain
   * @param {Record<string, THREE.IUniform> | null} [rings] the mountain's version for the clipmap's rings: their textures and places
   */
  function snowMaterial(terrain, rings = null) {
    const mat = new THREE.MeshLambertMaterial({ vertexColors: terrain && !rings });
    mat.onBeforeCompile = (shader) => {
      const splat = terrain && typesOn, soft = terrain && powder;
      // The types' uniforms go in even while they're off: three.js keeps the first list it gets when a material goes back to a program it already has.
      Object.assign(shader.uniforms, uniforms, rings, terrain ? types?.uniforms : null, terrain ? ibl?.uniforms : null, soft ? powder.uniforms : null, soft ? deep?.press : null);
      if (rings) {
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', `#include <common>\nvarying vec3 vSnowPos;\n${ringVertexPars}`)
          .replace('#include <beginnormal_vertex>', ringNormalVertex)
          .replace('#include <begin_vertex>', ringPositionVertex);
      } else {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
          varying vec3 vSnowPos; varying vec3 vSnowN;
          ${terrain ? 'attribute vec3 groom; varying vec3 vGroom;' : ''}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vSnowPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
          vSnowN = normalize(mat3(modelMatrix) * objectNormal);
          ${terrain ? 'vGroom = groom;' : ''}`);
      }
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform sampler2D uRelief; uniform float uTile, uRipple, uStreaks, uBumps;
          varying vec3 vSnowPos; ${rings ? ringFragmentPars : 'varying vec3 vSnowN;'}
          ${terrain ? `uniform float uCord, uCordSpacing, uRockSnow, uRockRough; uniform vec3 uRock;
          ${rings ? '' : 'varying vec3 vGroom;'} float snowRock = 0.0;` : ''}
          ${splat ? splatPars(!!rings) : ''}
          ${splat && ibl ? ibl.glsl : ''}
          ${soft ? powderPars : ''}`)
        .replace('#include <color_fragment>', `#include <color_fragment>\n${splat ? splatColor(!!rings) : `${rings ? ringFragment : ''}\n${terrain ? rockGlsl : ''}`}\n${soft ? carveColor(splat) : ''}`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${reliefGlsl(terrain, splat, !!soft)}`);
      if (soft) shader.fragmentShader = shader.fragmentShader.replace('#include <lights_lambert_pars_fragment>', softLight).replace('#include <opaque_fragment>', `${powderShine(splat)}\n#include <opaque_fragment>`);
      if (splat) shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `${splatShine}\n${ibl ? 'if (snowIce > 0.0) outgoingLight = iblIce(outgoingLight, snowIce, normal, normalize(vViewPosition));' : ''}\n#include <opaque_fragment>`);
    };
    mat.customProgramCacheKey = () => `${rings ? 'look-snow-rings' : terrain ? 'look-snow-terrain' : 'look-snow'}${terrain && typesOn ? '-types' : ''}${terrain && typesOn && ibl ? '-ice' : ''}${terrain && powder ? '-deep' : ''}`;
    if (terrain) mat.userData.useIbl = (/** @type {import('./ibl/index.js').Ibl} */ got) => { ibl = got; mat.needsUpdate = true; };
    return mat;
  }
  const ground = snowMaterial(false);
  const terrain = snowMaterial(true);
  /** Everything with the mountain's snow colour. */
  const mountain = [terrain];
  /**
   * Where the clipmap and the jumps' mesh meet (they know the snow, not each
   * other): `material` is set if there's a clipmap, and then jumps-mesh.js
   * makes a finer mesh to go with it.
   * @type {{ material: THREE.Material | null, mesh: import('../world/mountain/jumps-mesh.js').FineJumps | null }}
   */
  const jumps = { material: null, mesh: null };
  terrain.userData.jumps = jumps;

  const grooveTex = new THREE.DataTexture(grooveNormals(GROOVE), GROOVE, 1, THREE.RGBAFormat, THREE.UnsignedByteType);
  grooveTex.magFilter = THREE.LinearFilter;
  grooveTex.minFilter = THREE.LinearMipmapLinearFilter;
  grooveTex.generateMipmaps = true;
  grooveTex.colorSpace = THREE.NoColorSpace;
  grooveTex.needsUpdate = true;
  /** @type {{ material: THREE.MeshLambertMaterial, uniforms: { uTime: { value: number }, uFade: { value: number }, uFull: { value: number } }, settings: Tuning['tracks'] & { width: number, gap: number } }[]} */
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
      Object.assign(shader.uniforms, u, deep?.press);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
          attribute vec2 aInfo; attribute float aSide;
          uniform float uTime, uFade, uFull;
          varying float vAlpha; varying float vSide;
          ${deep ? 'varying vec2 vTrackAt;' : ''}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float age = (uTime - aInfo.x) / uFade;
          vAlpha = min(1.0, aInfo.y / uFull) * clamp(1.0 - age, 0.0, 1.0) * clamp(1.0 - age * age, 0.0, 1.0);
          vSide = aSide;
          ${deep ? 'vTrackAt = (modelMatrix * vec4(transformed, 1.0)).xz;' : ''}`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying float vAlpha; varying float vSide;\n${deep ? `varying vec2 vTrackAt;\n${pressGlsl}` : ''}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          diffuseColor.a *= vAlpha * (1.0 - smoothstep(0.85, 1.0, abs(vSide)));
          ${deep ? 'diffuseColor.a *= 1.0 - pressInside(vTrackAt); // where the snow itself is pressed in, this ribbon would hide it' : ''}
          if (diffuseColor.a < 0.005) discard;`);
    };
    material.customProgramCacheKey = () => (deep ? 'look-grooves-deep' : 'look-grooves');
    const set = { material, uniforms: u, settings };
    grooveSets.push(set);
    return set;
  }

  /** The ski tracks' settings, with the groove size from Look › Snow & tracks. */
  /** @type {Tuning['tracks'] & { width: number, gap: number }} */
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
    uniforms.uCordSpacing.value = Math.max(0.05, S.corduroySpacing);
    uniforms.uCord.value = (Math.PI * S.corduroy) / 100 / uniforms.uCordSpacing.value;
    uniforms.uRock.value.setHex(S.cliffColor);
    uniforms.uRockSnow.value = S.rockSnow;
    uniforms.uRockRough.value = S.rockRough;
    if (typesOn) types?.update(powder?.on);
    powder?.update(uniforms, typesOn ? types : null, plainTex);
    ground.color.setHex(S.color);
    for (const m of mountain) m.color.setHex(S.color);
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
    /** The lab's plain snow. */
    ground,
    /** The mountain's: tints, corduroy and rock. */
    terrain,
    jumps,
    /** The same snow for the clipmap's rings. @param {Record<string, THREE.IUniform>} rings their textures and places */
    clipmap(rings) {
      const mat = snowMaterial(true, rings);
      mat.color.setHex(S.color);
      mountain.push(mat);
      // The jumps on top of the rings: the usual mountain snow, drawn a touch nearer so it wins where both lie at the same height.
      const top = snowMaterial(true);
      top.color.setHex(S.color);
      top.polygonOffset = true;
      top.polygonOffsetFactor = top.polygonOffsetUnits = -1;
      mountain.push(top);
      jumps.material = top;
      return mat;
    },
    grooves,
    /** The mountain's snow and rock types, once, before its ground is made. @param {import('./splat/index.js').Splat} splat */
    useSplat(splat) { types = splat; },
    /** Shows the snow and rock types, or the plain snow; live. @param {boolean} on */
    showSplat(on) {
      if (!types || on === typesOn) return;
      typesOn = on;
      if (on) { types.prepare(); types.update(); }
      for (const m of mountain) m.needsUpdate = true;
    },
    update,
    dispose() {
      plainTex.dispose();
      powder?.dispose();
      grooveTex.dispose();
      ground.dispose();
      for (const m of mountain) m.dispose();
      for (const g of grooveSets) g.material.dispose();
      types?.dispose();
    },
  };
}

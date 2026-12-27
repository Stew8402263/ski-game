// The snow and rock types: which kind of ground shows where (groomed, powder,
// wind-packed, rock, forest edge), worked out once from the mountain's maps
// into textures that the snow's shader reads (look/snow.js).
//   weights.js  where each type lies   layers.js  what's inside each type
//   glsl.js     the shader
// Nothing is worked out until the types are first shown.
import * as THREE from 'three';
import { LAYER_SIZE, rockLayer, snowLayer } from './layers.js';
import { softLayer } from './powder-maps.js';
import { SPLAT_CELL, bakeWeights } from './weights.js';

/** @typedef {ReturnType<typeof createSplat>} Splat */

/** A small texture with smaller copies for far away. @param {Uint8Array} data @param {number} w @param {number} h @param {boolean} repeat @param {number} [sharp] how well it holds up seen from the side: 1 is quickest */
function texture(data, w, h, repeat, sharp = 1) {
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = sharp;
  t.colorSpace = THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
}

/**
 * @param {ReturnType<typeof import('../../world/mountain/mountain-build.js').buildMountain>} M
 * @param {typeof import('../../config/tuning.js').tuning} tuning
 */
export function createSplat(M, tuning) {
  const S = tuning.splat;
  const color = () => ({ value: new THREE.Color() }), number = (/** @type {number} */ v) => ({ value: v });
  /** @type {{ uSplatSnow: { value: THREE.Texture | null }, uSplatGround: { value: THREE.Texture | null }, uRockLayer: { value: THREE.Texture | null }, uSnowLayer: { value: THREE.Texture | null } }} */
  const maps = { uSplatSnow: { value: null }, uSplatGround: { value: null }, uRockLayer: { value: null }, uSnowLayer: { value: null } };
  const uniforms = {
    ...maps,
    uSplatMap: { value: new THREE.Vector4(M.hf.xMin, M.hf.zMin, 1, 1) },
    uGroomedColor: color(), uPowderColor: color(), uIceColor: color(), uForestColor: color(), uNeedleColor: color(), uSplatRock: color(), uJumpColor: color(),
    /** Pattern sizes, metres: rock, its big shapes, pillows, patches. */
    uTiles: { value: new THREE.Vector4(1, 1, 1, 1) },
    /** Rock: raggedness, light and dark, slope. */
    uRockShape: { value: new THREE.Vector3() },
    uPillows: number(0), uRipples: { value: new THREE.Vector4() }, uCordBoost: number(1),
    /** Groomer passes: width, tone, ridge slope. */
    uPasses: { value: new THREE.Vector3(1, 0, 0) },
    uPatches: number(0), uShine: { value: new THREE.Vector2() },
  };
  let rockSlope = 0, snowSlope = 0;
  /** What's inside the snow, for the plain look and for soft powder, each made the first time it's needed. @type {{ plain?: { map: THREE.Texture, slope: number }, soft?: { map: THREE.Texture, slope: number } }} */
  const inside = {};
  /** @param {'plain' | 'soft'} kind */
  function snowInside(kind) {
    if (!inside[kind]) {
      const { data, slopeMax } = kind === 'soft' ? softLayer(LAYER_SIZE) : snowLayer();
      inside[kind] = { map: texture(data, LAYER_SIZE, LAYER_SIZE, true, 2), slope: slopeMax };
    }
    return /** @type {{ map: THREE.Texture, slope: number }} */ (inside[kind]);
  }

  return {
    uniforms,
    /** Makes the textures, the first time. */
    prepare() {
      if (maps.uSplatSnow.value) return;
      const w = bakeWeights(M, S), rock = rockLayer();
      maps.uSplatSnow.value = texture(w.snow, w.nx, w.nz, false);
      maps.uSplatGround.value = texture(w.ground, w.nx, w.nz, false);
      maps.uRockLayer.value = texture(rock.data, LAYER_SIZE, LAYER_SIZE, true, 2);
      uniforms.uSplatMap.value.set(M.hf.xMin, M.hf.zMin, 1 / (w.nx * SPLAT_CELL), 1 / (w.nz * SPLAT_CELL));
      rockSlope = rock.slopeMax;
    },
    /** Follows the sliders. @param {boolean} [soft] the patterns of soft powder in place of the plain ones */
    update(soft = false) {
      const u = uniforms, now = snowInside(soft ? 'soft' : 'plain');
      maps.uSnowLayer.value = now.map;
      snowSlope = now.slope;
      u.uGroomedColor.value.setHex(S.groomedColor);
      u.uPowderColor.value.setHex(S.powderColor);
      u.uIceColor.value.setHex(S.iceColor);
      u.uForestColor.value.setHex(S.forestColor);
      u.uNeedleColor.value.setHex(S.needleColor);
      u.uSplatRock.value.setHex(S.rockColor);
      u.uJumpColor.value.setHex(S.jumpColor);
      const rock = Math.max(1, S.rockTile), pillow = Math.max(1, S.pillowTile), pass = Math.max(1, S.passWidth);
      u.uTiles.value.set(1 / rock, 1 / (rock * Math.max(1.1, S.rockBig)), 1 / pillow, 1 / Math.max(10, S.patchTile));
      // A slab sticks out by about a tenth of the pattern's size.
      u.uRockShape.value.set(S.rockRagged, S.rockContrast, rockSlope * 0.09 * S.rockRelief);
      u.uPillows.value = (snowSlope * S.pillows) / 100 / pillow;
      u.uRipples.value.set(S.powderRipple, S.iceRipple, S.forestRipple, S.iceStreaks);
      u.uCordBoost.value = S.corduroy;
      u.uPasses.value.set(1 / pass, S.passTone, S.passRidge / 100);
      u.uPatches.value = S.patches;
      u.uShine.value.set(S.iceShine, S.sparkle);
    },
    dispose() {
      for (const m of Object.values(maps)) m.value?.dispose();
      inside.plain?.map.dispose();
      inside.soft?.map.dispose();
    },
  };
}

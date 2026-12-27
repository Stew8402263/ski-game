// The numbers behind the snow's "Powder snow", "Carved tracks" and "GMA
// colours" switches: turns the sliders (config/tuning-snowlook.js and the Deep
// powder folder) into what the shader takes (powder-glsl.js). Read live each frame.
import * as THREE from 'three';
import { packSlopes } from '../snow-maps.js';
import { softHeights } from './powder-maps.js';

/** The soft relief's bytes, made the first time powder is on (about 0.13 s) and kept. @type {ReturnType<typeof packSlopes> | null} */
let soft = null;

/**
 * @param {typeof import('../../config/tuning.js').tuning} tuning
 * @param {import('../../core/graphics.js').Graphics} graphics
 * @param {(from: ReturnType<typeof packSlopes>) => THREE.DataTexture} makeTexture
 * @param {number} size texels across the relief
 */
export function createPowder(tuning, graphics, makeTexture, size) {
  const K = tuning.snowlook, D = tuning.powder;
  const uniforms = {
    uPowder: { value: new THREE.Vector4() }, uPowderShape: { value: new THREE.Vector4() }, uPowderCord: { value: new THREE.Vector4() }, uPowderGlint: { value: new THREE.Vector2() },
    uCarve: { value: new THREE.Vector4() }, uCarveShare: { value: new THREE.Vector3() }, uCarveTone: { value: new THREE.Vector4() },
  };
  /** @type {THREE.DataTexture | null} */ let tex = null;
  const tint = new THREE.Color();

  return {
    uniforms,
    get on() { return graphics.powder; },
    /**
     * After the plain look's own numbers are set.
     * @param {{ uRelief: { value: THREE.Texture }, uTile: { value: number }, uRipple: { value: number }, uStreaks: { value: number } }} snow the plain look's uniforms
     * @param {import('./index.js').Splat | null} types while they show
     * @param {THREE.Texture} plain the plain look's relief
     */
    update(snow, types, plain) {
      const u = uniforms, on = graphics.powder;
      if (on && !tex) { soft ||= packSlopes(softHeights(size), size); tex = makeTexture(soft); }
      snow.uRelief.value = on && tex ? tex : plain;
      u.uPowder.value.set(on ? 1 : 0, Math.max(0.001, K.creep), K.crest, K.against);
      if (on && soft) {
        const tile = snow.uTile.value, cord = Math.max(0.05, K.corduroySpacing);
        snow.uRipple.value = (soft.rippleMax * K.ripples) / 100 / tile;
        snow.uStreaks.value = (soft.streakMax * K.crust) / 100 / tile;
        // The mounds' slope at full scale: the types' own pillows are left alone, but tell how steep the pattern is.
        const pillow = types ? types.uniforms.uPillows.value / Math.max(1e-6, tuning.splat.pillows) : 0;
        u.uPowderShape.value.set(pillow * K.mounds * D.depth, (2 * Math.PI * K.corduroy) / 100 / 2 / cord, K.groomedCrust, K.grain);
        u.uPowderCord.value.set(1 / cord, 1 / Math.max(1, tuning.splat.passWidth), K.passRidge / 100 / 0.18, Math.max(0.005, K.moundsFade));
        u.uPowderGlint.value.set(K.glints * D.sparkle, K.glintShare);
      }
      if (types && on) {
        const t = types.uniforms;
        t.uShine.value.y = 0; // powder has its own glints
        t.uPasses.value.y *= K.passTone; // set afresh each frame
        // Fallen needles: soft specks, not much darker than the snow they lie on.
        t.uNeedleColor.value.lerpColors(t.uForestColor.value, tint.setHex(tuning.splat.needleColor), K.needles);
      }
      if (types && graphics.gma) {
        types.uniforms.uIceColor.value.setHex(K.iceColor);
        types.uniforms.uGroomedColor.value.setHex(K.groomedColor);
      }

      const carve = graphics.carve ? 1 : 0, deep = D.depth / 100;
      u.uCarve.value.set(carve * D.carveDepth * deep, carve * D.bermHeight * deep, K.carveSteep, Math.max(0.02, K.carveFade));
      u.uCarveShare.value.set(K.carveGroomed, K.carveIce, K.carveForest);
      tint.setHex(K.grooveShade);
      u.uCarveTone.value.set(tint.r, tint.g, tint.b, K.bermLight);
    },
    dispose() { tex?.dispose(); },
  };
}

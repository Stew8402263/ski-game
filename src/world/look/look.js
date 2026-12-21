// The art-pass extras around the world: light, sky and shadows, falling
// snow, and the tilt-shift blur at the screen's top and edges (done by the
// browser on a see-through layer above the game, not by extra 3D passes).
import * as THREE from 'three';
import { createLighting } from './lighting.js';
import { createSnowfall } from './snowfall.js';

/**
 * @param {object} o
 * @param {THREE.Scene} o.scene
 * @param {THREE.WebGLRenderer} o.renderer
 * @param {typeof import('../../config/tuning.js').tuning} o.tuning
 * @param {number} o.fogNear
 * @param {number} o.fogFar
 * @param {number} o.far the camera's far distance
 */
export function createLook(o) {
  const L = o.tuning.look;
  const lighting = createLighting(o.scene, o.renderer, o.tuning, { fogNear: o.fogNear, fogFar: o.fogFar, skyRadius: o.far * 0.9 });
  const snowfall = createSnowfall(o.scene, o.tuning);
  const tilt = /** @type {HTMLElement} */ (document.getElementById('tilt-shift'));
  let blur = -1, clear = -1;
  /** Set false by the quality ladder when the game is too slow for the blur. */
  let blurAllowed = true;

  // Everything already in the world catches shadows (the snow, rails, kickers).
  o.scene.traverse((obj) => {
    if (obj instanceof THREE.Mesh && !(obj.material instanceof THREE.ShaderMaterial)) obj.receiveShadow = true;
  });

  return {
    lighting,
    /** Whether the edge blur is on screen now. */
    get blurOn() { return blur > 0; },
    /** @param {boolean} v false turns the edge blur off to save time */
    setBlurAllowed(v) { blurAllowed = v; },
    /**
     * Each drawn frame.
     * @param {THREE.Camera} camera
     * @param {THREE.Vector3} focus the skier
     * @param {number} frameTime seconds
     * @param {number} pixelRatio
     */
    update(camera, focus, frameTime, pixelRatio) {
      lighting.update(camera, focus);
      snowfall.update(camera, frameTime, pixelRatio);
      const wantBlur = blurAllowed ? L.tiltShiftBlur : 0;
      if (wantBlur !== blur || L.tiltShiftClear !== clear) {
        blur = wantBlur; clear = L.tiltShiftClear;
        tilt.style.display = blur > 0 ? 'block' : 'none';
        tilt.style.setProperty('--tilt-blur', `${blur}px`);
        tilt.style.setProperty('--tilt-clear', `${Math.round(clear * 100)}%`);
      }
    },
  };
}

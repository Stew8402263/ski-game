// The matched look around the world you ski in: the low sun and its
// shadows, haze and sky, falling snow, and the picture pipeline (blur and
// colour grade). The snow, trees, rocks, skier and spray are their own files.
// The "Real sky and haze" switch swaps the sliders' sun, haze and sky for the
// physical ones (atmosphere/), live, with its own brightness for the picture.
import * as THREE from 'three';
import { createLookLight } from './light.js';
import { createSky } from './sky.js';
import { createPost } from './post.js';
import { createFlakes } from './flakes.js';
import { createAtmosphere, PRESET_GROUPS } from './atmosphere/index.js';

/**
 * The tuning as the picture pipeline should see it: the same live object, but
 * while the physical sky is on, the grade's brightness, contrast and range
 * come from the sky's settings. The saved sliders are never changed.
 * @param {typeof import('../config/tuning.js').tuning} tuning
 * @param {import('../core/graphics.js').Graphics} graphics
 * @returns {typeof import('../config/tuning.js').tuning}
 */
export function gradeWithSky(tuning, graphics) {
  const G = tuning.lookGrade, S = tuning.sky;
  const preset = () => tuning[PRESET_GROUPS[graphics.skyPreset]];
  const pick = (/** @type {() => number} */ sky, /** @type {() => number} */ plain) => ({ get: () => (graphics.sky ? sky() : plain()) });
  const grade = Object.create(G, {
    exposure: pick(() => preset().exposure, () => G.exposure),
    contrast: pick(() => preset().contrast, () => G.contrast),
    brightest: pick(() => S.brightest, () => G.brightest),
    darkest: pick(() => S.darkest, () => G.darkest),
  });
  return Object.create(tuning, { lookGrade: { value: grade } });
}

/**
 * @param {object} o
 * @param {THREE.Scene} o.scene
 * @param {THREE.WebGLRenderer} o.renderer
 * @param {typeof import('../config/tuning.js').tuning} o.tuning
 * @param {(x: number, z: number) => number} o.heightAt the ground, for fitting the shadows
 * @param {number} o.far the camera's far distance
 * @param {import('../core/graphics.js').Graphics} o.graphics the graphics techniques' switches, read live
 */
export function createWorldLook(o) {
  const { scene, tuning, graphics } = o;
  const atmosphere = createAtmosphere(tuning);
  atmosphere.update(graphics.skyPreset, graphics.sky);
  const light = createLookLight(scene, o.renderer, tuning, o.heightAt);
  const sky = createSky(scene, tuning, o.far * 0.9, atmosphere);
  const flakes = createFlakes(scene, tuning);
  const post = createPost(o.renderer, gradeWithSky(tuning, graphics));
  return {
    /** The sun and sky, for anything else that needs them (see atmosphere/index.js). */
    atmosphere,
    /** Everything lit that's in the world now catches the sun's shadows. */
    receiveShadows() {
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh && !(obj.material instanceof THREE.ShaderMaterial)) obj.receiveShadow = true;
      });
    },
    /** Call once when everything that will be drawn is in the scene: gives it all the physical haze. */
    adopt() {
      scene.traverse((obj) => {
        const m = /** @type {THREE.Mesh} */ (obj).material;
        for (const one of Array.isArray(m) ? m : m ? [m] : []) atmosphere.attach(one);
      });
    },
    /**
     * Each drawn frame, after the camera has moved.
     * @param {THREE.Camera} camera
     * @param {THREE.Vector3} focus the skier
     * @param {number} frameTime seconds
     * @param {number} pixelRatio
     */
    update(camera, focus, frameTime, pixelRatio) {
      camera.updateMatrixWorld(); // the shadow fit needs this frame's view
      atmosphere.update(graphics.skyPreset, graphics.sky);
      light.update(camera, focus, graphics.sky ? atmosphere : null);
      if (graphics.sky) sky.updateAir(camera);
      else sky.update(camera, /** @type {THREE.Fog} */ (scene.fog));
      flakes.update(camera, frameTime, pixelRatio);
    },
    /** @param {THREE.Camera} camera */
    render(camera) { post.render(scene, camera); },
    /** Whether the edge blur is drawing now. */
    get blurOn() { return post.blurOn; },
    /** @param {boolean} v false turns the edge blur off to save time */
    setBlurAllowed(v) { post.setBlurAllowed(v); },
  };
}

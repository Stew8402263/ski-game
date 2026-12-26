// The matched look around the world you ski in: the low sun and its
// shadows, haze and sky, falling snow, and the picture pipeline (blur and
// colour grade). The snow, trees, rocks, skier and spray are their own files.
import * as THREE from 'three';
import { createLookLight } from './light.js';
import { createSky } from './sky.js';
import { createPost } from './post.js';
import { createFlakes } from './flakes.js';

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
  const { scene, tuning } = o;
  const light = createLookLight(scene, o.renderer, tuning, o.heightAt);
  const sky = createSky(scene, tuning, o.far * 0.9);
  const flakes = createFlakes(scene, tuning);
  const post = createPost(o.renderer, tuning);
  return {
    /** Everything lit that's in the world now catches the sun's shadows. */
    receiveShadows() {
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh && !(obj.material instanceof THREE.ShaderMaterial)) obj.receiveShadow = true;
      });
    },
    /** Call once when everything that will be drawn is in the scene. */
    adopt() {},
    /**
     * Each drawn frame, after the camera has moved.
     * @param {THREE.Camera} camera
     * @param {THREE.Vector3} focus the skier
     * @param {number} frameTime seconds
     * @param {number} pixelRatio
     */
    update(camera, focus, frameTime, pixelRatio) {
      camera.updateMatrixWorld(); // the shadow fit needs this frame's view
      light.update(camera, focus);
      sky.update(camera, /** @type {THREE.Fog} */ (scene.fog));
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

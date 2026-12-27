// Carved ski tracks: fills in the shared snow-depth map (press.js).
import * as THREE from 'three';

/**
 * @param {object} o
 * @param {THREE.WebGLRenderer} o.renderer
 * @param {typeof import('../../config/tuning.js').tuning} o.tuning read live
 * @param {ReturnType<typeof import('../tracks.js').createTracks>} o.tracks
 * @param {import('./press.js').Press} o.press the shared uniforms to fill in
 */
export function createCarve(o) {
  const { press } = o;
  return {
    /**
     * Each drawn frame, after the tracks and before the world is drawn.
     * @param {THREE.Vector3} at the skier, as drawn
     * @param {boolean} on the "Carved tracks" switch
     */
    update(at, on) { press.uPressMap.value.w = 0; void at; void on; },
    dispose() {},
  };
}

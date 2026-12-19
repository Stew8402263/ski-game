// Simple follow camera for the test scene: behind and above the skier,
// smoothly catching up. The real Mountain and Chase views come in Milestone 3.
import * as THREE from 'three';

/**
 * @param {import('../world/slope.js').Slope} slope
 * @param {typeof import('../config/tuning.js').tuning} tuning
 */
export function createFollowCamera(slope, tuning) {
  const c = tuning.camera;
  const camera = new THREE.PerspectiveCamera(c.fovTall, 1, 0.1, 1500);
  const want = new THREE.Vector3();
  const look = new THREE.Vector3();
  let first = true;

  /**
   * @param {THREE.Vector3} target skier position
   * @param {number} frameTime seconds since last frame
   */
  function update(target, frameTime) {
    want.copy(target).addScaledVector(slope.down, -c.behind).addScaledVector(slope.normal, c.above);
    if (first || camera.position.distanceTo(want) > 50) {
      camera.position.copy(want);
      first = false;
    } else {
      const k = 1 - Math.exp(-c.followRate * frameTime);
      camera.position.lerp(want, k);
    }
    look.copy(target).addScaledVector(slope.down, c.lookAhead);
    camera.lookAt(look);
  }

  /**
   * @param {number} width
   * @param {number} height
   */
  function resize(width, height) {
    camera.aspect = width / height;
    camera.fov = height >= width ? c.fovTall : c.fovWide;
    camera.updateProjectionMatrix();
  }

  return { camera, update, resize };
}

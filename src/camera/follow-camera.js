// Simple chase camera for Milestone 2: behind the skier's direction of
// travel and a bit above, swinging round smoothly after turns and never
// dipping into the snow. Mountain view and Chase view proper come in Milestone 3.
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
  const smoothLook = new THREE.Vector3();
  let yaw = 0;
  let first = true;
  let tall = true;

  /**
   * @param {THREE.Vector3} target skier position
   * @param {import('../skier/physics.js').SkierState} s skier state, for the travel direction
   * @param {number} frameTime seconds since last frame
   */
  function update(target, s, frameTime) {
    const flatSpeed = Math.hypot(s.vx, s.vz);
    const travel = flatSpeed > 1 ? Math.atan2(s.vx, -s.vz) : s.heading;
    if (first) yaw = travel;
    let d = travel - yaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    yaw += d * (1 - Math.exp(-c.turnFollowRate * frameTime));

    const fx = Math.sin(yaw), fz = -Math.cos(yaw);
    want.set(target.x - fx * c.behind, target.y + c.above, target.z - fz * c.behind);
    const ground = slope.shape.heightAt(want.x, want.z) + c.groundClearance;
    if (want.y < ground) want.y = ground;

    look.set(target.x + fx * c.lookAhead, 0, target.z + fz * c.lookAhead);
    look.y = Math.min(target.y, slope.shape.heightAt(look.x, look.z)) + 1;

    if (first || camera.position.distanceTo(want) > 50) {
      camera.position.copy(want);
      smoothLook.copy(look);
      first = false;
    } else {
      const k = 1 - Math.exp(-c.followRate * frameTime);
      camera.position.lerp(want, k);
      smoothLook.lerp(look, k);
    }
    camera.lookAt(smoothLook);
    const fov = tall ? c.fovTall : c.fovWide;
    if (camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
  }

  /**
   * @param {number} width
   * @param {number} height
   */
  function resize(width, height) {
    camera.aspect = width / height;
    tall = height >= width;
    camera.fov = tall ? c.fovTall : c.fovWide;
    camera.updateProjectionMatrix();
  }

  /** Jump straight to the skier on the next frame (e.g. after going back to the top). */
  function snap() { first = true; }

  return { camera, update, resize, snap };
}

// The look lab's camera: behind and above the skier, looking down the hill
// (−z), turned so the skier sits where the GMA reference shot has them.
import * as THREE from 'three';
import { orbitOffset, aimTilt } from '../camera/framing.js';

/** The camera aims this far above the skier's feet, metres. */
export const AIM_HEIGHT = 0.8;

/**
 * @typedef {object} LabCameraSettings
 * @property {number} pitchDeg look-down angle from level, degrees
 * @property {number} distance metres from the skier
 * @property {number} fovWide vertical field of view, phone sideways
 * @property {number} fovTall vertical field of view, phone upright
 * @property {number} skierX 0 left .. 1 right
 * @property {number} skierY 0 top .. 1 bottom
 */

const look = new THREE.Vector3();

/**
 * Places the camera for a skier standing at `focus`.
 * @param {THREE.PerspectiveCamera} camera its aspect must already be set
 * @param {{ x: number, y: number, z: number }} focus the skier's feet
 * @param {LabCameraSettings} c
 */
export function aimLabCamera(camera, focus, c) {
  const fov = camera.aspect < 1 ? c.fovTall : c.fovWide;
  if (camera.fov !== fov) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
  const o = orbitOffset(0, c.pitchDeg, c.distance);
  look.set(focus.x, focus.y + AIM_HEIGHT, focus.z);
  camera.position.set(look.x + o.x, look.y + o.y, look.z + o.z);
  camera.up.set(0, 1, 0);
  camera.lookAt(look);
  // Turn so the skier sits left or right of the middle, then tilt so they sit lower.
  const halfV = (fov * Math.PI) / 360;
  camera.rotateY(Math.atan((2 * c.skierX - 1) * Math.tan(halfV) * camera.aspect));
  camera.rotateX(aimTilt(c.skierY, fov));
  camera.updateMatrixWorld();
}

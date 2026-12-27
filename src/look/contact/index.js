// Soft contact shadows where trees and rocks meet the snow.

/**
 * @param {object} o
 * @param {import('three').Scene} o.scene
 * @param {typeof import('../../config/tuning.js').tuning} o.tuning read live
 * @param {ReturnType<typeof import('../../world/mountain/mountain.js').createMountain>} o.world
 */
export function createContactShadows(o) {
  void o;
  return {
    /** Each drawn frame, after the world's own update. @param {import('three').Camera} camera @param {boolean} on the "Contact shadows" switch */
    update(camera, on) { void camera; void on; },
  };
}

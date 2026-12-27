// The Deep powder folder's wireframe: draws the world as its triangles, for
// checking the ground. Changes nothing until it's first switched on.
import * as THREE from 'three';

/** @param {THREE.Scene} scene */
export function createWireframe(scene) {
  let shown = false;
  return {
    /** @param {boolean} on */
    set(on) {
      if (on === shown) return;
      shown = on;
      scene.traverse((o) => {
        const m = /** @type {THREE.Mesh} */ (o).material;
        for (const one of Array.isArray(m) ? m : m ? [m] : []) {
          if ('wireframe' in one && !(one instanceof THREE.ShaderMaterial)) /** @type {THREE.MeshLambertMaterial} */ (one).wireframe = on;
        }
      });
    },
  };
}

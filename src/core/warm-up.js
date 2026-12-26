// Draws a scrap of everything once, behind the start screen, so nothing is
// made ready for the first time while you ski. Without this, the first time
// your gondola cabin appeared, three shaders were compiled in one frame.
//
// It really draws, into the same off-screen picture as the game: phones also
// prepare each shader again for the picture and blending it's used with, and
// only a real draw does that. One triangle of each thing is enough, and the
// frame that follows covers it.
import * as THREE from 'three';

/**
 * @param {THREE.Scene} scene
 * @param {() => void} draw draws one whole frame of it
 */
export function warmUp(scene, draw) {
  /** @type {(() => void)[]} */ const undo = [];
  const shortened = new Set();
  scene.traverse((o) => {
    const mesh = /** @type {THREE.InstancedMesh} */ (o), geo = /** @type {THREE.InstancedBufferGeometry | undefined} */ (mesh.geometry);
    // Lights stay as they are: which ones shine decides which shaders are used.
    if (!geo && (/** @type {any} */ (o).isLight || !o.children.length)) return;
    const { visible, frustumCulled } = o;
    o.visible = true;
    o.frustumCulled = false;
    undo.push(() => { o.visible = visible; o.frustumCulled = frustumCulled; });
    if (!geo) return;
    if (mesh.isInstancedMesh && mesh.count === 0) { mesh.count = 1; undo.push(() => { mesh.count = 0; }); }
    if (shortened.has(geo)) return;
    shortened.add(geo);
    const { start, count } = geo.drawRange;
    geo.setDrawRange(start, Math.min(count, 3));
    undo.push(() => geo.setDrawRange(start, count));
    if (geo.isInstancedBufferGeometry) {
      const n = geo.instanceCount;
      geo.instanceCount = 1;
      undo.push(() => { geo.instanceCount = n; });
    }
  });
  try { draw(); } finally { while (undo.length) /** @type {() => void} */ (undo.pop())(); }
}

/**
 * Gives copied (instanced) things their own shadow materials. Three.js uses
 * one for everything, and each time it goes from a copied thing to a single
 * one and back, it works out again which shader that needs: a good part of
 * the game's own time in every frame. The shadows are the same.
 * @param {THREE.Scene} scene
 */
export function splitShadowMaterials(scene) {
  const plain = new THREE.MeshDepthMaterial(), tinted = new THREE.MeshDepthMaterial();
  scene.traverse((o) => {
    const mesh = /** @type {THREE.InstancedMesh} */ (o);
    if (mesh.isInstancedMesh && mesh.castShadow && !mesh.customDepthMaterial) mesh.customDepthMaterial = mesh.instanceColor ? tinted : plain;
  });
}

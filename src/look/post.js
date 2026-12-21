// The matched look's picture pipeline. The scene is drawn into an
// off-screen picture first (with antialiasing, in 8-bit sRGB like the
// screen), then one full-screen pass grades it onto the screen. Draw calls
// and triangles are counted over every pass, so the lab's numbers stay honest.
import * as THREE from 'three';
import { createCompositeMaterial, updateComposite } from './composite.js';

/**
 * @param {THREE.WebGLRenderer} renderer
 * @param {typeof import('../config/tuning.js').tuning} tuning read live each frame
 */
export function createPost(renderer, tuning) {
  const G = tuning.lookGrade;
  /** @type {THREE.WebGLRenderTarget | null} */
  let target = null;
  const size = new THREE.Vector2();
  const composite = createCompositeMaterial();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), composite);
  quad.frustumCulled = false;
  const screen = new THREE.Scene();
  screen.add(quad);
  const screenCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  // Several passes make one frame, so the counters are cleared by hand.
  renderer.info.autoReset = false;

  /** Makes (or remakes) the off-screen picture at the screen's size. */
  function fit() {
    renderer.getDrawingBufferSize(size);
    const samples = G.samples >= 3 ? 4 : G.samples >= 1 ? 2 : 0;
    if (target && target.width === size.x && target.height === size.y && target.samples === samples) return target;
    target?.dispose();
    target = new THREE.WebGLRenderTarget(size.x, size.y, {
      samples, type: THREE.UnsignedByteType, colorSpace: THREE.SRGBColorSpace,
      minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false,
    });
    return target;
  }

  return {
    /** Draws one frame. @param {THREE.Scene} scene @param {THREE.Camera} camera */
    render(scene, camera) {
      renderer.info.reset();
      const t = fit();
      renderer.setRenderTarget(t);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      composite.uniforms.tScene.value = t.texture;
      updateComposite(composite, G, size.x / Math.max(1, size.y));
      renderer.render(screen, screenCam);
    },
    /** Extra full-screen passes this pipeline adds (for the stats). */
    get passes() { return 1; },
    dispose() {
      target?.dispose();
      target = null;
      quad.geometry.dispose();
      composite.dispose();
    },
  };
}

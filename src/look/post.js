// The matched look's picture pipeline. The scene is drawn into an
// off-screen picture first (with antialiasing, in 8-bit sRGB like the
// screen). A quarter-size blurred copy is made from it (blur.js), and the
// sunbeams when there are any (rays/), then one full-screen pass mixes them
// and grades the result onto the screen.
// Draw calls and triangles are counted over every pass, so the lab's
// numbers stay honest.
import * as THREE from 'three';
import { createCompositeMaterial, updateComposite } from './composite.js';
import { createBlur } from './blur.js';

/**
 * @param {THREE.WebGLRenderer} renderer
 * @param {typeof import('../config/tuning.js').tuning} tuning read live each frame
 * @param {import('./composite.js').SnowTone | null} [tone] care for bright snow, read live each frame
 * @param {import('./rays/index.js').Rays | null} [rays] the sunbeams, drawn only while `active`
 */
export function createPost(renderer, tuning, tone = null, rays = null) {
  const G = tuning.lookGrade, B = tuning.lookBlur;
  const blur = createBlur(renderer);
  let blurAllowed = true, blurActive = false;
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
      resolveDepthBuffer: false, storeMultisampledDepthBuffer: false, // nothing reads the depth afterwards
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
      blurActive = blurAllowed && (B.amount > 0 || B.glow > 0);
      const blurred = blurActive ? blur.render(t.texture, size.x, size.y, B.size * renderer.getPixelRatio()) : null;
      const beams = rays?.active ? rays.render(t.texture, size.x, size.y) : null;
      renderer.setRenderTarget(null);
      composite.uniforms.tScene.value = t.texture;
      updateComposite(composite, G, B, blurred, size.x / Math.max(1, size.y), tone, beams ? rays : null, beams);
      renderer.render(screen, screenCam);
    },
    /** Extra full-screen passes this pipeline adds (for the stats). */
    get passes() { return (blurActive ? 4 : 1) + (rays?.passes ?? 0); },
    /** Whether the blur is drawing (the quality governor turns it off first when fps drops). */
    get blurOn() { return blurActive; },
    /** @param {boolean} v */
    setBlurAllowed(v) { blurAllowed = v; },
    /** Gives the big picture's memory back while something else is on the screen; the next frame makes it again. */
    rest() { target?.dispose(); target = null; composite.uniforms.tScene.value = null; },
    dispose() {
      blur.dispose();
      target?.dispose();
      target = null;
      quad.geometry.dispose();
      composite.dispose();
    },
  };
}

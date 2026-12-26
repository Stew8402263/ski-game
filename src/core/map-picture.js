// Smooth edges for the piste map. The game's own picture gets its smooth
// edges off-screen (look/post.js) and only its last, flat pass goes to the
// screen, so the screen itself needs no smoothing and no depth: leaving both
// out saves many megabytes on the big inner screen. The map is the one thing
// that used them, so it gets an off-screen picture of its own, kept only
// while the map is open.
import * as THREE from 'three';

/** @param {THREE.WebGLRenderer} renderer */
export function createMapPicture(renderer) {
  /** @type {THREE.WebGLRenderTarget | null} */ let target = null;
  const size = new THREE.Vector2();
  const flat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms: { tMap: { value: null } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform sampler2D tMap; varying vec2 vUv;
      void main() { gl_FragColor = vec4(texture2D(tMap, vUv).rgb, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), flat), scene = new THREE.Scene();
  quad.frustumCulled = false;
  scene.add(quad);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  return {
    /** @param {() => void} draw draws the map with the renderer */
    render(draw) {
      renderer.getDrawingBufferSize(size);
      if (!target) {
        target = new THREE.WebGLRenderTarget(size.x, size.y, {
          samples: 4, colorSpace: THREE.SRGBColorSpace, generateMipmaps: false,
          resolveDepthBuffer: false, storeMultisampledDepthBuffer: false,
        });
      }
      if (target.width !== size.x || target.height !== size.y) target.setSize(size.x, size.y);
      renderer.setRenderTarget(target);
      draw();
      renderer.setRenderTarget(null);
      flat.uniforms.tMap.value = target.texture;
      renderer.render(scene, camera);
    },
    /** Gives its memory back, once the map is closed. */
    free() { target?.dispose(); target = null; flat.uniforms.tMap.value = null; },
  };
}

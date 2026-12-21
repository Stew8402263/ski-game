// The matched look's tilt-shift blur and haze helpers. The picture is
// shrunk to a quarter of its width and height, then blurred there across
// and down (cheap, because a quarter-size picture has 1/16 of the pixels).
// The last pass (composite.js) mixes the blurred copy back in towards the
// top, bottom and sides of the screen, leaving a sharp band around the
// skier, like a photo of a tiny model.
import * as THREE from 'three';

/** Most texture reads each way from the middle in one blur pass. */
export const MAX_TAPS = 8;

/**
 * A Gaussian blur as a few texture reads: each read sits between two
 * pixels so the graphics chip averages them for free. Weights sum to 1.
 * @param {number} sigma blur size in (quarter-size) pixels
 * @param {number} [max] most reads each side of the middle
 * @returns {{ offsets: number[], weights: number[] }} middle first; unused reads have weight 0
 */
export function blurTaps(sigma, max = MAX_TAPS) {
  const s = Math.max(0.01, sigma);
  const radius = Math.min(max * 2, Math.max(1, Math.ceil(s * 3)));
  const w = [];
  for (let i = 0; i <= radius; i++) w.push(Math.exp(-(i * i) / (2 * s * s)));
  const total = w[0] + 2 * w.slice(1).reduce((a, b) => a + b, 0);
  const offsets = [0], weights = [w[0] / total];
  for (let i = 1; i <= radius; i += 2) {
    const a = w[i], b = i + 1 <= radius ? w[i + 1] : 0;
    offsets.push((i * a + (i + 1) * b) / (a + b));
    weights.push((a + b) / total);
  }
  while (offsets.length < max + 1) { offsets.push(0); weights.push(0); }
  return { offsets, weights };
}

/**
 * How blurred each spot of the screen is, 0 (sharp) to 1. A sharp band
 * runs across at `focusY` (0 = top, 1 = bottom), `clear` high on each
 * side; the blur grows over `ramp` above and below it, and towards the
 * left and right edges by `edge`. Mirrors the shader in composite.js.
 * @param {number} x 0..1 across @param {number} y 0..1 down
 * @param {{ focusY: number, clear: number, ramp: number, edge: number }} o
 */
export function tiltMask(x, y, o) {
  const smooth = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ v) => {
    const t = Math.min(1, Math.max(0, (v - a) / Math.max(1e-6, b - a)));
    return t * t * (3 - 2 * t);
  };
  const band = smooth(o.clear, o.clear + o.ramp, Math.abs(y - o.focusY));
  const side = o.edge * smooth(0.5, 1, Math.abs(x - 0.5) * 2);
  return Math.max(band, side);
}

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

// Shrinks to a quarter: four reads, each averaging a 2 × 2 block.
const downFragment = /* glsl */ `
  uniform sampler2D tSrc; uniform vec2 uTexel;
  varying vec2 vUv;
  void main() {
    vec3 c = texture2D(tSrc, vUv + uTexel * vec2(-1.0, -1.0)).rgb + texture2D(tSrc, vUv + uTexel * vec2(1.0, -1.0)).rgb
      + texture2D(tSrc, vUv + uTexel * vec2(-1.0, 1.0)).rgb + texture2D(tSrc, vUv + uTexel * vec2(1.0, 1.0)).rgb;
    gl_FragColor = vec4(c * 0.25, 1.0);
  }`;

const blurFragment = /* glsl */ `
  uniform sampler2D tSrc; uniform vec2 uStep;
  uniform float uOffsets[${MAX_TAPS + 1}]; uniform float uWeights[${MAX_TAPS + 1}];
  varying vec2 vUv;
  void main() {
    vec3 c = texture2D(tSrc, vUv).rgb * uWeights[0];
    for (int i = 1; i <= ${MAX_TAPS}; i++) {
      vec2 o = uStep * uOffsets[i];
      c += (texture2D(tSrc, vUv + o).rgb + texture2D(tSrc, vUv - o).rgb) * uWeights[i];
    }
    gl_FragColor = vec4(c, 1.0);
  }`;

/** @param {THREE.WebGLRenderer} renderer */
export function createBlur(renderer) {
  const opts = {
    type: THREE.UnsignedByteType, colorSpace: THREE.SRGBColorSpace, depthBuffer: false,
    minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false,
  };
  const a = new THREE.WebGLRenderTarget(1, 1, opts), b = new THREE.WebGLRenderTarget(1, 1, opts);
  const down = new THREE.ShaderMaterial({
    vertexShader, fragmentShader: downFragment, depthTest: false, depthWrite: false,
    uniforms: { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } },
  });
  const blur = new THREE.ShaderMaterial({
    vertexShader, fragmentShader: blurFragment, depthTest: false, depthWrite: false,
    uniforms: {
      tSrc: { value: null }, uStep: { value: new THREE.Vector2() },
      uOffsets: { value: new Array(MAX_TAPS + 1).fill(0) }, uWeights: { value: new Array(MAX_TAPS + 1).fill(0) },
    },
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), down);
  quad.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(quad);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  let lastSigma = -1;

  /**
   * @param {THREE.WebGLRenderTarget} target @param {THREE.Texture} src
   * @param {THREE.ShaderMaterial} mat
   */
  function pass(target, src, mat) {
    mat.uniforms.tSrc.value = src;
    quad.material = mat;
    renderer.setRenderTarget(target);
    renderer.render(scene, cam);
  }

  return {
    /**
     * The blurred quarter-size copy of `src`.
     * @param {THREE.Texture} src the drawn scene @param {number} w @param {number} h its size in pixels
     * @param {number} sigma blur size in full-size pixels
     */
    render(src, w, h, sigma) {
      const qw = Math.max(1, Math.round(w / 4)), qh = Math.max(1, Math.round(h / 4));
      if (a.width !== qw || a.height !== qh) { a.setSize(qw, qh); b.setSize(qw, qh); }
      if (sigma !== lastSigma) {
        lastSigma = sigma;
        const t = blurTaps(sigma / 4);
        blur.uniforms.uOffsets.value = t.offsets;
        blur.uniforms.uWeights.value = t.weights;
      }
      down.uniforms.uTexel.value.set(1 / w, 1 / h);
      pass(a, src, down);
      blur.uniforms.uStep.value.set(1 / qw, 0);
      pass(b, a.texture, blur);
      blur.uniforms.uStep.value.set(0, 1 / qh);
      pass(a, b.texture, blur);
      renderer.setRenderTarget(null);
      return a.texture;
    },
    dispose() {
      a.dispose(); b.dispose(); down.dispose(); blur.dispose(); quad.geometry.dispose();
    },
  };
}

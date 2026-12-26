// The beams that spread from the sun when it's on the screen or just off it.
// The sky leaves its mark in the drawn picture's alpha (0 = open sky, 1 =
// something solid; see markSky), so trees and ridges cast their shapes
// without drawing the scene again, and bright snow can't pass for sky. Two
// small passes, each an eighth of the picture's width and height, smear that
// mark away from the sun: 12 steps, then 8 steps inside each of those.
import * as THREE from 'three';

/** The beams' picture is this many times smaller than the screen, each way. */
export const SHRINK = 8;
const STEPS = 12, FINE = 8;

/**
 * Makes a sky material leave 0 in the picture's alpha. Its colours are
 * written exactly as before, and nothing else reads that alpha. Call before
 * the material is first drawn. Safe to call again.
 * @param {THREE.Material} m
 */
export function markSky(m) {
  if (m.blending === THREE.CustomBlending) return;
  m.blending = THREE.CustomBlending;
  m.blendEquation = THREE.AddEquation;
  m.blendSrc = THREE.OneFactor;
  m.blendDst = THREE.ZeroFactor;
  m.blendSrcAlpha = THREE.ZeroFactor;
  m.blendDstAlpha = THREE.ZeroFactor;
}

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

// The light is kept as its square root, so 256 levels are enough for soft, dark gradients.
const gather = /* glsl */ `
  uniform sampler2D tScene; uniform vec2 uSun, uScale; uniform float uReach, uFall, uGlow;
  varying vec2 vUv;
  void main() {
    vec2 way = (uSun - vUv) * uReach;
    float sum = 0.0;
    for (int i = 0; i < ${STEPS}; i++) {
      float k = float(i) / ${STEPS}.0;
      vec2 at = vUv + way * k;
      vec2 off = (at - uSun) * uScale;
      float glow = exp(-dot(off, off) * uGlow);
      sum += (1.0 - texture2D(tScene, at).a) * glow * (1.0 - uFall * k);
    }
    gl_FragColor = vec4(sqrt(sum / ${STEPS}.0), 0.0, 0.0, 1.0);
  }`;

const smear = /* glsl */ `
  uniform sampler2D tRays; uniform vec2 uSun, uScale; uniform float uReach, uCore, uCrisp; uniform vec3 uSkier;
  varying vec2 vUv;
  void main() {
    vec2 way = (uSun - vUv) * (uReach / ${STEPS}.0);
    float sum = 0.0;
    for (int i = 0; i < ${FINE}; i++) {
      float v = texture2D(tRays, vUv + way * (float(i) / ${FINE}.0)).r;
      sum += v * v;
    }
    // Leans on the brightest streaks, so they stand out from the haze between them.
    sum = pow(max(sum / ${FINE}.0, 0.0), uCrisp);
    // Weaker over the sun itself, which is bright enough already.
    float d = length((vUv - uSun) * uScale);
    sum *= 1.0 - uCore * exp(-d * d * 20.0);
    // The skier keeps their colours and contrast.
    sum *= smoothstep(uSkier.z, 2.0 * uSkier.z + 1e-4, length((vUv - uSkier.xy) * uScale));
    float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.00583715, 0.06711056)))) - 0.5;
    gl_FragColor = vec4(max(0.0, sqrt(sum) + n / 255.0), 0.0, 0.0, 1.0);
  }`;

/** @param {THREE.WebGLRenderer} renderer */
export function createBeams(renderer) {
  const opts = {
    format: THREE.RedFormat, type: THREE.UnsignedByteType, depthBuffer: false,
    minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false,
  };
  const a = new THREE.WebGLRenderTarget(1, 1, opts), b = new THREE.WebGLRenderTarget(1, 1, opts);
  const sun = { value: new THREE.Vector2() }, scale = { value: new THREE.Vector2(1, 1) }, reach = { value: 0.8 };
  const first = new THREE.ShaderMaterial({
    vertexShader, fragmentShader: gather, depthTest: false, depthWrite: false,
    uniforms: { tScene: { value: null }, uSun: sun, uScale: scale, uReach: reach, uFall: { value: 0.5 }, uGlow: { value: 1 } },
  });
  const second = new THREE.ShaderMaterial({
    vertexShader, fragmentShader: smear, depthTest: false, depthWrite: false,
    uniforms: { tRays: { value: a.texture }, uSun: sun, uScale: scale, uReach: reach, uCore: { value: 0 }, uCrisp: { value: 1 }, uSkier: { value: new THREE.Vector3() } },
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), first);
  quad.frustumCulled = false;
  const scene = new THREE.Scene().add(quad), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  return {
    /** Extra passes when it draws. */
    passes: 2,
    /**
     * @param {THREE.Texture} picture the drawn scene, with the sky's mark in its alpha
     * @param {number} w @param {number} h its size in pixels
     * @param {{ x: number, y: number }} at the sun, −1 to 1 on the screen
     * @param {{ x: number, y: number, r: number }} skier −1 to 1 on the screen; r = the clear radius, 1 = half the screen's height
     * @param {typeof import('../../config/tuning.js').tuning.rays} S
     * @returns {THREE.Texture} the beams' light in red, as a square root
     */
    render(picture, w, h, at, skier, S) {
      const qw = Math.max(1, Math.round(w / SHRINK)), qh = Math.max(1, Math.round(h / SHRINK));
      if (a.width !== qw || a.height !== qh) { a.setSize(qw, qh); b.setSize(qw, qh); }
      const short = Math.min(w, h);
      sun.value.set(at.x * 0.5 + 0.5, at.y * 0.5 + 0.5);
      scale.value.set((2 * w) / short, (2 * h) / short); // round on any screen: 1 = half its shorter side
      reach.value = S.reach;
      first.uniforms.tScene.value = picture;
      first.uniforms.uFall.value = S.fall;
      first.uniforms.uGlow.value = 1 / Math.max(1e-4, S.glow * S.glow);
      second.uniforms.uCore.value = S.core;
      second.uniforms.uCrisp.value = S.crisp;
      second.uniforms.uSkier.value.set(skier.x * 0.5 + 0.5, skier.y * 0.5 + 0.5, (skier.r * h) / short);
      quad.material = first;
      renderer.setRenderTarget(a);
      renderer.render(scene, cam);
      quad.material = second;
      renderer.setRenderTarget(b);
      renderer.render(scene, cam);
      return b.texture;
    },
    dispose() { a.dispose(); b.dispose(); first.dispose(); second.dispose(); quad.geometry.dispose(); },
  };
}

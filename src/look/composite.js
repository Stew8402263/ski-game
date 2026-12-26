// The last full-screen pass of the matched look: takes the drawn scene,
// mixes in the blurred copy towards the edges (tilt-shift, see blur.js) and
// a soft glow, adds the sunbeams (rays/) while there are any, then applies
// the colour grade, like a photo filter.
// Brightness, contrast and saturation; a colour tint for the shadows and one
// for the highlights; the darkest and brightest colours the picture may
// reach; a soft vignette; and a little dither so smooth gradients don't
// show bands. With "Light from the sky" on, bright snow also gets its own
// contrast and eases towards white, so sunlit snow keeps its texture.
import * as THREE from 'three';

/** sRGB 0..1 to linear light. @param {number} v */
export function srgbToLinear(v) {
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

/** 0xRRGGBB to linear [r, g, b]. @param {number} hex */
export function hexToLinear(hex) {
  return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255].map((v) => srgbToLinear(v / 255));
}

/** 0xRRGGBB to sRGB [r, g, b] in 0..1. @param {number} hex */
export function hexToSrgb(hex) {
  return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255].map((v) => v / 255);
}

/**
 * A tint as a multiplier with the brightness taken out, so tinting changes
 * the colour but not how light or dark things are. Strength 0 = no tint.
 * @param {number} hex @param {number} strength 0..1
 * @returns {number[]}
 */
export function tintFactor(hex, strength) {
  const c = hexToLinear(hex);
  const y = Math.max(1e-4, 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]);
  return c.map((v) => 1 + (v / y - 1) * strength);
}

/**
 * The care taken of bright snow while the light comes from the sky.
 * @typedef {object} SnowTone
 * @property {boolean} on
 * @property {number} exposure the picture's brightness ×
 * @property {number} contrast extra contrast in bright things (0 = none, minus = calmer)
 * @property {number} from how bright a thing must be for that to start (linear, 0..1)
 * @property {number} at the brightness it leaves alone
 * @property {number} ease above this, the picture eases towards white
 */

/** What the shader does to a grey of brightness `v`, for the tests. @param {number} v linear @param {SnowTone} t */
export function snowCurve(v, t) {
  let y = v * t.exposure;
  const s = Math.min(1, Math.max(0, (y - t.from) / t.from)), w = s * s * (3 - 2 * s);
  y *= Math.pow(Math.max(y, 1e-3) / t.at, t.contrast * w);
  return y > t.ease ? 1 - (1 - t.ease) * Math.exp((t.ease - y) / (1 - t.ease)) : y;
}

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }`;

const fragmentShader = /* glsl */ `
  uniform sampler2D tScene, tBlur, tBeams;
  uniform float uHasBeams, uBeamsOnSnow, uBeamsOnDark;
  uniform vec3 uBeams;
  uniform float uHasBlur, uBlur, uFocusY, uClear, uRamp, uEdge, uGlow, uGlowFrom;
  uniform float uExposure, uContrast, uSaturation, uBalance;
  uniform vec3 uShadowTint, uHighlightTint, uLift, uGain;
  uniform float uVignette, uVignetteSize, uDither;
  uniform vec2 uAspect;
  uniform float uTone, uToneExposure, uToneContrast, uToneFrom, uToneAt, uToneEase;
  varying vec2 vUv;

  vec3 toSrgb(vec3 c) {
    return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
  }
  float hash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  void main() {
    vec3 c = texture2D(tScene, vUv).rgb;
    if (uHasBlur > 0.5) {
      // Tilt-shift: sharp across the skier's band, blurred above, below and at the sides (tiltMask in blur.js).
      vec3 soft = texture2D(tBlur, vUv).rgb;
      float band = smoothstep(uClear, uClear + uRamp, abs(1.0 - vUv.y - uFocusY));
      float side = uEdge * smoothstep(0.5, 1.0, abs(vUv.x - 0.5) * 2.0);
      c = mix(c, soft, uBlur * max(band, side));
      c += uGlow * max(soft - uGlowFrom, 0.0);
    }
    if (uHasBeams > 0.5) {
      // Light added like a second exposure, so it can't push anything past white. The sky (alpha 0) gets
      // all of it, snow some, and dark things like trees hardly any: they keep standing out from the snow.
      float beam = texture2D(tBeams, vUv).r;
      float solid = mix(uBeamsOnDark, uBeamsOnSnow, smoothstep(0.03, 0.2, dot(c, vec3(0.2126, 0.7152, 0.0722))));
      c += uBeams * (beam * beam * mix(1.0, solid, texture2D(tScene, vUv).a)) * max(1.0 - c, 0.0);
    }
    c *= uExposure;
    // Contrast around mid grey, done on a log scale like a camera.
    c = 0.18 * pow(max(c, vec3(1e-5)) / 0.18, vec3(uContrast));
    float y = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = max(mix(vec3(y), c, uSaturation), 0.0);
    // Shadows lean one colour, highlights another (judged by brightness as you see it).
    float w = smoothstep(0.0, 1.0, clamp(pow(y, 1.0 / 2.2) + uBalance, 0.0, 1.0));
    c *= mix(uShadowTint, uHighlightTint, w);
    if (uTone > 0.5) {
      // Texture in bright snow: contrast around the snow's own brightness, fading out below it (snowCurve above).
      c *= uToneExposure;
      float bright = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c *= pow(max(bright, 1e-3) / uToneAt, uToneContrast * smoothstep(uToneFrom, 2.0 * uToneFrom, bright));
      // Easing towards white by the brightest channel keeps the colour.
      float top = max(max(c.r, c.g), c.b);
      if (top > uToneEase) c *= (1.0 - (1.0 - uToneEase) * exp((uToneEase - top) / (1.0 - uToneEase))) / top;
    }
    vec3 s = toSrgb(clamp(c, 0.0, 1.0));
    // Black becomes the darkest colour and white the brightest.
    s = uLift + s * (uGain - uLift);
    vec2 d = (vUv - 0.5) * uAspect;
    s *= 1.0 - uVignette * smoothstep(uVignetteSize, uVignetteSize + 0.6, length(d));
    s += (hash(gl_FragCoord.xy) - 0.5) * uDither / 255.0;
    gl_FragColor = vec4(s, 1.0);
  }`;

/** The composite pass's material (draws straight to the screen, already in sRGB). */
export function createCompositeMaterial() {
  return new THREE.ShaderMaterial({
    vertexShader, fragmentShader,
    depthTest: false, depthWrite: false,
    uniforms: {
      tScene: { value: null }, tBlur: { value: null },
      tBeams: { value: null }, uHasBeams: { value: 0 }, uBeamsOnSnow: { value: 1 }, uBeamsOnDark: { value: 1 }, uBeams: { value: new THREE.Color(0, 0, 0) },
      uHasBlur: { value: 0 }, uBlur: { value: 0 }, uFocusY: { value: 0.6 }, uClear: { value: 0.2 }, uRamp: { value: 0.3 },
      uEdge: { value: 0 }, uGlow: { value: 0 }, uGlowFrom: { value: 1 },
      uExposure: { value: 1 }, uContrast: { value: 1 }, uSaturation: { value: 1 }, uBalance: { value: 0 },
      uShadowTint: { value: new THREE.Vector3(1, 1, 1) }, uHighlightTint: { value: new THREE.Vector3(1, 1, 1) },
      uLift: { value: new THREE.Vector3(0, 0, 0) }, uGain: { value: new THREE.Vector3(1, 1, 1) },
      uVignette: { value: 0 }, uVignetteSize: { value: 0.5 }, uDither: { value: 1 },
      uAspect: { value: new THREE.Vector2(1, 1) },
      uTone: { value: 0 }, uToneExposure: { value: 1 }, uToneContrast: { value: 0 }, uToneFrom: { value: 0.2 }, uToneAt: { value: 0.7 }, uToneEase: { value: 0.7 },
    },
  });
}

/**
 * Copies the grade and blur sliders into the material (cheap; each frame).
 * @param {THREE.ShaderMaterial} mat
 * @param {typeof import('../config/tuning.js').tuning.lookGrade} G
 * @param {typeof import('../config/tuning.js').tuning.lookBlur} B
 * @param {THREE.Texture | null} blurred the blurred copy, or null when the blur is off
 * @param {number} aspect width / height
 * @param {SnowTone | null} [tone]
 * @param {{ color: THREE.Color, onSnow: number, onDark: number } | null} [rays] the sunbeams' light, or null for none
 * @param {THREE.Texture | null} [beams] and their picture
 */
export function updateComposite(mat, G, B, blurred, aspect, tone = null, rays = null, beams = null) {
  const u = mat.uniforms;
  u.tBeams.value = beams;
  u.uHasBeams.value = rays && beams ? 1 : 0;
  if (rays) {
    u.uBeams.value.copy(rays.color);
    u.uBeamsOnSnow.value = rays.onSnow;
    u.uBeamsOnDark.value = rays.onDark;
  }
  u.uTone.value = tone?.on ? 1 : 0;
  if (tone?.on) {
    u.uToneExposure.value = tone.exposure;
    u.uToneContrast.value = tone.contrast;
    u.uToneFrom.value = Math.max(0.01, tone.from);
    u.uToneAt.value = Math.max(0.01, tone.at);
    u.uToneEase.value = Math.min(0.99, tone.ease);
  }
  u.tBlur.value = blurred;
  u.uHasBlur.value = blurred ? 1 : 0;
  u.uBlur.value = B.amount;
  u.uFocusY.value = B.focusY;
  u.uClear.value = B.clear;
  u.uRamp.value = B.ramp;
  u.uEdge.value = B.edge;
  u.uGlow.value = B.glow;
  u.uGlowFrom.value = B.glowFrom;
  u.uExposure.value = G.exposure;
  u.uContrast.value = G.contrast;
  u.uSaturation.value = G.saturation;
  u.uBalance.value = G.tintBalance;
  u.uShadowTint.value.fromArray(tintFactor(G.shadowTint, G.shadowTintStrength));
  u.uHighlightTint.value.fromArray(tintFactor(G.highlightTint, G.highlightTintStrength));
  u.uLift.value.fromArray(hexToSrgb(G.darkest));
  u.uGain.value.fromArray(hexToSrgb(G.brightest));
  u.uVignette.value = G.vignette;
  u.uVignetteSize.value = G.vignetteSize;
  u.uDither.value = G.dither;
  // Round vignette on any screen shape: measure across the longer side.
  u.uAspect.value.set(aspect >= 1 ? 1 : aspect, aspect >= 1 ? 1 / aspect : 1);
}

// Falling snow, done cheaply: a fixed cloud of flakes that wraps round the
// camera (so it never runs out), drifting down and sideways, moved entirely
// on the graphics chip. A second, sparser cloud close to the lens draws big,
// faint, out-of-focus discs, like snow drifting past a camera. Two draw calls.
import * as THREE from 'three';

const MAX_FLAKES = 1500;
const MAX_BOKEH = 60;

const vertexShader = `
  attribute float aRand;
  uniform vec3 uCam; uniform vec3 uBox; uniform float uTime; uniform float uFall;
  uniform float uSize; uniform float uAtten;
  varying float vAlpha;
  void main() {
    vec3 p = position * uBox;
    p.y -= uTime * uFall * (0.7 + 0.6 * aRand);
    p.x += uTime * 0.35 + sin(uTime * 0.8 + aRand * 6.28) * 0.5;
    p.z += cos(uTime * 0.6 + aRand * 9.1) * 0.4;
    vec3 rel = mod(p - uCam + 0.5 * uBox, uBox) - 0.5 * uBox;
    vec4 mv = viewMatrix * vec4(uCam + rel, 1.0);
    gl_Position = projectionMatrix * mv;
    float dist = max(0.5, -mv.z);
    gl_PointSize = uAtten > 0.5 ? clamp(uSize * 10.0 / dist, 1.0, 40.0) : uSize * (0.6 + 0.8 * aRand);
    // Fade out at the box edges (no popping) and right at the lens.
    vec3 edge = abs(rel) / (0.5 * uBox);
    vAlpha = (1.0 - smoothstep(0.75, 1.0, max(edge.x, max(edge.y, edge.z)))) * smoothstep(0.3, 1.5, dist);
  }`;

const fragmentShader = `
  uniform float uOpacity; uniform float uAtten;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float a = uAtten > 0.5 ? 1.0 - smoothstep(0.35, 1.0, d) : (1.0 - smoothstep(0.82, 1.0, d)) * (0.65 + 0.35 * d);
    gl_FragColor = vec4(1.0, 0.99, 1.0, a * vAlpha * uOpacity);
    if (gl_FragColor.a < 0.003) discard;
  }`;

/** @param {number} n @param {number} seed */
function cloud(n, seed) {
  let s = seed;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const pos = new Float32Array(n * 3), rnd = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    pos[i * 3] = r(); pos[i * 3 + 1] = r(); pos[i * 3 + 2] = r();
    rnd[i] = r();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aRand', new THREE.BufferAttribute(rnd, 1));
  return geo;
}

/**
 * @param {number} n points @param {number} box metres @param {number} atten 1 = flakes shrink with distance
 * @param {boolean} depthTest @param {number} seed
 */
function makePoints(n, box, atten, depthTest, seed) {
  const mat = new THREE.ShaderMaterial({
    vertexShader, fragmentShader, transparent: true, depthWrite: false, depthTest, fog: false,
    uniforms: {
      uCam: { value: new THREE.Vector3() }, uBox: { value: new THREE.Vector3(box, box * 0.8, box) },
      uTime: { value: 0 }, uFall: { value: 1 }, uSize: { value: 1 }, uAtten: { value: atten },
      uOpacity: { value: 1 },
    },
  });
  const pts = new THREE.Points(cloud(n, seed), mat);
  pts.frustumCulled = false;
  pts.renderOrder = 10;
  return pts;
}

/**
 * @param {THREE.Scene} scene
 * @param {typeof import('../../config/tuning.js').tuning} tuning
 */
export function createSnowfall(scene, tuning) {
  const L = tuning.look;
  const flakes = makePoints(MAX_FLAKES, 60, 1, true, 3);
  const bokeh = makePoints(MAX_BOKEH, 14, 0, false, 9);
  scene.add(flakes, bokeh);
  let time = 0;
  return {
    /**
     * @param {THREE.Camera} camera
     * @param {number} frameTime seconds
     * @param {number} pixelRatio
     */
    update(camera, frameTime, pixelRatio) {
      time = (time + Math.min(frameTime, 0.1)) % 10000;
      for (const [pts, count, size, opacity] of /** @type {[THREE.Points, number, number, number][]} */ ([
        [flakes, Math.min(MAX_FLAKES, L.flakes), L.flakeSize, 0.85],
        [bokeh, Math.min(MAX_BOKEH, L.bokehCount), L.bokehSize, L.bokehOpacity],
      ])) {
        const u = /** @type {THREE.ShaderMaterial} */ (pts.material).uniforms;
        u.uCam.value.copy(camera.position);
        u.uTime.value = time;
        u.uFall.value = L.fallSpeed;
        u.uSize.value = size * pixelRatio;
        u.uOpacity.value = opacity;
        pts.visible = count > 0 && opacity > 0;
        pts.geometry.setDrawRange(0, Math.max(0, Math.floor(count)));
      }
    },
  };
}

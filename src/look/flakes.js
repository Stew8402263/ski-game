// The matched look's falling snow: mostly big, soft, see-through discs, like
// out-of-focus flakes close to a camera lens, with a few small sharp ones.
// A fixed cloud wraps round the camera, moved entirely on the graphics chip,
// in one draw call.
import * as THREE from 'three';

const MAX = 600;
const BOX = 11; // metres across the cloud

const vertexShader = `
  attribute vec3 aRand;
  uniform vec3 uCam; uniform float uTime; uniform float uFall; uniform float uSmall; uniform float uBig; uniform float uSharp;
  varying float vAlpha; varying float vDisc; varying float vTint;
  void main() {
    vec3 p = position * ${BOX.toFixed(1)};
    p.y -= uTime * uFall * (0.7 + 0.6 * aRand.x);
    p.x += uTime * 0.35 + sin(uTime * 0.8 + aRand.x * 6.28) * 0.5;
    p.z += cos(uTime * 0.6 + aRand.y * 9.1) * 0.4;
    vec3 rel = mod(p - uCam + ${(BOX / 2).toFixed(1)}, ${BOX.toFixed(1)}) - ${(BOX / 2).toFixed(1)};
    vec4 mv = viewMatrix * vec4(uCam + rel, 1.0);
    gl_Position = projectionMatrix * mv;
    vDisc = step(uSharp, aRand.z);
    vTint = aRand.y;
    gl_PointSize = mix(uSmall * 0.35, mix(uSmall, uBig, aRand.x * aRand.x), vDisc);
    vec3 edge = abs(rel) / ${(BOX / 2).toFixed(1)};
    vAlpha = (1.0 - smoothstep(0.8, 1.0, max(edge.x, max(edge.y, edge.z)))) * smoothstep(0.5, 2.0, -mv.z)
      * mix(1.6, 0.25 + 0.75 * aRand.y * aRand.y, vDisc);
  }`;
const fragmentShader = `
  uniform vec3 uColor; uniform vec3 uColor2; uniform float uOpacity;
  varying float vAlpha; varying float vDisc; varying float vTint;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float disc = (1.0 - smoothstep(0.72, 1.0, d)) * (0.75 + 0.25 * smoothstep(0.3, 0.8, d)); // a slightly brighter rim
    float a = mix(1.0 - smoothstep(0.2, 1.0, d), disc, vDisc) * vAlpha * uOpacity;
    if (a < 0.004) discard;
    gl_FragColor = vec4(mix(uColor, uColor2, vTint), min(1.0, a));
    #include <colorspace_fragment>
  }`;

/**
 * @param {THREE.Scene} scene
 * @param {import('../config/tuning.js').Tuning} tuning
 */
export function createFlakes(scene, tuning) {
  const F = tuning.lookFlakes;
  let s = 21;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const fill = () => new THREE.BufferAttribute(Float32Array.from({ length: MAX * 3 }, r), 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', fill());
  geo.setAttribute('aRand', fill());
  const mat = new THREE.ShaderMaterial({
    vertexShader, fragmentShader, transparent: true, depthWrite: false, depthTest: false,
    uniforms: {
      uCam: { value: new THREE.Vector3() }, uTime: { value: 0 }, uFall: { value: 1 }, uSmall: { value: 5 }, uBig: { value: 20 },
      uSharp: { value: 0 }, uOpacity: { value: 1 }, uColor: { value: new THREE.Color() }, uColor2: { value: new THREE.Color() },
    },
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 10;
  scene.add(points);
  let time = 0;
  return {
    /** @param {THREE.Camera} camera @param {number} frameTime seconds @param {number} pixelRatio */
    update(camera, frameTime, pixelRatio) {
      time = (time + Math.min(frameTime, 0.1)) % 10000;
      const u = mat.uniforms;
      u.uCam.value.copy(camera.position);
      u.uTime.value = time;
      u.uFall.value = F.fallSpeed;
      u.uSmall.value = F.smallest * pixelRatio;
      u.uBig.value = F.biggest * pixelRatio;
      u.uSharp.value = F.sharpShare;
      u.uOpacity.value = F.opacity;
      u.uColor.value.set(F.color);
      u.uColor2.value.set(F.color2);
      geo.setDrawRange(0, Math.min(MAX, Math.round(F.count)));
      points.visible = F.count > 0 && F.opacity > 0;
    },
  };
}

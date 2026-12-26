// Soft shafts of sunlight between the trees, for cameras that never see the
// sun itself (Mountain view looks down at the snow). Each is one long, soft
// strip lying along the real sunlight and turned to face the camera, all in
// one draw call. They fade near the camera, near the skier and end-on, and
// they only add light, so nothing behind them can disappear.
import * as THREE from 'three';

/** Most drawn at once, and how far the camera moves before the nearest are picked again (m). */
const MAX = 160, REFRESH = 8;
/** Strips along each shaft, so fading by distance stays smooth. */
const PARTS = 8;

const vertexShader = /* glsl */ `
  attribute vec4 aFoot; attribute float aSeed;
  uniform vec3 uSun; uniform float uLength, uNear, uFar;
  varying vec2 vAt; varying float vFade, vSeed; varying vec3 vFrom;
  void main() {
    vec3 c = aFoot.xyz + uSun * (uLength * position.y);
    vec3 eye = c - cameraPosition;
    vec3 side = cross(uSun, eye);
    float s = length(side), d = max(length(eye), 0.01);
    vec3 p = c + side * (position.x * aFoot.w / max(s, 0.01));
    vFrom = p - cameraPosition;
    vAt = vec2(position.x * 2.0, position.y);
    vSeed = aSeed;
    vFade = smoothstep(0.12, 0.45, s / d) * smoothstep(uNear, 2.0 * uNear, d) * (1.0 - smoothstep(0.6 * uFar, uFar, d));
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }`;

const fragmentShader = /* glsl */ `
  uniform vec3 uLight, uSkier; uniform float uClear;
  varying vec2 vAt; varying float vFade, vSeed; varying vec3 vFrom;
  void main() {
    float across = 1.0 - vAt.x * vAt.x;
    // A few finer rays inside each shaft.
    float rays = 0.6 + 0.25 * sin(vAt.x * (6.0 + 4.0 * vSeed) + vSeed * 40.0) + 0.15 * sin(vAt.x * 13.0 + vSeed * 17.0);
    float along = smoothstep(0.0, 0.2, vAt.y) * (1.0 - smoothstep(0.3, 1.0, vAt.y));
    // Clear round the skier, whether the shaft is in front or behind: measured from the line of sight.
    float skier = smoothstep(uClear, 3.0 * uClear + 0.01, length(cross(normalize(vFrom), uSkier)));
    float a = across * across * rays * along * vFade * skier;
    float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
    gl_FragColor = vec4(max(uLight * a + n * 0.002 * step(0.002, a), 0.0), 1.0);
    #include <colorspace_fragment>
  }`;

/** @param {THREE.Scene} scene */
export function createShafts(scene) {
  const geo = new THREE.InstancedBufferGeometry();
  /** @type {number[]} */ const pos = [], index = /** @type {number[]} */ ([]);
  for (let i = 0; i <= PARTS; i++) {
    pos.push(-0.5, i / PARTS, 0, 0.5, i / PARTS, 0);
    if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(index);
  const foot = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4), seed = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1);
  geo.setAttribute('aFoot', foot);
  geo.setAttribute('aSeed', seed);
  geo.instanceCount = 0;
  const mat = new THREE.ShaderMaterial({
    vertexShader, fragmentShader, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
    // Light added like a second exposure: it can't push anything past white. The picture's alpha (the sky's mark) stays as it was.
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor,
    blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    uniforms: {
      uSun: { value: new THREE.Vector3(0, 1, 0) }, uLength: { value: 20 }, uNear: { value: 8 }, uFar: { value: 100 },
      uLight: { value: new THREE.Color() }, uSkier: { value: new THREE.Vector3() }, uClear: { value: 1.5 },
    },
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = 5; // after the snow and spray, before the falling snow
  scene.add(mesh);
  /** @type {import('./spots.js').Shaft[]} */ let spots = [];
  let lastX = Infinity, lastZ = Infinity, warmed = false;

  /** Picks the shafts near the camera, nearest first if there are too many. @param {number} x @param {number} z @param {number} far */
  function pick(x, z, far) {
    const d2 = (/** @type {{ x: number, z: number }} */ s) => (s.x - x) ** 2 + (s.z - z) ** 2;
    let list = spots.filter((s) => d2(s) < far * far);
    if (list.length > MAX) list = list.sort((a, b) => d2(a) - d2(b)).slice(0, MAX);
    list.forEach((s, i) => { foot.setXYZW(i, s.x, s.y + 0.3, s.z, s.width); seed.setX(i, s.seed); });
    foot.needsUpdate = seed.needsUpdate = true;
    geo.instanceCount = list.length;
  }

  return {
    mesh,
    /** How many shafts there are on the whole mountain. */
    get total() { return spots.length; },
    /** @param {import('./spots.js').Shaft[]} list */
    use(list) { spots = list; lastX = Infinity; },
    /**
     * @param {THREE.Camera} camera @param {THREE.Vector3} focus the skier @param {{ x: number, y: number, z: number }} sun
     * @param {THREE.Color} light 0 = none @param {typeof import('../../config/tuning.js').tuning.rays} S
     */
    update(camera, focus, sun, light, S) {
      const { x, z } = camera.position;
      if (Math.hypot(x - lastX, z - lastZ) > REFRESH) { lastX = x; lastZ = z; pick(x, z, S.shaftFar + REFRESH); }
      const bright = Math.max(light.r, light.g, light.b);
      mesh.visible = bright > 0 && geo.instanceCount > 0;
      if (!warmed) {
        // Drawn once (with no light) as soon as it could ever be needed, so its shader is ready before the first shaft comes into view.
        warmed = mesh.visible = true;
        geo.instanceCount = Math.max(1, geo.instanceCount);
        lastX = Infinity;
      }
      const u = mat.uniforms;
      u.uSun.value.copy(sun);
      u.uLength.value = S.shaftLength;
      u.uNear.value = S.shaftNear;
      u.uFar.value = S.shaftFar;
      u.uLight.value.copy(light);
      u.uSkier.value.copy(focus).sub(camera.position);
      u.uSkier.value.y += 0.8;
      u.uClear.value = S.skierClear;
    },
    hide() { mesh.visible = false; },
  };
}

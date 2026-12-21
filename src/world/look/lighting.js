// Light, sky and haze: one low warm sun casting crisp shadows, lavender sky
// light that turns the shade cool blue, a soft sky dome, and haze that
// fades distant slopes into pale grey-green. The sun's shadow square follows
// the view, so shadows stay sharp wherever you ski.
import * as THREE from 'three';
import { palette } from './palette.js';

/** @typedef {typeof import('../../config/tuning.js').tuning} Tuning */

/**
 * @param {THREE.Scene} scene
 * @param {THREE.WebGLRenderer} renderer
 * @param {Tuning} tuning
 * @param {{ fogNear: number, fogFar: number, skyRadius: number }} o
 */
export function createLighting(scene, renderer, tuning, o) {
  const L = tuning.look;
  const haze = new THREE.Color(palette.haze);
  scene.background = haze;
  scene.fog = new THREE.Fog(haze, o.fogNear, o.fogFar);

  const hemi = new THREE.HemisphereLight(palette.skyLight, palette.groundLight, L.skyIntensity);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(palette.sun, L.sunIntensity);
  sun.castShadow = true;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const cam = /** @type {THREE.OrthographicCamera} */ (sun.shadow.camera);
  // Only things on layer 1 (marked by castsShadow) are drawn into the shadow.
  cam.layers.set(1);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target);
  let mapSize = 0;
  let range = 0;

  // Sky dome: haze at the horizon, a cooler grey-blue overhead.
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(o.skyRadius, 24, 12),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color(palette.skyTop) }, horizon: { value: haze } },
      vertexShader: `varying float vUp;
        void main() { vUp = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform vec3 top; uniform vec3 horizon; varying float vUp;
        void main() { gl_FragColor = vec4(mix(horizon, top, smoothstep(0.0, 0.45, vUp)), 1.0);
          #include <colorspace_fragment>
        }`,
    }),
  );
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  scene.add(sky);

  const dir = new THREE.Vector3();
  const ahead = new THREE.Vector3();

  return {
    sun,
    /**
     * Each frame: aims the sun and moves its shadow square to the view.
     * @param {THREE.Camera} camera
     * @param {THREE.Vector3} focus the skier
     */
    update(camera, focus) {
      hemi.intensity = L.skyIntensity;
      sun.intensity = L.sunIntensity;
      const az = THREE.MathUtils.degToRad(L.sunAzimuthDeg), el = THREE.MathUtils.degToRad(L.sunElevationDeg);
      // Azimuth: 0 = from the north (-z), 90 = from the east (+x).
      dir.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
      if (L.shadowMapSize !== mapSize) {
        mapSize = L.shadowMapSize;
        sun.shadow.mapSize.set(mapSize, mapSize);
        sun.shadow.map?.dispose();
        sun.shadow.map = null;
      }
      if (L.shadowRange !== range) {
        range = L.shadowRange;
        cam.left = -range; cam.right = range; cam.top = range; cam.bottom = -range;
        cam.near = 1; cam.far = range * 2 + 600;
        cam.updateProjectionMatrix();
      }
      camera.getWorldDirection(ahead);
      ahead.y = 0;
      if (ahead.lengthSq() > 1e-6) ahead.normalize();
      const cx = focus.x + ahead.x * L.shadowAhead, cz = focus.z + ahead.z * L.shadowAhead;
      // Snap to whole shadow pixels so shadow edges don't shimmer as you move.
      const texel = (range * 2) / mapSize;
      const sx = Math.round(cx / texel) * texel, sz = Math.round(cz / texel) * texel;
      sun.target.position.set(sx, focus.y, sz);
      sun.position.set(sx + dir.x * 300, focus.y + dir.y * 300, sz + dir.z * 300);
      sun.target.updateMatrixWorld();
      sky.position.copy(camera.position);
    },
    /** Where the view's shadow square is centred (for picking shadow-casting trees). */
    get centre() { return sun.target.position; },
  };
}

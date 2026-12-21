// The matched look's light: one low, warm sun that casts every shadow, and
// blue light from the sky that fills the shade. Today the sun's shadow
// square uses the old look's size and sharpness; the shadow layer gives it
// its own settings.
import * as THREE from 'three';

/** @typedef {typeof import('../config/tuning.js').tuning} Tuning */

/**
 * Unit vector pointing towards the sun. Azimuth: 0 = from downhill (-z, the
 * top of the screen in the lab), 90 = from the right (+x). Elevation: degrees
 * above the horizon.
 * @param {number} azimuthDeg @param {number} elevationDeg
 * @param {{ x: number, y: number, z: number }} out
 */
export function sunDirection(azimuthDeg, elevationDeg, out) {
  const az = (azimuthDeg * Math.PI) / 180, el = (elevationDeg * Math.PI) / 180;
  out.x = Math.sin(az) * Math.cos(el);
  out.y = Math.sin(el);
  out.z = -Math.cos(az) * Math.cos(el);
  return out;
}

/**
 * @param {THREE.Scene} scene
 * @param {THREE.WebGLRenderer} renderer
 * @param {Tuning} tuning read live each frame
 */
export function createLookLight(scene, renderer, tuning) {
  const T = tuning.lookLight;
  const old = tuning.look;
  const hemi = new THREE.HemisphereLight();
  const sun = new THREE.DirectionalLight();
  sun.castShadow = true;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const cam = /** @type {THREE.OrthographicCamera} */ (sun.shadow.camera);
  cam.layers.set(1); // only things marked by castsShadow
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  scene.add(hemi, sun, sun.target);
  let mapSize = 0, range = 0;
  const dir = new THREE.Vector3();
  const ahead = new THREE.Vector3();

  return {
    sun,
    /**
     * Each frame: colours and strengths from the sliders, then the sun's
     * shadow square moved to the view.
     * @param {THREE.Camera} camera @param {THREE.Vector3} focus the skier
     */
    update(camera, focus) {
      sun.color.setHex(T.sunColor);
      sun.intensity = T.sunIntensity;
      hemi.color.setHex(T.skyColor);
      hemi.groundColor.setHex(T.bounceColor);
      hemi.intensity = T.skyIntensity;
      sunDirection(T.sunAzimuthDeg, T.sunElevationDeg, dir);
      if (old.shadowMapSize !== mapSize) {
        mapSize = old.shadowMapSize;
        sun.shadow.mapSize.set(mapSize, mapSize);
        sun.shadow.map?.dispose();
        sun.shadow.map = null;
      }
      if (old.shadowRange !== range) {
        range = old.shadowRange;
        cam.left = -range; cam.right = range; cam.top = range; cam.bottom = -range;
        cam.near = 1; cam.far = range * 2 + 600;
        cam.updateProjectionMatrix();
      }
      camera.getWorldDirection(ahead);
      ahead.y = 0;
      if (ahead.lengthSq() > 1e-6) ahead.normalize();
      const texel = (range * 2) / mapSize;
      const sx = Math.round((focus.x + ahead.x * old.shadowAhead) / texel) * texel;
      const sz = Math.round((focus.z + ahead.z * old.shadowAhead) / texel) * texel;
      sun.target.position.set(sx, focus.y, sz);
      sun.position.set(sx + dir.x * 300, focus.y + dir.y * 300, sz + dir.z * 300);
      sun.target.updateMatrixWorld();
    },
  };
}

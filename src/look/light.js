// The matched look's light and air: one low, warm sun that casts every
// shadow, blue light from the sky that fills the shade, and distance haze. The sun's shadow box is
// fitted to the ground the camera sees (shadow-fit.js), so shadows stay
// sharp; softness, bias and darkness are sliders (Look › Shadows).
// With "Real sky and haze" on, the sun and sky come from atmosphere/ instead
// of the sliders, and with "Light from the sky" on, ibl/ takes the sky light's
// place. The look lab never passes either in, so it keeps its own light.
import * as THREE from 'three';
import { fitShadowBox, groundCorners } from './shadow-fit.js';

/** @typedef {typeof import('../config/tuning.js').tuning} Tuning */

/** How far the shadow camera sits back from the view along the sunlight, metres. */
const SUN_BACK = 150;
/** The same with the physical sky: its golden-hour sun is so low that what shades the view can stand further off. */
const SUN_BACK_SKY = 260;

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
 * The sun's shadow map. Three.js would make the same, but with a full-colour
 * picture that nothing reads; this one takes a quarter of that (the least a
 * picture can have), 12 MB less at 2048 × 2048.
 * @param {number} size
 */
function shadowMap(size) {
  const map = new THREE.WebGLRenderTarget(size, size, { format: THREE.RedFormat });
  const depth = new THREE.DepthTexture(size, size, THREE.UnsignedIntType);
  depth.compareFunction = THREE.LessEqualCompare;
  depth.minFilter = depth.magFilter = THREE.LinearFilter;
  map.depthTexture = depth;
  return map;
}

/**
 * @param {THREE.Scene} scene
 * @param {THREE.WebGLRenderer} renderer
 * @param {Tuning} tuning read live each frame
 * @param {(x: number, z: number) => number} heightAt the ground, for fitting the shadow box
 */
export function createLookLight(scene, renderer, tuning, heightAt) {
  const T = tuning.lookLight, S = tuning.lookShadow;
  const hemi = new THREE.HemisphereLight();
  const sun = new THREE.DirectionalLight();
  sun.castShadow = true;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const cam = /** @type {THREE.OrthographicCamera} */ (sun.shadow.camera);
  cam.layers.set(1); // only things marked by castsShadow
  scene.add(hemi, sun, sun.target);
  // Distance haze: the far snow and trees fade towards a pale, cool colour.
  const H = tuning.lookHaze;
  const fog = new THREE.Fog(H.color, H.near, H.far);
  scene.fog = fog;
  let mapSize = 0;
  const dir = new THREE.Vector3();
  const ground = Array.from({ length: 5 }, () => ({ x: 0, y: 0, z: 0 }));

  /** Sun, sky light and bounce as the physical sky has them. @param {import('./atmosphere/index.js').Atmosphere} air */
  function lightFromSky(air) {
    dir.copy(air.sunDir);
    sun.color.copy(air.sunColor);
    sun.intensity = air.sunIntensity;
    hemi.color.copy(air.skyColor);
    hemi.groundColor.copy(air.groundBounce).multiplyScalar(tuning.sky.bounce);
    hemi.intensity = 1;
    // Anything the haze isn't attached to still fades a little, into the horizon's colour.
    fog.color.copy(air.horizonColor);
    fog.near = 200;
    fog.far = 4000;
  }

  return {
    sun,
    /**
     * Each frame: colours and strengths from the sliders, then the shadow
     * box fitted to what the camera sees.
     * @param {THREE.Camera} camera @param {THREE.Vector3} focus the skier
     * @param {import('./atmosphere/index.js').Atmosphere | null} [air] the physical sky, when it sets the light
     * @param {import('./ibl/index.js').Ibl | null} [ibl] takes over the sky light while its switch is on
     * @param {number} [sharpness] the shadow map's size ×, from the quality level
     */
    update(camera, focus, air = null, ibl = null, sharpness = 1) {
      const back = air ? SUN_BACK_SKY : SUN_BACK;
      sun.color.setHex(T.sunColor);
      sun.intensity = T.sunIntensity;
      hemi.color.setHex(T.skyColor);
      hemi.groundColor.setHex(T.bounceColor);
      hemi.intensity = T.skyIntensity;
      fog.color.setHex(H.color);
      fog.near = H.near;
      fog.far = Math.max(H.near + 1, H.far);
      sunDirection(T.sunAzimuthDeg, Math.min(T.sunElevationDeg, 89), dir);
      if (air) lightFromSky(air);
      // The sky is brightest towards the sun: leaning the sky light that way
      // lets ripples and grooves show faintly in the shade too.
      const tilt = (T.skyTiltDeg * Math.PI) / 180, flat = Math.hypot(dir.x, dir.z) || 1;
      hemi.position.set((Math.sin(tilt) * dir.x) / flat, Math.cos(tilt), (Math.sin(tilt) * dir.z) / flat);

      ibl?.update(sun, hemi, dir, air);

      const size = Math.round(S.mapSize * sharpness);
      if (size !== mapSize) {
        mapSize = size;
        sun.shadow.mapSize.set(size, size);
        sun.shadow.map?.dispose();
        sun.shadow.map = shadowMap(size);
      }
      sun.shadow.radius = S.softness;
      sun.shadow.bias = (S.bias * SUN_BACK) / back; // the bias counts in shares of the shadow's depth
      sun.shadow.normalBias = S.normalBias;
      sun.shadow.intensity = S.darkness;

      groundCorners(camera, heightAt, S.maxDistance, ground);
      ground.push({ x: focus.x, y: focus.y, z: focus.z });
      const box = fitShadowBox(ground, dir, { margin: S.margin, step: 2, mapSize });
      ground.pop();
      const { r, u, f } = box.basis;
      const cz = f.x * focus.x + f.y * focus.y + f.z * focus.z;
      sun.target.position.set(
        r.x * box.cx + u.x * box.cy + f.x * cz,
        r.y * box.cx + u.y * box.cy + f.y * cz,
        r.z * box.cx + u.z * box.cy + f.z * cz);
      sun.position.copy(sun.target.position).addScaledVector(dir, back);
      sun.target.updateMatrixWorld();
      if (cam.right !== box.hw || cam.top !== box.hh || cam.far !== back * 2) {
        cam.left = -box.hw; cam.right = box.hw; cam.top = box.hh; cam.bottom = -box.hh;
        cam.near = 1; cam.far = back * 2;
        cam.updateProjectionMatrix();
      }
    },
  };
}

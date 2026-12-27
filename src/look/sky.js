// The matched look's sky and far haze, for cameras that see the horizon
// (Chase view and the gondola ride): a soft grey-green dome, and haze in the
// same colour that far slopes fade into. The lab's own haze (light.js) suits
// a camera looking down at the snow, so the two blend by how steeply the
// camera looks.
// With "Real sky and haze" on, the dome shows the physical sky instead
// (atmosphere/): its colours, a soft sun, and no haze of its own.
import * as THREE from 'three';

/**
 * 0 when the camera looks down at the snow, 1 when it looks out across the mountain.
 * @param {number} downward the view direction's downward part (1 = straight down, 0 = level)
 * @param {{ downDeg: number, outDeg: number }} S
 */
export function lookingOut(downward, S) {
  const deg = (Math.asin(Math.min(1, Math.max(-1, downward))) * 180) / Math.PI;
  const t = Math.min(1, Math.max(0, (S.downDeg - deg) / Math.max(1, S.downDeg - S.outDeg)));
  return t * t * (3 - 2 * t);
}

/**
 * The physical sky's dome: the sky's colour for each pixel's direction, and the sun's disc.
 * @param {import('./atmosphere/index.js').Atmosphere} air
 */
function airMaterial(air) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { ...air.uniforms, uSunLight: { value: new THREE.Color() }, uSunEdge: { value: 1 }, uHalo: { value: 0 } },
    // Drawn as far away as it goes, after everything solid, so only the sky you can see costs anything.
    vertexShader: `varying vec3 vDir;
      void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position.z = gl_Position.w * 0.999999; }`,
    fragmentShader: `varying vec3 vDir; uniform vec3 uSunLight; uniform float uSunEdge, uHalo;
      ${air.glsl}
      void main() {
        vec3 d = normalize(vDir);
        // 1 at the sun's middle, 0 at its edge; a soft rim, so it doesn't look cut out.
        float near = 1.0 - (1.0 - dot(d, uAirSun)) / uSunEdge;
        float toSun = max(dot(d, uAirSun), 0.0);
        float halo = uHalo * (0.6 * pow(toSun, 900.0) + 0.12 * pow(toSun, 90.0));
        vec3 c = airTone(airSkyLight(d)) + uSunLight * (smoothstep(0.0, 0.35, near) + halo);
        gl_FragColor = vec4(airDither(airSoft(c)), 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/**
 * @param {THREE.Scene} scene
 * @param {typeof import('../config/tuning.js').tuning} tuning read live each frame
 * @param {number} radius of the dome, inside the camera's far distance
 * @param {import('./atmosphere/index.js').Atmosphere} air the physical sky
 */
export function createSky(scene, tuning, radius, air) {
  const S = tuning.lookSky;
  const horizon = new THREE.Color(), top = new THREE.Color();
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 24, 12),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { uTop: { value: top }, uHorizon: { value: horizon } },
      vertexShader: `varying float vUp;
        void main() { vUp = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform vec3 uTop; uniform vec3 uHorizon; varying float vUp;
        void main() { gl_FragColor = vec4(mix(uHorizon, uTop, smoothstep(0.0, 0.45, vUp)), 1.0);
          #include <colorspace_fragment>
        }`,
    }),
  );
  dome.renderOrder = -10;
  dome.frustumCulled = false;
  scene.add(dome);
  const dir = new THREE.Vector3();
  const plain = dome.material, physical = airMaterial(air);
  return {
    /** The physical sky, in place of `update`. @param {THREE.Camera} camera */
    updateAir(camera) {
      dome.material = physical;
      dome.renderOrder = 1; // after the solid things, before the see-through ones
      dome.visible = true;
      dome.position.copy(camera.position);
      const u = physical.uniforms;
      u.uSunLight.value.copy(air.sunColor).multiplyScalar(air.sunIntensity * 2);
      u.uHalo.value = tuning.sky.halo;
      u.uSunEdge.value = Math.max(1e-6, 1 - Math.cos((tuning.sky.sunSize * Math.PI) / 360));
    },
    /**
     * Call after the light has set the lab's haze for this frame.
     * @param {THREE.Camera} camera @param {THREE.Fog} fog
     */
    update(camera, fog) {
      horizon.setHex(S.horizon);
      top.setHex(S.top);
      dome.material = plain;
      dome.renderOrder = -10;
      dome.position.copy(camera.position);
      const out = lookingOut(-camera.getWorldDirection(dir).y, S);
      dome.visible = out > 0;
      fog.color.lerp(horizon, out);
      fog.near += (S.near - fog.near) * out;
      fog.far += (Math.max(S.near + 1, S.far) - fog.far) * out;
    },
  };
}

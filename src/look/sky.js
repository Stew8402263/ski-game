// The matched look's sky and far haze, for cameras that see the horizon
// (Chase view and the gondola ride): a soft grey-green dome, and haze in the
// same colour that far slopes fade into. The lab's own haze (light.js) suits
// a camera looking down at the snow, so the two blend by how steeply the
// camera looks.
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
 * @param {THREE.Scene} scene
 * @param {typeof import('../config/tuning.js').tuning} tuning read live each frame
 * @param {number} radius of the dome, inside the camera's far distance
 */
export function createSky(scene, tuning, radius) {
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
  return {
    /**
     * Call after the light has set the lab's haze for this frame.
     * @param {THREE.Camera} camera @param {THREE.Fog} fog
     */
    update(camera, fog) {
      horizon.setHex(S.horizon);
      top.setHex(S.top);
      dome.position.copy(camera.position);
      const out = lookingOut(-camera.getWorldDirection(dir).y, S);
      dome.visible = out > 0;
      fog.color.lerp(horizon, out);
      fog.near += (S.near - fog.near) * out;
      fog.far += (Math.max(S.near + 1, S.far) - fog.far) * out;
    },
  };
}

// Snow spray: puffy clumps thrown out when skidding, braking or catching an edge.
// A fixed pool of points drawn in one draw call. Purely visual, so it runs
// on drawn frames rather than physics steps.
import * as THREE from 'three';

const POOL = 400;

// Puffy clumps: each puff is a lumpy disc, lit white on top and lavender-
// blue underneath, growing and fading as it flies.
const vertexShader = `
  attribute float aLife; attribute float aSeed;
  uniform float uSize; uniform float uHalfHeight;
  varying float vLife; varying float vSeed;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    vLife = aLife; vSeed = aSeed;
    float grow = 0.55 + 0.75 * (1.0 - aLife);
    gl_PointSize = aLife > 0.0 ? uSize * (0.6 + 0.8 * aSeed) * grow * projectionMatrix[1][1] * uHalfHeight / max(0.5, -mv.z) : 0.0;
  }`;
const fragmentShader = `
  varying float vLife; varying float vSeed;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c) * 2.0;
    float lump = 1.0 - 0.13 * (0.5 + 0.5 * sin(atan(c.y, c.x) * 5.0 + vSeed * 40.0));
    float a = 1.0 - smoothstep(lump - 0.22, lump, d);
    vec3 lit = vec3(1.0, 0.98, 1.0), shade = vec3(0.70, 0.76, 0.95);
    vec3 col = mix(shade, lit, smoothstep(0.75, 0.05, gl_PointCoord.y + 0.25 * d));
    gl_FragColor = vec4(col, a * min(1.0, vLife * 2.5) * 0.95);
    if (gl_FragColor.a < 0.01) discard;
    #include <colorspace_fragment>
  }`;

/**
 * @param {THREE.Scene} scene
 * @param {typeof import('../config/tuning.js').tuning} tuning
 */
export function createSpray(scene, tuning) {
  const pos = new Float32Array(POOL * 3);
  const vel = new Float32Array(POOL * 3);
  const life = new Float32Array(POOL); // seconds left; 0 = unused
  const lifeFrac = new Float32Array(POOL);
  const seeds = new Float32Array(POOL);
  const geo = new THREE.BufferGeometry();
  const attr = new THREE.BufferAttribute(pos, 3);
  attr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', attr);
  const lifeAttr = new THREE.BufferAttribute(lifeFrac, 1);
  lifeAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aLife', lifeAttr);
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  const mat = new THREE.ShaderMaterial({
    vertexShader, fragmentShader, transparent: true, depthWrite: false,
    uniforms: { uSize: { value: tuning.spray.size }, uHalfHeight: { value: 400 } },
  });
  const maxLife = new Float32Array(POOL);
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  scene.add(points);
  let next = 0;
  let owed = 0;
  let seed = 1;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  for (let i = 0; i < POOL; i++) seeds[i] = rand();

  /**
   * @param {THREE.Vector3} at skier position
   * @param {import('./physics.js').SkierState} s
   * @param {number} frameTime seconds
   * @param {number} [heightPx] drawing height in device pixels
   */
  function update(at, s, frameTime, heightPx = 800) {
    const sp = tuning.spray;
    mat.uniforms.uSize.value = sp.size;
    mat.uniforms.uHalfHeight.value = heightPx / 2;
    const dt = Math.min(frameTime, 0.1);
    // How hard we're spraying: skids, braking, and a burst on an edge catch.
    const amount = Math.min(1.5, s.skid * Math.min(1, s.sideSpeed / 6) +
      s.brake * Math.min(1, s.speed / 6) + (s.fallTimer > 0 ? Math.min(1, s.speed / 8) : 0));
    owed += amount * sp.rate * dt;
    const speed = Math.hypot(s.vx, s.vz) || 1;
    const dirX = s.vx / speed, dirZ = s.vz / speed;
    while (owed >= 1) {
      owed -= 1;
      const i = next;
      next = (next + 1) % POOL;
      life[i] = maxLife[i] = sp.lifetime * (0.6 + 0.4 * rand());
      pos[i * 3] = at.x + (rand() - 0.5) * 0.6;
      pos[i * 3 + 1] = at.y + 0.1;
      pos[i * 3 + 2] = at.z + (rand() - 0.5) * 0.6;
      const out = sp.speed * (0.5 + rand());
      const sideSign = rand() < 0.5 ? -1 : 1;
      vel[i * 3] = dirX * s.speed * 0.5 + -dirZ * out * sideSign * 0.6;
      vel[i * 3 + 1] = out * 0.8;
      vel[i * 3 + 2] = dirZ * s.speed * 0.5 + dirX * out * sideSign * 0.6;
    }
    for (let i = 0; i < POOL; i++) {
      if (life[i] <= 0) {
        pos[i * 3 + 1] = -1e5; // park unused puffs far out of sight
        lifeFrac[i] = 0;
        continue;
      }
      life[i] -= dt;
      lifeFrac[i] = Math.max(0, life[i] / maxLife[i]);
      vel[i * 3 + 1] -= tuning.physics.gravity * dt;
      const drag = Math.exp(-2.5 * dt);
      vel[i * 3] *= drag; vel[i * 3 + 2] *= drag;
      pos[i * 3] += vel[i * 3] * dt;
      pos[i * 3 + 1] += vel[i * 3 + 1] * dt;
      pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
    }
    attr.needsUpdate = true;
    lifeAttr.needsUpdate = true;
  }

  return { update };
}

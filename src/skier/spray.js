// Snow spray: puffy clumps thrown out when carving hard, skidding, braking or
// catching an edge, plus bursts for landing puffs (see fx/feel.js).
// A fixed pool of points drawn in one draw call. Purely visual, so it runs
// on drawn frames rather than physics steps.
import * as THREE from 'three';

const POOL = 400;

// Puffy clumps: each puff is a lumpy disc, lit white on top and lavender-
// blue underneath, growing and fading as it flies.
const vertexShader = `
  attribute float aLife; attribute float aSeed; attribute float aScale;
  uniform float uSize; uniform float uHalfHeight;
  varying float vLife; varying float vSeed;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    vLife = aLife; vSeed = aSeed;
    float grow = 0.55 + 0.75 * (1.0 - aLife);
    gl_PointSize = aLife > 0.0 ? uSize * aScale * (0.6 + 0.8 * aSeed) * grow * projectionMatrix[1][1] * uHalfHeight / max(0.5, -mv.z) : 0.0;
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
  const scales = new Float32Array(POOL).fill(1);
  const scaleAttr = new THREE.BufferAttribute(scales, 1);
  scaleAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aScale', scaleAttr);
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
   * One puff, flying from (x, y, z) at velocity (vx, vy, vz).
   * @param {number} x @param {number} y @param {number} z
   * @param {number} vx @param {number} vy @param {number} vz
   * @param {number} lifetime seconds @param {number} scale size compared to spray
   */
  function emit(x, y, z, vx, vy, vz, lifetime, scale) {
    const i = next;
    next = (next + 1) % POOL;
    life[i] = maxLife[i] = lifetime * (0.6 + 0.4 * rand());
    pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    vel[i * 3] = vx; vel[i * 3 + 1] = vy; vel[i * 3 + 2] = vz;
    scales[i] = scale;
    scaleDirty = true;
  }
  let scaleDirty = false;

  /**
   * A ring of puffs bursting out low across the snow (landings and crashes).
   * @param {number} x @param {number} y @param {number} z where
   * @param {number} count @param {number} speed spread speed, m/s
   * @param {number} scale puff size compared to spray
   * @param {number} vx @param {number} vz the skier's velocity, carried a little
   */
  function burst(x, y, z, count, speed, scale, vx = 0, vz = 0) {
    for (let k = 0; k < count; k++) {
      const a = rand() * Math.PI * 2;
      const out = speed * (0.4 + 0.8 * rand());
      const r = 0.15 + 0.35 * rand();
      emit(x + Math.cos(a) * r, y + 0.25 + 0.2 * rand(), z + Math.sin(a) * r,
        Math.cos(a) * out + vx * 0.35, speed * (0.6 + 0.6 * rand()), Math.sin(a) * out + vz * 0.35,
        tuning.spray.lifetime * 1.2, scale * (0.7 + 0.6 * rand()));
    }
  }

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
    // How hard we're spraying: skids, braking, hard carves, and a burst on an edge catch.
    const onSnow = !s.airborne && s.rail < 0;
    const carve = (1 - s.skid) * Math.min(1, Math.abs(s.turnRate) / sp.carveTurnFull) *
      Math.min(1, s.speed / sp.carveSpeedFull) * sp.carve;
    const amount = sp.enabled < 0.5 ? 0 : Math.min(1.5, (onSnow ? s.skid * Math.min(1, s.sideSpeed / 6) +
      s.brake * Math.min(1, s.speed / 6) + carve : 0) + (s.fallTimer > 0 ? Math.min(1, s.speed / 8) : 0));
    owed += amount * sp.rate * dt;
    const speed = Math.hypot(s.vx, s.vz) || 1;
    const dirX = s.vx / speed, dirZ = s.vz / speed;
    // Spray flies out to the outside of the turn (the way the skis slide).
    const outside = s.turnRate > 0 ? -1 : 1;
    while (owed >= 1) {
      owed -= 1;
      const out = sp.speed * (0.5 + rand());
      const side = rand() < 0.8 ? outside : -outside;
      emit(at.x + (rand() - 0.5) * 0.6, at.y + 0.1, at.z + (rand() - 0.5) * 0.6,
        dirX * s.speed * 0.5 + -dirZ * out * side * 0.6, out * 0.8, dirZ * s.speed * 0.5 + dirX * out * side * 0.6,
        sp.lifetime, 1);
    }
    if (scaleDirty) {
      scaleAttr.needsUpdate = true;
      scaleDirty = false;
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

  return { update, burst };
}

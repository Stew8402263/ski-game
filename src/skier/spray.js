// Snow spray: puffs thrown out when skidding, braking or catching an edge.
// A fixed pool of points drawn in one draw call. Purely visual, so it runs
// on drawn frames rather than physics steps.
import * as THREE from 'three';

const POOL = 400;

/**
 * Makes a soft round puff texture on a small canvas (no image files needed).
 * @returns {THREE.Texture}
 */
function puffTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'));
  const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.6, 'rgba(255,255,255,0.7)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}

/**
 * @param {THREE.Scene} scene
 * @param {typeof import('../config/tuning.js').tuning} tuning
 */
export function createSpray(scene, tuning) {
  const pos = new Float32Array(POOL * 3);
  const vel = new Float32Array(POOL * 3);
  const life = new Float32Array(POOL); // seconds left; 0 = unused
  const geo = new THREE.BufferGeometry();
  const attr = new THREE.BufferAttribute(pos, 3);
  attr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', attr);
  const mat = new THREE.PointsMaterial({
    size: tuning.spray.size, map: puffTexture(), transparent: true, depthWrite: false,
    color: 0xffffff, sizeAttenuation: true,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  scene.add(points);
  let next = 0;
  let owed = 0;
  let seed = 1;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  /**
   * @param {THREE.Vector3} at skier position
   * @param {import('./physics.js').SkierState} s
   * @param {number} frameTime seconds
   */
  function update(at, s, frameTime) {
    const sp = tuning.spray;
    mat.size = sp.size;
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
      life[i] = sp.lifetime * (0.6 + 0.4 * rand());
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
        continue;
      }
      life[i] -= dt;
      vel[i * 3 + 1] -= tuning.physics.gravity * dt;
      const drag = Math.exp(-2.5 * dt);
      vel[i * 3] *= drag; vel[i * 3 + 2] *= drag;
      pos[i * 3] += vel[i * 3] * dt;
      pos[i * 3 + 1] += vel[i * 3 + 1] * dt;
      pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
    }
    attr.needsUpdate = true;
  }

  return { update };
}

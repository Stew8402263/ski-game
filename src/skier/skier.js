// The test skier: a capsule that slides straight down the slope.
import * as THREE from 'three';

/**
 * One physics step of sliding straight down a slope. Pure, for tests.
 * @param {number} speed metres per second along the slope
 * @param {number} dt seconds
 * @param {{ gravity: number, angleRad: number, friction: number, drag: number }} p
 * @returns {number} new speed (never negative)
 */
export function stepSlide(speed, dt, p) {
  const along = p.gravity * Math.sin(p.angleRad);
  const fric = p.friction * p.gravity * Math.cos(p.angleRad);
  const accel = along - fric - p.drag * speed * speed;
  return Math.max(0, speed + accel * dt);
}

/**
 * Top speed where slope pull, friction and drag balance.
 * @param {{ gravity: number, angleRad: number, friction: number, drag: number }} p
 */
export function topSpeed(p) {
  const net = p.gravity * (Math.sin(p.angleRad) - p.friction * Math.cos(p.angleRad));
  return net > 0 && p.drag > 0 ? Math.sqrt(net / p.drag) : 0;
}

/**
 * @param {THREE.Scene} scene
 * @param {import('../world/slope.js').Slope} slope
 * @param {typeof import('../config/tuning.js').tuning} tuning
 */
export function createSkier(scene, slope, tuning) {
  const t = tuning.skier;
  const geo = new THREE.CapsuleGeometry(t.radius, t.bodyLength, 4, 12);
  const mat = new THREE.MeshLambertMaterial({ color: 0xe53935 });
  const mesh = new THREE.Mesh(geo, mat);
  scene.add(mesh);

  const state = {
    /** distance travelled down the slope, metres */
    distance: 5,
    prevDistance: 5,
    speed: t.restartSpeed,
  };

  const height = t.bodyLength / 2 + t.radius;
  const pos = new THREE.Vector3();

  /** @param {number} dt */
  function step(dt) {
    state.prevDistance = state.distance;
    state.speed = stepSlide(state.speed, dt, {
      gravity: tuning.physics.gravity,
      angleRad: slope.angleRad,
      friction: t.friction,
      drag: t.drag,
    });
    state.distance += state.speed * dt;
    if (state.distance > slope.length - 10) {
      state.distance = 5;
      state.prevDistance = 5;
      state.speed = t.restartSpeed;
    }
  }

  /**
   * Places the mesh between the last two physics states.
   * @param {number} alpha 0..1
   */
  function render(alpha) {
    const d = state.prevDistance + (state.distance - state.prevDistance) * alpha;
    slope.pointAt(d, 0, pos);
    pos.addScaledVector(slope.normal, height);
    mesh.position.copy(pos);
    mesh.quaternion.copy(slope.tilt);
  }

  return { state, mesh, step, render };
}

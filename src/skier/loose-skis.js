// Skis that come off in a crash: each flies on by itself, slides to a stop
// and lies in the snow, then slips back under the boots as the skier gets
// up. Only for looks; both are one draw call.
import * as THREE from 'three';

/** Seconds before standing up when the skis start coming back. */
const BACK = 0.6;

/** @typedef {{ p: THREE.Vector3, v: THREE.Vector3, q: THREE.Quaternion, yaw: number, turn: number, flip: number, roll: number }} Ski */

/**
 * @param {THREE.Scene} scene @param {THREE.InstancedMesh} mesh two skis
 * @param {{ shape: import('../world/slope.js').WorldShape }} slope @param {typeof import('../config/tuning.js').tuning} tuning
 */
export function createLooseSkis(scene, mesh, slope, tuning) {
  scene.add(mesh);
  /** @type {Ski[]} */
  const both = [0, 1].map(() => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), yaw: 0, turn: 0, flip: 0, roll: 0 }));
  const up = new THREE.Vector3(0, 1, 0), normal = new THREE.Vector3(), n = { x: 0, y: 1, z: 0 };
  const q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), m = new THREE.Matrix4();
  const at = new THREE.Vector3(), home = new THREE.Vector3(), homeQ = new THREE.Quaternion(), size = new THREE.Vector3();
  let flying = false;

  return {
    /** True while they're shown (the skis on the feet are hidden). */
    get off() { return flying; },
    /** Knocks them off. @param {import('../motion/state.js').SkierState} s */
    launch(s) {
      flying = true;
      both.forEach((ski, i) => {
        const side = i ? 1 : -1, sin = Math.sin(s.heading), cos = Math.cos(s.heading);
        ski.p.set(s.x + cos * side * 0.2, s.y + 0.15, s.z + sin * side * 0.2);
        // On ahead at different speeds, popping up and out to their own side.
        const out = side * (1.6 + i * 0.9), keep = 0.75 - i * 0.2;
        ski.v.set(s.vx * keep + cos * out, Math.max(0, s.vy * 0.3) + 2.6 + i, s.vz * keep + sin * out);
        ski.yaw = -s.heading; ski.turn = side * (5 + i * 3); ski.flip = 0; ski.roll = side * 0.2;
      });
    },
    hide() { flying = false; mesh.visible = false; },
    /**
     * @param {import('../motion/state.js').SkierState} s @param {THREE.Object3D} feet where the skis belong
     * @param {number} dt seconds
     */
    update(s, feet, dt) {
      if (flying && !s.skisOff) flying = false; // back on their skis
      mesh.visible = flying;
      if (!flying) return;
      feet.updateWorldMatrix(true, false);
      const back = Math.min(1, Math.max(0, 1 - s.fallTimer / BACK)), k = back * back * (3 - 2 * back);
      both.forEach((ski, i) => {
        ski.v.y -= tuning.sim.gravity * dt;
        ski.p.addScaledVector(ski.v, dt);
        const ground = slope.shape.heightAt(ski.p.x, ski.p.z);
        const down = ski.p.y <= ground + 0.02;
        if (down) {
          ski.p.y = ground;
          ski.v.y = Math.abs(ski.v.y) > 2.5 ? Math.abs(ski.v.y) * 0.3 : 0;
          const slow = Math.exp(-2.2 * dt);
          ski.v.x *= slow; ski.v.z *= slow; ski.turn *= slow; ski.flip *= slow; ski.roll *= slow;
        } else ski.flip += (i ? 7 : -9) * dt;
        ski.yaw += ski.turn * dt * (down ? Math.min(1, Math.hypot(ski.v.x, ski.v.z)) : 1);
        slope.shape.normalAt(ski.p.x, ski.p.z, n);
        ski.q.setFromUnitVectors(up, normal.set(n.x, n.y, n.z)).multiply(q.setFromEuler(e.set(ski.flip, ski.yaw, ski.roll)));
        // On the way back to the boots.
        home.set(i ? 0.15 : -0.15, 0, 0).applyMatrix4(feet.matrixWorld);
        feet.getWorldQuaternion(homeQ);
        at.lerpVectors(ski.p, home, k);
        at.y += Math.sin(k * Math.PI) * 0.3 + 0.03;
        homeQ.slerpQuaternions(ski.q, homeQ, k);
        mesh.setMatrixAt(i, m.compose(at, homeQ, feet.getWorldScale(size)));
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

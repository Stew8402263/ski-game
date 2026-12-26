// Stops drawing a boulder or crag while it's right in front of the camera and
// hides the skier. It only happens to rocks the skier has already passed, and
// it changes nothing but the picture: the rock is still there to crash into.
import * as THREE from 'three';

/**
 * How near a rock's middle comes to the line from the camera to the skier, as
 * a share of its reach: under 1, it's in the way. Rocks beside or in front of
 * the skier never are.
 * @param {{ x: number, y: number, z: number }} eye @param {{ x: number, y: number, z: number }} skier
 * @param {number} x @param {number} y @param {number} z the rock's middle @param {number} reach metres
 * @param {number} keep metres round the skier where rocks always show
 * @returns {number}
 */
export function inTheWay(eye, skier, x, y, z, reach, keep) {
  const dx = skier.x - eye.x, dy = skier.y - eye.y, dz = skier.z - eye.z, len = Math.hypot(dx, dy, dz) || 1;
  const along = ((x - eye.x) * dx + (y - eye.y) * dy + (z - eye.z) * dz) / len;
  if (along > len - keep - reach) return Infinity;
  const at = Math.max(0, along) / len;
  return Math.hypot(eye.x + dx * at - x, eye.y + dy * at - y, eye.z + dz * at - z) / reach;
}

/**
 * @param {typeof import('../../../config/tuning.js').tuning['mountain']} T
 */
export function createClearView(T) {
  const none = new THREE.Matrix4(), was = new THREE.Matrix4();
  /** @type {{ mesh: THREE.InstancedMesh, n: number, matrix: THREE.Matrix4 }[]} the rocks not drawn now */
  let hidden = [];
  return {
    /** The copies have been laid out anew: none is hidden any more. */
    forget() { hidden = []; },
    /**
     * @param {{ mesh: THREE.InstancedMesh, wide: number }[]} kinds
     * @param {THREE.Vector3} eye @param {THREE.Vector3} skier
     */
    update(kinds, eye, skier) {
      for (const h of hidden) if (h.n < h.mesh.count) h.mesh.setMatrixAt(h.n, h.matrix);
      const before = hidden;
      hidden = [];
      const far = eye.distanceTo(skier);
      for (const { mesh, wide } of kinds) {
        const a = mesh.instanceMatrix.array;
        for (let n = 0; n < mesh.count; n++) {
          const x = a[n * 16 + 12], y = a[n * 16 + 13], z = a[n * 16 + 14];
          if (Math.abs(x - eye.x) > far + 8 || Math.abs(z - eye.z) > far + 8) continue;
          const reach = Math.hypot(a[n * 16], a[n * 16 + 1], a[n * 16 + 2]) * wide + T.rockViewRoom;
          // A hidden one comes back a little later than it went, so it can't flicker.
          const most = before.some((h) => h.mesh === mesh && h.n === n) ? 1.2 : 1;
          if (inTheWay(eye, skier, x, y, z, reach, T.rockViewKeep) >= most) continue;
          mesh.getMatrixAt(n, was);
          hidden.push({ mesh, n, matrix: was.clone() });
        }
      }
      for (const h of hidden) h.mesh.setMatrixAt(h.n, none.makeScale(0, 0, 0).copyPosition(h.matrix)); // shrunk to nothing where it stands
      for (const mesh of new Set([...before, ...hidden].map((h) => h.mesh))) {
        const same = before.length === hidden.length && hidden.every((h, i) => h.mesh === before[i].mesh && h.n === before[i].n);
        if (!same) mesh.instanceMatrix.needsUpdate = true;
      }
    },
  };
}

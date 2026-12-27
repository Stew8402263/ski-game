// The round shadow on the snow straight below a flying skier. The higher you
// are the bigger and paler it is; it shrinks and darkens as the snow comes
// up, so you can judge the landing.
import * as THREE from 'three';

/** A soft-edged disc, as see-through-ness. */
function disc() {
  const n = 64, data = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    const r = Math.hypot((i % n) + 0.5 - n / 2, Math.floor(i / n) + 0.5 - n / 2) / (n / 2);
    const f = Math.min(1, Math.max(0, (1 - r) / 0.35)), a = f * f * (3 - 2 * f);
    data.fill(255, i * 4, i * 4 + 3);
    data[i * 4 + 3] = Math.round(a * 255);
  }
  const tex = new THREE.DataTexture(data, n, n);
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/** How dark and how big it is at a height above the snow. @param {number} height metres @param {typeof import('../config/tuning.js').tuning['body']} t */
export function shadowAt(height, t) {
  const far = 1 / (1 + height * t.shadowFade);
  return { opacity: t.shadowOpacity * Math.min(1, height / 0.6) * (0.45 + 0.55 * far), size: t.shadowSize * (1.7 - 0.7 * far) };
}

/** @param {THREE.Scene} scene @param {{ shape: import('../world/slope.js').WorldShape }} slope @param {typeof import('../config/tuning.js').tuning['body']} t */
export function createGroundShadow(scene, slope, t) {
  const mat = new THREE.MeshBasicMaterial({
    color: 0x1f2f58, map: disc(), transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), mat);
  scene.add(mesh);
  const up = new THREE.Vector3(0, 1, 0), normal = new THREE.Vector3(), n = { x: 0, y: 1, z: 0 };
  return {
    /** @param {number} x @param {number} z @param {number} ground @param {number} height metres above it */
    update(x, z, ground, height) {
      // Only while flying: on the snow the sun's shadow is enough.
      mesh.visible = height > 0.05;
      if (!mesh.visible) return;
      const { opacity, size } = shadowAt(height, t);
      slope.shape.normalAt(x, z, n);
      normal.set(n.x, n.y, n.z);
      mesh.position.set(x, ground, z).addScaledVector(normal, 0.05);
      mesh.quaternion.setFromUnitVectors(up, normal);
      mesh.scale.setScalar(size);
      mat.opacity = opacity;
    },
  };
}

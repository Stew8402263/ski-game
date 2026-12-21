// The look lab's snow: one grid mesh following the lab slope, big enough
// that the camera never sees past it during a loop. Carries a colour and a
// `groom` value per corner (0 = off-piste powder) for today's snow material.
import * as THREE from 'three';
import { groundHeight, groundNormal } from './lab-world.js';

/** The ground's extent and grid spacing, metres. */
export const AREA = { xMin: -90, xMax: 90, zMin: -220, zMax: 120, step: 2.5 };

/**
 * @param {number | THREE.Color} color snow colour at every corner
 * @returns {THREE.BufferGeometry}
 */
export function groundGeometry(color) {
  const cols = Math.round((AREA.xMax - AREA.xMin) / AREA.step) + 1;
  const rows = Math.round((AREA.zMax - AREA.zMin) / AREA.step) + 1;
  const pos = new Float32Array(cols * rows * 3);
  const nor = new Float32Array(cols * rows * 3);
  const col = new Float32Array(cols * rows * 3);
  const groom = new Float32Array(cols * rows);
  const c = new THREE.Color(color);
  const n = { x: 0, y: 1, z: 0 };
  for (let r = 0; r < rows; r++) {
    for (let k = 0; k < cols; k++) {
      const i = r * cols + k;
      const x = AREA.xMin + k * AREA.step, z = AREA.zMin + r * AREA.step;
      pos.set([x, groundHeight(x, z), z], i * 3);
      groundNormal(x, z, n);
      nor.set([n.x, n.y, n.z], i * 3);
      col.set([c.r, c.g, c.b], i * 3);
    }
  }
  const index = [];
  for (let r = 0; r < rows - 1; r++) {
    for (let k = 0; k < cols - 1; k++) {
      const a = r * cols + k, b = a + 1, d = a + cols, e = d + 1;
      index.push(a, d, b, b, d, e);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('groom', new THREE.BufferAttribute(groom, 1));
  geo.setIndex(index);
  geo.computeBoundingSphere();
  return geo;
}

/** The lab slope in the shape the skier and tracks expect. */
export const labShape = {
  heightAt: groundHeight,
  /** @param {number} x @param {number} z @param {{ x: number, y: number, z: number }} out */
  normalAt: (x, z, out) => groundNormal(x, z, out),
};

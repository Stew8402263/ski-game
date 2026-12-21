// The skier's look: a small, chunky low-poly figure in a teal jacket, navy
// trousers and an orange bobble hat, crouched over orange skis with poles in
// hand. Built from coloured boxes merged into three meshes (body, head,
// skis), so it costs three draw calls. Feet are at y = 0, facing -z.
import * as THREE from 'three';
import { palette } from '../world/look/palette.js';
import { box, ball, cyl, mergeParts, partsMaterial } from '../world/look/parts.js';

/** Height of the head's centre above the feet, metres. */
export const HEAD_HEIGHT = 1.58;

/** @returns {{ body: THREE.Mesh, head: THREE.Mesh, skis: THREE.Mesh }} */
export function buildSkierModel() {
  const mat = partsMaterial();
  /** @type {import('../world/look/parts.js').Part[]} */
  const parts = [
    { geo: box(0.4, 0.2, 0.27), at: [0, 0.98, 0.06], color: palette.pants },
    { geo: box(0.46, 0.54, 0.31), at: [0, 1.24, -0.02], rot: [-0.3, 0, 0], color: palette.jacket },
    { geo: box(0.3, 0.09, 0.24), at: [0, 1.5, -0.11], rot: [-0.3, 0, 0], color: palette.jacketDark },
  ];
  for (const sx of [-1, 1]) {
    parts.push(
      { geo: box(0.14, 0.17, 0.3), at: [sx * 0.14, 0.12, -0.02], color: palette.boots },
      { geo: box(0.15, 0.42, 0.17), at: [sx * 0.14, 0.4, -0.07], rot: [-0.35, 0, 0], color: palette.pants },
      { geo: box(0.17, 0.42, 0.19), at: [sx * 0.14, 0.78, -0.04], rot: [0.5, 0, 0], color: palette.pants },
      { geo: box(0.13, 0.34, 0.14), at: [sx * 0.29, 1.28, -0.19], rot: [-0.7, 0, sx * 0.12], color: palette.jacket },
      { geo: box(0.12, 0.3, 0.13), at: [sx * 0.31, 1.13, -0.38], rot: [-1.25, 0, 0], color: palette.jacketDark },
      { geo: box(0.12, 0.12, 0.13), at: [sx * 0.31, 1.06, -0.52], color: palette.gloves },
      { geo: cyl(0.018, 0.014, 1.2, 5), at: [sx * 0.36, 0.53, -0.22], rot: [-0.53, 0, sx * -0.05], color: palette.poles },
      { geo: cyl(0.06, 0.06, 0.02, 6), at: [sx * 0.38, 0.06, 0.08], color: palette.gloves },
    );
  }
  const body = new THREE.Mesh(mergeParts(parts), mat);

  const head = new THREE.Mesh(mergeParts([
    { geo: cyl(0.1, 0.12, 0.12, 6), at: [0, -0.15, 0.02], color: palette.jacketDark },
    { geo: ball(0.14, 7, 5), at: [0, 0, 0], color: palette.skin },
    { geo: ball(0.155, 7, 4), at: [0, 0.05, 0.01], scale: [1, 0.78, 1], color: palette.beanie },
    { geo: box(0.3, 0.06, 0.3), at: [0, 0.0, 0.01], color: palette.pompom },
    { geo: ball(0.06, 5, 4), at: [0, 0.2, 0.02], color: palette.pompom },
    { geo: box(0.26, 0.085, 0.08), at: [0, -0.01, -0.13], color: palette.goggles },
  ]), mat);

  /** @type {import('../world/look/parts.js').Part[]} */
  const skiParts = [];
  for (const sx of [-0.14, 0.14]) {
    skiParts.push(
      { geo: box(0.1, 0.035, 1.6), at: [sx, 0.02, -0.08], color: palette.skis },
      { geo: box(0.1, 0.03, 0.22), at: [sx, 0.06, -0.96], rot: [0.4, 0, 0], color: palette.skis },
      { geo: box(0.1, 0.03, 0.16), at: [sx, 0.045, 0.78], rot: [-0.3, 0, 0], color: palette.skis },
    );
  }
  const skis = new THREE.Mesh(mergeParts(skiParts), mat);
  return { body, head, skis };
}

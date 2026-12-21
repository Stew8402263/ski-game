// The matched look's pines, rocks and dead scrub in the lab: one instanced
// mesh per kind (one draw call each, plus its shadow). The models are rebuilt
// when a "Trees & rocks" setting changes, so the sliders work live.
import { castsShadow, partsMaterial } from '../world/look/parts.js';
import { PINE_KEYS, pineCoreGeometry, pineGeometry, pineMaterial } from '../look/pine.js';
import { ROCK_KEYS, rockGeometry, twigGeometry } from '../look/rocks.js';
import { instances } from './lab-props.js';

/**
 * @param {import('three').Scene} scene
 * @param {import('../config/tuning.js').Tuning} tuning
 * @param {ReturnType<typeof import('./lab-layout.js').buildLayout>} layout
 */
export function createLookProps(scene, tuning, layout) {
  const T = tuning.lookTrees;
  const leafy = pineMaterial(), stone = partsMaterial();
  const trees = instances(pineGeometry(T), leafy, layout.trees.map((t) => ({ ...t, scale: t.height })));
  const rocks = instances(rockGeometry(T), stone, layout.stones.map((r) => ({ ...r, scale: r.size / 2 })), 0.1);
  const twigs = instances(twigGeometry(T), leafy, layout.twigs.map((r) => ({ ...r, scale: r.size })), 0.05);
  // Shadow-only solid cores for the off-screen forests, so their shade is solid.
  const cores = instances(pineCoreGeometry(T), stone, layout.trees.filter((t) => t.shade).map((t) => ({ ...t, scale: t.height })));
  for (const m of [trees, rocks, twigs]) {
    castsShadow(m);
    scene.add(m);
  }
  castsShadow(cores, false);
  scene.add(cores);
  const keyOf = () => [...PINE_KEYS, ...ROCK_KEYS].map((k) => T[k]).join();
  let key = keyOf();

  return {
    /** Rebuilds the models if a setting changed since the last frame. */
    update() {
      const k = keyOf();
      if (k === key) return;
      key = k;
      for (const [mesh, geo] of /** @type {const} */ ([[trees, pineGeometry(T)], [cores, pineCoreGeometry(T)], [rocks, rockGeometry(T)], [twigs, twigGeometry(T)]])) {
        mesh.geometry.dispose();
        mesh.geometry = geo;
        mesh.computeBoundingSphere();
      }
    },
    /** Triangles in one pine (for the performance notes). */
    get pineTriangles() { return trees.geometry.getAttribute('position').count / 3; },
    dispose() {
      for (const m of [trees, cores, rocks, twigs]) m.geometry.dispose();
      leafy.dispose();
      stone.dispose();
    },
  };
}

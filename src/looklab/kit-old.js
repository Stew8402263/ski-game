// Today's look in the lab (the "before" picture): the game's own light, sky,
// shadows, snow, pines, rocks, skier, spray, tracks, falling snow and CSS
// edge blur, used exactly as the mountain uses them. The matched look
// (kit-new.js) replaces these layer by layer.
import * as THREE from 'three';
import { createLook } from '../world/look/look.js';
import { createSnowMaterial } from '../world/look/snow-material.js';
import { palette } from '../world/look/palette.js';
import { castsShadow, partsMaterial } from '../world/look/parts.js';
import { pineGeometry } from '../world/mountain/trees-mesh.js';
import { rockGeometry } from '../world/mountain/props-mesh.js';
import { createSkier } from '../skier/skier.js';
import { createSpray } from '../skier/spray.js';
import { createTracks } from '../fx/tracks.js';
import { groundGeometry, labShape } from './lab-ground.js';
import { feedTrack, instances } from './lab-props.js';

/** @typedef {import('./lab-kits.js').KitInput} KitInput */

/** @type {ReturnType<typeof createSnowMaterial> | null} kept between visits (its texture isn't reachable for disposing) */
let snow = null;

/** @param {KitInput} o @returns {import('./lab-kits.js').Kit} */
export function createOldKit(o) {
  const { scene, tuning, layout } = o;
  snow ||= createSnowMaterial(tuning);
  const ground = new THREE.Mesh(groundGeometry(palette.offPiste), snow.material);
  scene.add(ground);

  // Pines (about 6 m tall at size 1) and boulders (about 2 m across).
  const trees = instances(pineGeometry(), partsMaterial(), layout.trees.map((t) => ({ ...t, scale: t.height / 6 })));
  const rocks = instances(rockGeometry(), partsMaterial(), layout.rocks.map((r) => ({ ...r, scale: r.size / 2 })));
  castsShadow(trees);
  castsShadow(rocks);
  scene.add(trees, rocks);

  // The old track crossing the frame: laid once, then never aged.
  const oldTrack = createTracks(scene, tuning, labShape.heightAt);
  feedTrack(oldTrack, layout.track);

  const skier = createSkier(scene, { shape: labShape, start: { x: 0, z: 0, heading: 0 }, keepInside: () => false }, tuning);
  const spray = createSpray(scene, tuning);
  const tracks = createTracks(scene, tuning, labShape.heightAt);

  // Light, sky, shadows, falling snow and the CSS edge blur, with the mountain's haze distances.
  const look = createLook({
    scene, renderer: o.renderer, tuning, far: o.camera.far,
    fogNear: tuning.mountain.fogNear, fogFar: tuning.mountain.fogFar,
  });

  return {
    name: 'old',
    skier,
    update(s, frameTime, pixelRatio, heightPx) {
      snow?.update();
      spray.update(skier.mesh.position, s, frameTime, heightPx);
      tracks.update(skier.mesh.position, s, frameTime, true);
      look.update(o.camera, skier.mesh.position, frameTime, pixelRatio);
    },
    render() {
      o.renderer.render(scene, o.camera);
    },
    resize() {},
    clearTracks() { tracks.clear(); },
    afterSettle() {
      for (const a of Object.values(tracks.mesh.geometry.attributes)) {
        /** @type {THREE.BufferAttribute} */ (a).clearUpdateRanges();
        a.needsUpdate = true;
      }
    },
    get blurOn() { return look.blurOn; },
    setBlurAllowed(v) { look.setBlurAllowed(v); },
    dispose() {},
  };
}

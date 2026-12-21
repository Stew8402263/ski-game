// The matched GMA look in the lab, built up one layer at a time. Done so
// far: colour and light, and shadows (src/look/light.js, shadow-fit.js,
// post.js). Still today's pieces until their layer: snow and tracks, trees
// and rocks, skier, spray, falling snow and the CSS edge blur.
import * as THREE from 'three';
import { createLookLight } from '../look/light.js';
import { createPost } from '../look/post.js';
import { createSnowMaterial } from '../world/look/snow-material.js';
import { createSnowfall } from '../world/look/snowfall.js';
import { palette } from '../world/look/palette.js';
import { castsShadow, partsMaterial } from '../world/look/parts.js';
import { pineGeometry } from '../world/snowbird/trees-mesh.js';
import { rockGeometry } from '../world/snowbird/props-mesh.js';
import { createSkier } from '../skier/skier.js';
import { createSpray } from '../skier/spray.js';
import { createTracks } from '../fx/tracks.js';
import { groundGeometry, labShape } from './lab-ground.js';
import { feedTrack, instances } from './lab-props.js';

/** @typedef {import('./lab-kits.js').KitInput} KitInput */

/** @type {ReturnType<typeof createSnowMaterial> | null} kept between visits (its texture isn't reachable for disposing) */
let snow = null;

/** @param {KitInput} o @returns {import('./lab-kits.js').Kit} */
export function createNewKit(o) {
  const { scene, tuning, layout, renderer } = o;
  const light = createLookLight(scene, renderer, tuning, labShape.heightAt);
  const post = createPost(renderer, tuning);

  // Today's snow, pines, rocks and tracks (replaced by their layers).
  snow ||= createSnowMaterial(tuning);
  const ground = new THREE.Mesh(groundGeometry(palette.offPiste), snow.material);
  scene.add(ground);
  const trees = instances(pineGeometry(), partsMaterial(), layout.trees.map((t) => ({ ...t, scale: t.height / 6 })));
  const rocks = instances(rockGeometry(), partsMaterial(), layout.rocks.map((r) => ({ ...r, scale: r.size / 2 })));
  castsShadow(trees);
  castsShadow(rocks);
  scene.add(trees, rocks);
  const oldTrack = createTracks(scene, tuning, labShape.heightAt);
  feedTrack(oldTrack, layout.track);

  // Today's skier, spray, tracks and falling snow (replaced by their layers).
  const skier = createSkier(scene, { shape: labShape, start: { x: 0, z: 0, heading: 0 }, keepInside: () => false }, tuning);
  const spray = createSpray(scene, tuning);
  const tracks = createTracks(scene, tuning, labShape.heightAt);
  const snowfall = createSnowfall(scene, tuning);
  // Everything lit catches the sun's shadows (as in today's look).
  scene.traverse((obj) => {
    if (obj instanceof THREE.Mesh && !(obj.material instanceof THREE.ShaderMaterial)) obj.receiveShadow = true;
  });

  // Today's CSS edge blur, until the blur layer draws its own.
  const tilt = /** @type {HTMLElement} */ (document.getElementById('tilt-shift'));
  let blur = -1, clear = -1, blurAllowed = true;
  function cssBlur() {
    const want = blurAllowed ? tuning.look.tiltShiftBlur : 0;
    if (want === blur && tuning.look.tiltShiftClear === clear) return;
    blur = want; clear = tuning.look.tiltShiftClear;
    tilt.style.display = blur > 0 ? 'block' : 'none';
    tilt.style.setProperty('--tilt-blur', `${blur}px`);
    tilt.style.setProperty('--tilt-clear', `${Math.round(clear * 100)}%`);
  }

  return {
    name: 'new',
    skier,
    update(s, frameTime, pixelRatio, heightPx) {
      snow?.update();
      spray.update(skier.mesh.position, s, frameTime, heightPx);
      tracks.update(skier.mesh.position, s, frameTime, true);
      light.update(o.camera, skier.mesh.position);
      snowfall.update(o.camera, frameTime, pixelRatio);
      cssBlur();
    },
    render() { post.render(scene, o.camera); },
    resize() {},
    clearTracks() { tracks.clear(); },
    afterSettle() {
      for (const a of Object.values(tracks.mesh.geometry.attributes)) {
        /** @type {THREE.BufferAttribute} */ (a).clearUpdateRanges();
        a.needsUpdate = true;
      }
    },
    get blurOn() { return blur > 0; },
    setBlurAllowed(v) { blurAllowed = v; },
    dispose() { post.dispose(); },
  };
}

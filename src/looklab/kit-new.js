// The matched GMA look in the lab, built up one layer at a time:
// colour and light, shadows, the snow's relief and ski grooves, and
// haze and tilt-shift blur, pines, rocks and scrub, and the skier, spray and
// falling snow (src/look/: light.js, shadow-fit.js, post.js, snow.js, blur.js,
// pine.js, rocks.js, skier-figure.js, plume.js, flakes.js).
import * as THREE from 'three';
import { createLookLight } from '../look/light.js';
import { createPost } from '../look/post.js';
import { createSnowSurface } from '../look/snow.js';
import { createFigure } from '../look/skier-figure.js';
import { createPlume } from '../look/plume.js';
import { createFlakes } from '../look/flakes.js';
import { palette } from '../world/look/palette.js';
import { createSkier } from '../skier/skier.js';
import { createTracks } from '../fx/tracks.js';
import { groundGeometry, labShape } from './lab-ground.js';
import { feedTrack } from './lab-props.js';
import { createLookProps } from './props-new.js';

/** @typedef {import('./lab-kits.js').KitInput} KitInput */

/** @param {KitInput} o @returns {import('./lab-kits.js').Kit} */
export function createNewKit(o) {
  const { scene, tuning, layout, renderer } = o;
  const light = createLookLight(scene, renderer, tuning, labShape.heightAt);
  const post = createPost(renderer, tuning);

  // The snow with its relief, and GMA-style pines, rocks and dead scrub.
  const snow = createSnowSurface(tuning);
  const ground = new THREE.Mesh(groundGeometry(palette.offPiste), snow.ground);
  scene.add(ground);
  const props = createLookProps(scene, tuning, layout);
  const oldTrack = createTracks(scene, tuning, labShape.heightAt, snow.grooves());
  feedTrack(oldTrack, layout.track);

  // The rounded skier, leaning harder into turns; the comet-tail spray; soft falling snow.
  const F = tuning.lookSkier;
  const figure = createFigure(F);
  const skierTuning = { ...tuning, skier: Object.create(tuning.skier, {
    maxLeanDeg: { get: () => F.maxLeanDeg }, leanFactor: { get: () => F.leanFactor },
  }) };
  const skier = createSkier(scene, { shape: labShape, start: { x: 0, z: 0, heading: 0 }, keepInside: () => false }, skierTuning, figure.model);
  const spray = createPlume(scene, tuning, labShape.heightAt);
  const tracks = createTracks(scene, tuning, labShape.heightAt, snow.grooves());
  const snowfall = createFlakes(scene, tuning);
  // Everything lit catches the sun's shadows (as in today's look).
  scene.traverse((obj) => {
    if (obj instanceof THREE.Mesh && !(obj.material instanceof THREE.ShaderMaterial)) obj.receiveShadow = true;
  });

  // The picture blurs itself (post.js), so today's CSS edge blur is hidden
  // (the lab puts it back when it closes).
  /** @type {HTMLElement} */ (document.getElementById('tilt-shift')).style.display = 'none';

  return {
    name: 'new',
    skier,
    update(s, frameTime, pixelRatio) {
      snow.update();
      props.update();
      figure.update(skier.mesh);
      spray.update(skier.mesh.position, s, frameTime);
      tracks.update(skier.mesh.position, s, frameTime, true);
      light.update(o.camera, skier.mesh.position);
      snowfall.update(o.camera, frameTime, pixelRatio);
    },
    render() { post.render(scene, o.camera); },
    resize() {},
    clearTracks() { tracks.clear(); spray.clear(); },
    afterSettle() {
      for (const a of Object.values(tracks.mesh.geometry.attributes)) {
        /** @type {THREE.BufferAttribute} */ (a).clearUpdateRanges();
        a.needsUpdate = true;
      }
    },
    get blurOn() { return post.blurOn; },
    setBlurAllowed(v) { post.setBlurAllowed(v); },
    dispose() { post.dispose(); snow.dispose(); props.dispose(); },
  };
}

// Fills the lab scene with the game's look, which was matched here one layer
// at a time before it went onto the mountain:
// colour and light, shadows, the snow's relief and ski grooves, and
// haze and tilt-shift blur, pines, rocks and scrub, and the skier, spray and
// falling snow (src/look/: light.js, shadow-fit.js, post.js, snow.js, blur.js,
// pine.js, rocks.js, skier-figure.js, plume.js, flakes.js).
import * as THREE from 'three';
import { createLookLight } from '../look/light.js';
import { createPost } from '../look/post.js';
import { createSnowSurface } from '../look/snow.js';
import { createLookSkier } from '../look/skier-figure.js';
import { createPlume } from '../look/plume.js';
import { createFlakes } from '../look/flakes.js';
import { palette } from '../world/look/palette.js';
import { createTracks } from '../fx/tracks.js';
import { groundGeometry, labShape } from './lab-ground.js';
import { feedTrack } from './lab-props.js';
import { createLookProps } from './props-new.js';

/**
 * @typedef {object} KitInput
 * @property {import('three').Scene} scene
 * @property {import('three').WebGLRenderer} renderer
 * @property {typeof import('../config/tuning.js').tuning} tuning
 * @property {ReturnType<typeof import('./lab-layout.js').buildLayout>} layout
 * @property {import('three').PerspectiveCamera} camera
 */

/**
 * @typedef {object} Kit
 * @property {{ mesh: import('three').Object3D, restore: (s: import('../skier/physics.js').SkierState) => void, render: (alpha: number, frameTime: number) => void }} skier
 * @property {(s: import('../skier/physics.js').SkierState, frameTime: number, pixelRatio: number, heightPx: number) => void} update
 *   after the skier is posed and the camera aimed: spray, tracks, light, snowfall
 * @property {() => void} render draws the frame
 * @property {(width: number, height: number, pixelRatio: number) => void} resize
 * @property {() => void} clearTracks
 * @property {() => void} afterSettle after many updates without drawing
 * @property {boolean} blurOn
 * @property {(v: boolean) => void} setBlurAllowed
 * @property {() => void} dispose anything the scene doesn't hold
 */

/** @param {KitInput} o @returns {Kit} */
export function createKit(o) {
  const { scene, tuning, layout, renderer } = o;
  const light = createLookLight(scene, renderer, tuning, labShape.heightAt);
  const post = createPost(renderer, tuning);

  // The snow with its relief, and GMA-style pines, rocks and dead scrub.
  const snow = createSnowSurface(tuning);
  const ground = new THREE.Mesh(groundGeometry(palette.offPiste), snow.ground);
  scene.add(ground);
  const props = createLookProps(scene, tuning, layout);
  const oldTrack = createTracks(scene, labShape.heightAt, snow.grooves());
  feedTrack(oldTrack, layout.track);

  // The rounded skier, leaning harder into turns; the comet-tail spray; soft falling snow.
  const { skier, updateFigure } = createLookSkier(scene, { shape: labShape, start: { x: 0, z: 0, heading: 0 }, keepInside: () => false }, tuning);
  const spray = createPlume(scene, tuning, labShape.heightAt);
  const tracks = createTracks(scene, labShape.heightAt, snow.grooves());
  const snowfall = createFlakes(scene, tuning);
  // Everything lit catches the sun's shadows.
  scene.traverse((obj) => {
    if (obj instanceof THREE.Mesh && !(obj.material instanceof THREE.ShaderMaterial)) obj.receiveShadow = true;
  });

  return {
    skier,
    update(s, frameTime, pixelRatio) {
      snow.update();
      props.update();
      updateFigure();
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

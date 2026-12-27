// Sunbeams, in two parts. When the sun is on the screen or just off it,
// beams spread from it past whatever stands in its way (beams.js; drawn by
// post.js). The usual camera looks down at the snow and never sees the sun,
// so in golden light there are also soft shafts between trees beside the runs
// (shafts.js, placed by spots.js). Both need "Real sky and haze": the plain
// sky has none. With nothing to show, nothing is drawn.
import * as THREE from 'three';
import { savedDressing } from '../../world/mountain/dressing/saved.js';
import { createBeams, markSky } from './beams.js';
import { createShafts } from './shafts.js';
import { chooseShafts } from './spots.js';
import { smooth, sunFade, sunOnScreen } from './sun-on-screen.js';

/** @typedef {typeof import('../../config/tuning.js').tuning} Tuning */
/** @typedef {ReturnType<typeof import('../../world/mountain/mountain.js').createMountain>} World */

/** The settings group of each sky. */
export const RAYS_GROUPS = /** @type {const} */ ({ morning: 'raysMorning', midday: 'raysMidday', golden: 'raysGolden' });

/** Beams weaker than this can't be seen, so they aren't drawn. */
const LEAST = 0.002;

/**
 * @typedef {object} Rays
 * @property {boolean} active whether the beams are being drawn this frame (false costs nothing)
 * @property {number} strength how strong they are, sun's place on the screen included
 * @property {THREE.Color} color their light, that strength included
 * @property {number} onSnow their share in front of bright solid things, like snow
 * @property {number} onDark and of dark ones, like trees
 * @property {number} passes extra full-screen passes this frame
 * @property {number} shafts how many shafts of light the mountain has for this sky
 * @property {(world: World) => void} useWorld the mountain, so shafts can be placed; without it there are none
 * @property {(camera: THREE.Camera, focus: THREE.Vector3, share: number) => void} update each frame, after the camera and sky; `share` 0 to 1 is what the quality level allows
 * @property {(picture: THREE.Texture, w: number, h: number) => THREE.Texture} render draws the beams from the drawn scene (only while active)
 */

/**
 * @param {object} o
 * @param {THREE.Scene} o.scene
 * @param {THREE.WebGLRenderer} o.renderer
 * @param {Tuning} o.tuning read live
 * @param {import('../../core/graphics.js').Graphics} o.graphics read live
 * @param {import('../atmosphere/index.js').Atmosphere} o.air
 * @param {THREE.Mesh | null} o.dome the sky, for its mark in the picture
 * @returns {Rays}
 */
export function createRays({ scene, renderer, tuning, graphics, air, dome }) {
  const S = tuning.rays, beams = createBeams(renderer), shafts = createShafts(scene);
  const sun = { x: 0, y: 0 }, skier = { x: 0, y: 0, r: 0 }, p = new THREE.Vector3(), tint = new THREE.Color(), light = new THREE.Color();
  /** @type {World | null} */ let world = null;
  let placedFor = '', warmed = false;

  /** @type {Rays} */
  const rays = {
    active: false, strength: 0, color: new THREE.Color(), onSnow: 1, onDark: 1,
    get passes() { return rays.active ? beams.passes : 0; },
    get shafts() { return shafts.total; },
    useWorld(w) { world = w; placedFor = ''; },
    update(camera, focus, share) {
      rays.active = false;
      rays.strength = 0;
      // Always marked, on or off, so its shader never has to be made again. The colours don't change.
      if (dome && graphics.sky) markSky(/** @type {THREE.Material} */ (dome.material));
      // Even with no strength allowed they're drawn once, so their shaders are ready if that changes.
      if (!graphics.rays || !graphics.sky || (!(share > 0) && warmed)) { shafts.hide(); return; }
      const P = tuning[RAYS_GROUPS[graphics.skyPreset]];
      tint.setHex(P.tint).multiply(air.sunColor);

      const at = sunOnScreen(camera, air.sunDir, sun);
      if (at && air.sunDir.y > 0) rays.strength = Math.min(1, share) * P.beams * sunFade(at.x, at.y, S.offScreen);
      rays.active = rays.strength > LEAST;
      if (!warmed) {
        // Drawn once at the start whatever the sun does, so the first real beam doesn't have to wait for its shaders.
        warmed = rays.active = true;
        if (!at) { sun.x = sun.y = 0; }
      }
      if (rays.active) {
        // Eases in from nothing, so the smallest beams don't pop.
        rays.color.copy(tint).multiplyScalar(rays.strength * smooth(LEAST, 4 * LEAST, rays.strength));
        rays.onSnow = S.onSnow;
        rays.onDark = S.onDark;
        const cam = /** @type {THREE.PerspectiveCamera} */ (camera);
        p.set(focus.x, focus.y + 0.8, focus.z).applyMatrix4(cam.matrixWorldInverse);
        const far = Math.max(0.5, -p.z), up = cam.projectionMatrix.elements[5];
        p.applyMatrix4(cam.projectionMatrix);
        skier.x = p.x; skier.y = p.y; skier.r = (S.skierClear * up) / far;
      }

      if (P.shafts > 0 && world) place(world);
      light.copy(tint).multiplyScalar(P.shafts * Math.min(1, share));
      shafts.update(camera, focus, air.sunDir, light, S);
    },
    render: (picture, w, h) => beams.render(picture, w, h, sun, skier, S),
  };
  // For the checks (scripts/graphics/rays.mjs).
  shafts.mesh.userData.rays = rays;

  /** Finds the shafts again if the sun or their size has changed. @param {World} w */
  function place(w) {
    const d = air.sunDir, key = [d.x, d.y, d.z, S.shaftLength, S.shaftWidth, S.shaftSpacing].map((v) => v.toFixed(3)).join();
    if (key === placedFor) return;
    placedFor = key;
    const dressed = w.trees.looks ? savedDressing : null; // the off-run lines and jumps came with the saved trees
    shafts.use(chooseShafts({
      heightfield: w.heightfield, trees: w.trees, paths: w.paths, jumps: w.jumps, rails: w.shape.rails ?? [],
      thingsNear: (x, z, r) => w.shape.treesNear?.(x, z, r) ?? [],
      lines: dressed?.lines ?? [], kickers: dressed?.kickers ?? [],
    }, tuning.mountain, d, S));
  }
  return rays;
}

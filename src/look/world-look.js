// The matched look around the world you ski in: the low sun and its
// shadows, haze and sky, falling snow, and the picture pipeline (blur and
// colour grade). The snow, trees, rocks, skier and spray are their own files.
// The "Real sky and haze" switch swaps the sliders' sun, haze and sky for the
// physical ones (atmosphere/), live, with its own brightness for the picture.
// "Light from the sky" (ibl/) then takes the soft light from whichever sky shows.
// "GMA colours" (ibl/gma.js) moves the physical sky's light, haze and picture
// to Grand Mountain Adventure's, through the stand-ins below; off, they do nothing.
import * as THREE from 'three';
import { createLookLight } from './light.js';
import { createSky } from './sky.js';
import { createPost } from './post.js';
import { createFlakes } from './flakes.js';
import { createAtmosphere, PRESET_GROUPS } from './atmosphere/index.js';
import { createIbl, iblPreset, IBL_GROUPS } from './ibl/index.js';
import { createAirTint, GMA_GROUPS, gmaNow, iblWithGma } from './ibl/gma.js';
import { createRays } from './rays/index.js';

/**
 * What the quality level allows (core/quality.js decides, main.js passes it on).
 * @typedef {object} LookQuality
 * @property {number} rays 0 = no sunbeams, 1 = all of them
 * @property {number} shadow the shadow map's size × (1 = as the slider says)
 */

/**
 * The tuning as the picture pipeline should see it: the same live object, but
 * while the physical sky is on, the grade's brightness, contrast and range
 * come from the sky's settings, or from GMA's. "Powder snow" alone only keeps
 * snow from turning pure white. The saved sliders are never changed.
 * @param {typeof import('../config/tuning.js').tuning} tuning
 * @param {import('../core/graphics.js').Graphics} graphics
 * @returns {typeof import('../config/tuning.js').tuning}
 */
export function gradeWithSky(tuning, graphics) {
  const G = tuning.lookGrade, S = tuning.sky, K = tuning.snowlook, A = tuning.gma;
  const gma = () => gmaNow(tuning, graphics);
  const preset = () => tuning[PRESET_GROUPS[graphics.skyPreset]];
  const pick = (/** @type {() => number} */ sky, /** @type {() => number} */ plain) => ({ get: () => (graphics.sky ? sky() : plain()) });
  const grade = Object.create(G, {
    exposure: pick(() => gma()?.exposure ?? preset().exposure, () => G.exposure),
    contrast: pick(() => (gma() ? 1 : preset().contrast), () => G.contrast),
    brightest: pick(() => (gma() ? A.brightest : graphics.powder ? Math.min(S.brightest, K.whitest) : S.brightest), () => G.brightest),
    darkest: pick(() => (gma() ? A.darkest : S.darkest), () => G.darkest),
  });
  return Object.create(tuning, { lookGrade: { value: grade } });
}

/**
 * The tuning as the atmosphere should see it: the same live object, but while
 * the light comes from the sky, its settings may move the sun and add ozone,
 * the Deep powder folder turns and raises the sun and changes the haze, and
 * GMA's colours dim both the sun and the sky.
 * @param {typeof import('../config/tuning.js').tuning} tuning
 * @param {import('../core/graphics.js').Graphics} graphics
 * @returns {typeof import('../config/tuning.js').tuning}
 */
export function skyWithIbl(tuning, graphics) {
  /** @type {PropertyDescriptorMap} */ const groups = {};
  const D = tuning.powder;
  for (const preset of /** @type {const} */ (['morning', 'midday', 'golden'])) {
    const P = tuning[PRESET_GROUPS[preset]], I = tuning[IBL_GROUPS[preset]], A = tuning[GMA_GROUPS[preset]];
    groups[PRESET_GROUPS[preset]] = { value: Object.create(P, {
      elevation: { enumerable: true, get: () => Math.min(85, Math.max(3, P.elevation + (graphics.ibl ? I.higher : 0) + (graphics.gma ? A.higher : 0) + D.sunHigher)) },
      azimuth: { enumerable: true, get: () => P.azimuth + D.sunTurn },
      haze: { enumerable: true, get: () => P.haze * D.haze * (graphics.gma ? A.haze : 1) },
      dust: { enumerable: true, get: () => (graphics.gma ? A.dust : P.dust) },
      sunlight: { enumerable: true, get: () => P.sunlight * (graphics.gma ? A.sunlight : 1) },
      // Compared to the sunlight: dimming the sun mustn't dim the sky twice.
      skylight: { enumerable: true, get: () => (graphics.gma ? (P.skylight * A.skylight) / Math.max(0.01, A.sunlight) : P.skylight) },
      ozone: { enumerable: true, get: () => Math.max(0, P.ozone + (graphics.ibl ? I.ozone : 0)) },
    }) };
  }
  groups.sky = { value: Object.create(tuning.sky, { hazeBlue: { enumerable: true, get: () => (graphics.gma ? tuning.gma.hazeOwn : tuning.sky.hazeBlue) } }) };
  groups.grounding = { value: Object.create(tuning.grounding, { airMelt: { enumerable: true, get: () => (graphics.gma ? tuning.gma.airMelt : tuning.grounding.airMelt) } }) };
  return Object.create(tuning, groups);
}

/**
 * What the last pass does to bright snow while the light comes from the sky
 * (composite.js), read live.
 * @param {typeof import('../config/tuning.js').tuning} tuning
 * @param {import('../core/graphics.js').Graphics} graphics
 * @returns {import('./composite.js').SnowTone}
 */
export function snowTone(tuning, graphics) {
  const S = tuning.ibl, A = tuning.gma, seen = iblWithGma(tuning, graphics), P = () => iblPreset(seen, graphics);
  const gma = () => gmaNow(tuning, graphics) !== null;
  return {
    get on() { return graphics.ibl; },
    get exposure() { return P().exposure; },
    get contrast() { return P().snowContrast; },
    get from() { return gma() ? A.snowFrom : S.snowFrom; },
    get at() { return gma() ? A.snowAt : S.snowAt; },
    get ease() { return S.ease; },
  };
}

/**
 * @param {object} o
 * @param {THREE.Scene} o.scene
 * @param {THREE.WebGLRenderer} o.renderer
 * @param {typeof import('../config/tuning.js').tuning} o.tuning
 * @param {(x: number, z: number) => number} o.heightAt the ground, for fitting the shadows
 * @param {number} o.far the camera's far distance
 * @param {import('../core/graphics.js').Graphics} o.graphics the graphics techniques' switches, read live
 */
export function createWorldLook(o) {
  const { scene, tuning, graphics } = o;
  const atmosphere = createAtmosphere(skyWithIbl(tuning, graphics));
  atmosphere.update(graphics.skyPreset, graphics.sky);
  const light = createLookLight(scene, o.renderer, tuning, o.heightAt);
  const before = scene.children.length;
  const sky = createSky(scene, tuning, o.far * 0.9, atmosphere);
  const dome = /** @type {THREE.Mesh | undefined} */ (scene.children[before]) ?? null; // the sky's
  const ibl = createIbl(scene, iblWithGma(tuning, graphics), graphics);
  const airTint = createAirTint(atmosphere, tuning, graphics);
  const flakes = createFlakes(scene, tuning);
  /** @type {LookQuality} */ const allowed = { rays: 1, shadow: 1 };
  const rays = createRays({ scene, renderer: o.renderer, tuning, graphics, air: atmosphere, dome });
  const post = createPost(o.renderer, gradeWithSky(tuning, graphics), snowTone(tuning, graphics), rays);
  return {
    /** The sun and sky, for anything else that needs them (see atmosphere/index.js). */
    atmosphere,
    /** The surroundings for reflections: `uniforms` and `glsl` for a shader (see ibl/index.js). */
    ibl,
    /** Lets sunbeams find gaps between the mountain's trees. @param {import('./rays/index.js').World} world */
    useWorld(world) { rays.useWorld(world); },
    /** Everything lit that's in the world now catches the sun's shadows. */
    receiveShadows() {
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh && !(obj.material instanceof THREE.ShaderMaterial)) obj.receiveShadow = true;
      });
    },
    /** Call once when everything that will be drawn is in the scene: gives it all the physical haze, and the sky's reflection to materials that ask for it. */
    adopt() {
      scene.traverse((obj) => {
        const m = /** @type {THREE.Mesh} */ (obj).material;
        for (const one of Array.isArray(m) ? m : m ? [m] : []) {
          one.userData.useIbl?.(ibl);
          atmosphere.attach(one);
        }
      });
    },
    /**
     * Each drawn frame, after the camera has moved.
     * @param {THREE.Camera} camera
     * @param {THREE.Vector3} focus the skier
     * @param {number} frameTime seconds
     * @param {number} pixelRatio
     */
    update(camera, focus, frameTime, pixelRatio) {
      camera.updateMatrixWorld(); // the shadow fit needs this frame's view
      atmosphere.update(graphics.skyPreset, graphics.sky);
      airTint.clear();
      light.update(camera, focus, graphics.sky ? atmosphere : null, ibl, allowed.shadow);
      airTint.tint();
      if (graphics.sky) sky.updateAir(camera);
      else sky.update(camera, /** @type {THREE.Fog} */ (scene.fog));
      flakes.update(camera, frameTime, pixelRatio);
      rays.update(camera, focus, allowed.rays); // after the sky's dome has picked its material
    },
    /** @param {THREE.Camera} camera */
    render(camera) { post.render(scene, camera); },
    /** @param {Partial<LookQuality>} q live, from the quality level */
    setQuality(q) { Object.assign(allowed, q); },
    /** The map is up: gives back memory only the mountain needs. */
    rest() { post.rest(); },
    /** Whether the edge blur is drawing now. */
    get blurOn() { return post.blurOn; },
    /** @param {boolean} v false turns the edge blur off to save time */
    setBlurAllowed(v) { post.setBlurAllowed(v); },
  };
}

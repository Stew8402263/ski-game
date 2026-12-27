// Carved ski tracks: fills in the shared snow-depth map (press.js). Each
// drawn frame the pieces of track near the skier (strips.js) are drawn from
// straight above into it, keeping the deepest groove and the highest berm
// where they cross. Nothing is kept from the frame before, so nothing can go
// wrong in it; when nothing has changed it isn't drawn again.
import * as THREE from 'three';
import { CHUNK, CHUNKS, createStrips, PIECES, SIZES } from './strips.js';
import { bermLeft, grooveLeft, shapeGlsl } from './shape.js';
import { PRESS_SIZE, PRESS_SPAN, PRESS_TEXEL, pressCorner } from './press.js';

/** While only time passes, the fading is brought up to date this often, seconds. */
const FADE_STEP = 0.2;

const vertexShader = /* glsl */ `
  attribute vec4 place, shape; attribute vec3 ridge;
  uniform vec2 uCorner, uOldest; uniform float uTime, uLife, uBermLife;
  varying float vAcross; varying vec3 vRidge; varying vec4 vShape;
  void main() {
    float age = (uTime - place.w) / uLife;
    vAcross = place.z;
    vRidge = ridge;
    // The groove fades like the ribbon further away (look/snow.js), the berms sooner.
    float left = clamp(1.0 - age, 0.0, 1.0) * clamp(1.0 - age * age, 0.0, 1.0) * smoothstep(uOldest.x, uOldest.y, place.w);
    vShape = shape * vec4(1.0, left, vec2(left * (1.0 - smoothstep(0.0, uBermLife, age))));
    gl_Position = vec4((place.xy - uCorner) * ${(2 / PRESS_SPAN).toFixed(8)} - 1.0, 0.0, 1.0);
  }`;
const fragmentShader = /* glsl */ `
  uniform vec2 uCorner; uniform float uWall, uBermWidth, uRough, uCrumb, uRidgeWidth, uRidgeUp, uSoft;
  varying float vAcross; varying vec3 vRidge; varying vec4 vShape;
  ${shapeGlsl}
  float chance(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float crumbs(vec2 p) {
    vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f);
    return mix(mix(chance(i), chance(i + vec2(1.0, 0.0)), f.x), mix(chance(i + vec2(0.0, 1.0)), chance(i + 1.0), f.x), f.y) * 2.0 - 1.0;
  }
  void main() {
    // The crumbs belong to the place in the world, so they stay put as the map moves.
    vec2 wp = uCorner + gl_FragCoord.xy * ${PRESS_TEXEL.toFixed(6)};
    float n = crumbs(wp / uCrumb) * uRough, m = crumbs(wp / uCrumb * 0.61 + 37.0) * uRough;
    float soft = 1.0 + vRidge.z * uSoft; // powder
    float share = smoothstep(0.0, 1.0, vRidge.y), scrape = 1.0 - vRidge.x; // soft ends; how flat the skis scraped it
    float d = abs(vAcross), h = vShape.x * mix(1.0 - 0.45 * scrape, 1.0, share) + 0.06 * n;
    float middle = ridgeAcross(d, uRidgeWidth) * vRidge.x * (1.0 - 0.6 * n * n);
    float groove = share * vShape.y * grooveAcross(d, h, uWall * soft) * (1.0 - middle) * (1.0 - 1.2 * scrape * m * m);
    float side = vAcross < 0.0 ? vShape.z : vShape.w;
    float berm = share * max(bermAcross(d, h, uBermWidth * soft) * side, middle * uRidgeUp * max(vShape.z, vShape.w)) * (1.0 + 0.7 * m);
    gl_FragColor = vec4(clamp(vec2(groove, berm), 0.0, 1.0), 0.0, 1.0);
  }`;

/**
 * @param {object} o
 * @param {THREE.WebGLRenderer} o.renderer
 * @param {typeof import('../../config/tuning.js').tuning} o.tuning read live
 * @param {ReturnType<typeof import('../tracks.js').createTracks>} o.tracks
 * @param {import('./press.js').Press} o.press the shared uniforms to fill in
 */
export function createCarve(o) {
  const { renderer, tuning, press } = o, C = tuning.carve;
  const strips = createStrips(tuning);
  o.tracks.press(strips);
  // Phones have been able to draw into 16-bit pictures for years, but not every one must: then the old ribbon stays.
  const able = renderer.extensions.has('EXT_color_buffer_half_float') || renderer.extensions.has('EXT_color_buffer_float');

  const geo = new THREE.BufferGeometry();
  const lists = Object.entries(SIZES).map(([name, size]) => {
    const list = new THREE.BufferAttribute(strips.lists[/** @type {keyof typeof SIZES} */ (name)], size).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute(name, list);
    return list;
  });
  // Which pieces to draw: whole chunks, written again only when others come near.
  const index = new THREE.BufferAttribute(new Uint16Array(PIECES * 6), 1).setUsage(THREE.DynamicDrawUsage);
  geo.setIndex(index);
  const u = {
    uCorner: { value: new THREE.Vector2() }, uTime: { value: 0 }, uLife: { value: 1 }, uBermLife: { value: 1 }, uOldest: { value: new THREE.Vector2(-2, -1) },
    uWall: { value: 0.1 }, uBermWidth: { value: 0.3 }, uRough: { value: 0 }, uCrumb: { value: 0.3 }, uRidgeWidth: { value: 0.3 }, uRidgeUp: { value: 0 }, uSoft: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms: u, vertexShader, fragmentShader, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, toneMapped: false,
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  const scene = new THREE.Scene(), camera = new THREE.Camera(), clearWas = new THREE.Color();
  scene.matrixWorldAutoUpdate = false;
  scene.add(mesh);

  /** @param {number} size @returns {THREE.WebGLRenderTarget} */
  const picture = (size) => new THREE.WebGLRenderTarget(size, size, {
    format: THREE.RGFormat, type: THREE.HalfFloatType, colorSpace: THREE.NoColorSpace, depthBuffer: false, generateMipmaps: false,
    // No smaller copies for far away: from both cameras its points stay about as big as the screen's, and they'd cost a third more every frame.
    minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
  });
  /** @type {THREE.WebGLRenderTarget | null} */ let target = null;
  let listing = -1, ready = false, drawnAt = -1, drawnVersion = -1;
  const run = { chunks: new Uint16Array(CHUNKS), count: 0, pieces: 0 }, listed = new Uint16Array(CHUNKS), changes = { start: 0, count: 0 };
  const cost = { draws: 0, tris: 0 };
  /** Where the map was last asked for. */
  const middle = { x: 0, z: 0 };

  /** Sends what changed to the graphics chip. */
  function upload() {
    if (!strips.takeChanges(changes)) return;
    const first = Math.min(changes.count, PIECES - changes.start);
    for (const list of lists) {
      const corner = 4 * list.itemSize;
      list.addUpdateRange(changes.start * corner, first * corner);
      if (changes.count > first) list.addUpdateRange(0, (changes.count - first) * corner);
      list.needsUpdate = true;
    }
  }

  /** Lists the chunks' pieces for drawing. */
  function list() {
    let same = listing === run.count;
    for (let i = 0; same && i < run.count; i++) same = listed[i] === run.chunks[i];
    if (same) return;
    listed.set(run.chunks); listing = run.count;
    const a = index.array;
    let k = 0;
    for (let i = 0; i < run.count; i++) for (let p = 0; p < CHUNK; p++) {
      const v = (run.chunks[i] * CHUNK + p) * 4; // corners: 0 = old left, 1 = old right, 2 = new left, 3 = new right
      a[k++] = v; a[k++] = v + 1; a[k++] = v + 2; a[k++] = v + 2; a[k++] = v + 1; a[k++] = v + 3;
    }
    index.clearUpdateRanges();
    index.addUpdateRange(0, k);
    index.needsUpdate = true;
  }

  /** @param {THREE.WebGLRenderTarget} into */
  function draw(into) {
    const was = renderer.getRenderTarget(), face = renderer.getActiveCubeFace(), level = renderer.getActiveMipmapLevel();
    const auto = renderer.autoClear, alpha = renderer.getClearAlpha();
    renderer.getClearColor(clearWas);
    renderer.autoClear = false;
    renderer.setRenderTarget(into);
    renderer.setClearColor(0x000000, 0);
    renderer.clear(true, false, false);
    renderer.render(scene, camera);
    renderer.setRenderTarget(was, face, level);
    renderer.setClearColor(clearWas, alpha);
    renderer.autoClear = auto;
  }

  function settings() {
    u.uLife.value = tuning.tracks.fadeTime;
    u.uBermLife.value = C.bermLife; u.uSoft.value = C.powderSoft;
    strips.oldestFade(u.uOldest.value);
    u.uWall.value = C.wall; u.uBermWidth.value = C.bermWidth;
    u.uRough.value = C.rough; u.uCrumb.value = C.roughSize;
    u.uRidgeWidth.value = C.ridgeWidth; u.uRidgeUp.value = C.ridge;
  }

  /** Makes the shader ready before the first run (or again, when the graphics come back), so it never holds up a frame. */
  function warm() {
    const small = picture(4);
    geo.setDrawRange(0, 6);
    draw(small);
    small.dispose();
    ready = true;
  }
  const onBack = () => { ready = false; drawnVersion = -1; };
  renderer.domElement.addEventListener('webglcontextrestored', onBack);

  /** Nothing pressed: the snow ignores the map. */
  function rest() { press.uPressMap.value.w = 0; }

  return {
    /**
     * Each drawn frame, after the tracks and before the world is drawn.
     * @param {{ x: number, z: number }} at the skier, as drawn
     * @param {boolean} on the "Carved tracks" switch
     */
    update(at, on) {
      cost.draws = cost.tris = 0;
      middle.x = at.x; middle.z = at.z;
      strips.on = on && able;
      if (!able) return rest();
      if (!ready) warm();
      if (!on) {
        if (target) { target.dispose(); target = null; press.uPress.value = null; }
        return rest();
      }
      const x = pressCorner(at.x), z = pressCorner(at.z), time = o.tracks.time, map = press.uPressMap.value;
      if (tuning.tracks.enabled < 0.5 || !strips.near(x, z, time, run).count) return rest();
      if (!target) { target = picture(PRESS_SIZE); press.uPress.value = target.texture; drawnVersion = -1; }
      const same = strips.version === drawnVersion && map.x === x && map.y === z && Math.abs(time - drawnAt) < FADE_STEP;
      map.set(x, z, 1 / PRESS_SPAN, 1);
      if (same) return;
      upload();
      list();
      settings();
      u.uCorner.value.set(x, z);
      u.uTime.value = drawnAt = time;
      drawnVersion = strips.version;
      geo.setDrawRange(0, run.pieces * 6);
      draw(target);
      cost.draws = 1; cost.tris = run.pieces * 2;
    },
    /** Adds this frame's drawing to three.js's counters, which the picture's own passes start from nothing: call it after they're done. */
    count() {
      renderer.info.render.calls += cost.draws;
      renderer.info.render.triangles += cost.tris;
    },
    /** For the checks: what the last frame cost, the map and where its middle is, the pieces, and what's left at an age. */
    cost, press, at: middle, strips, get target() { return target; }, able,
    left: (/** @type {number} */ age) => [grooveLeft(age), bermLeft(age, C)],
    dispose() {
      renderer.domElement.removeEventListener('webglcontextrestored', onBack);
      rest();
      press.uPress.value = null;
      target?.dispose(); target = null;
      geo.dispose(); material.dispose();
    },
  };
}

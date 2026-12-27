// Soft contact shadows where trees, rocks and buildings meet the snow, so
// they stand in it rather than on it. Each is a soft patch bent to the snow's
// own height (patches.js) that multiplies the colour already there by a shade
// blue, so it looks right in the sun and in the shade alike and is never a
// flat grey. Only things near the camera have one, and they fade out with
// distance. One draw call.
import * as THREE from 'three';
import { treeHeight } from '../../world/mountain/masks.js';
import { BOULDER, CRAG, OLD_STONE, STONE, STONES } from '../../world/mountain/dressing/shapes.js';
import { rockGeometry, stoneGeometry } from '../rocks.js';
import { DISC, RIM, discIndex, discPatch, rimIndex, rimPatch, stoneOutline, wallsOutline } from './patches.js';

/** @typedef {typeof import('../../config/tuning.js').tuning} Tuning */
/** @typedef {import('./patches.js').Patch} Patch */
/**
 * What it needs from the mountain.
 * @typedef {object} World
 * @property {{ heightAt: (x: number, z: number) => number }} shape
 * @property {import('../../world/mountain/masks.js').TreeSet} trees
 * @property {import('../../world/mountain/props.js').SpotSet} [rocks]
 * @property {import('../../world/mountain/props.js').SpotSet} [lodges]
 */

/** Most trees with a patch at once (24 triangles each), and most rocks and buildings (72 each): 12,000 triangles at the very most. */
const TREES = 260, RIMS = 80;
/** The camera moves this far before the patches are picked again, metres. */
const REFRESH = 5;
/** A building of size 1: half its width and depth, metres. */
const LODGE = [6.2, 4.7];

const vertexShader = /* glsl */ `
  attribute vec4 aShape; varying vec4 vShape; varying float vFar;
  void main() {
    vShape = aShape;
    vec4 p = viewMatrix * vec4(position, 1.0);
    vFar = length(p.xyz);
    // Moved towards the camera, which doesn't change where it is on the screen: small bumps in the drawn snow then can't cut into it.
    p.xyz *= 1.0 - min(0.2, (0.1 + 0.005 * vFar) / vFar);
    gl_Position = projectionMatrix * p;
  }`;
const fragmentShader = /* glsl */ `
  uniform vec3 uColor; uniform float uStrength, uWell; uniform vec2 uFade;
  varying vec4 vShape; varying float vFar;
  void main() {
    float f = 1.0 - clamp((length(vShape.xy) - vShape.z) / (1.0 - vShape.z), 0.0, 1.0);
    // Tight and dark right at the edge, and a wide, faint hollow round it.
    float soft = f * f * (3.0 - 2.0 * f), a = mix(soft * soft * soft, soft, uWell);
    a *= vShape.w * uStrength * (1.0 - smoothstep(uFade.x, uFade.y, vFar));
    if (a < 0.004) discard;
    gl_FragColor = vec4(mix(vec3(1.0), uColor, a), 1.0);
  }`;

/**
 * @param {object} o
 * @param {THREE.Scene} o.scene
 * @param {Tuning} o.tuning read live
 * @param {World} o.world
 */
export function createContactShadows(o) {
  const G = o.tuning.grounding, { trees, rocks, lodges } = o.world, heightAt = o.world.shape.heightAt;
  const houses = lodges?.count ?? 0, corners = TREES * DISC.corners + RIMS * RIM.corners;
  const at = new THREE.BufferAttribute(new Float32Array(corners * 3), 3), shape = new THREE.BufferAttribute(new Float32Array(corners * 4), 4);
  const index = new THREE.BufferAttribute(new Uint16Array((TREES * DISC.triangles + RIMS * RIM.triangles) * 3), 1), parts = [at, shape, index];
  for (const a of parts) a.setUsage(THREE.DynamicDrawUsage);
  const disc = discIndex(), rim = rimIndex();
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', at);
  geo.setAttribute('aShape', shape);
  geo.setIndex(index);
  geo.setDrawRange(0, 3); // something to draw while shaders are made ready, even with the switch off
  const u = { uColor: { value: new THREE.Color() }, uStrength: { value: 1 }, uWell: { value: 0 }, uFade: { value: new THREE.Vector2(1, 2) } };
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    vertexShader, fragmentShader, uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    // The picture × this colour; how solid the picture is there stays the same (the sunbeams read that).
    blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 2; // after the snow and the sky, before the spray and falling snow
  mesh.visible = false;
  o.scene.add(mesh);

  /** Patches made so far, by thing: trees 0, 1, 2…, rocks -1, -2, -3… @type {Map<number, Patch>} */ const made = new Map();
  /** @type {number[]} */ const list = [];
  /** What's near: number, and distance squared; then what has a patch. @type {{ id: number, d: number }[]} */ let near = [];
  /** @type {Patch[]} */ let walls = [];
  /** Corners of each kind of stone's triangles. @type {ArrayLike<number>[]} */ let stones = [];
  const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), tilt = new THREE.Quaternion(), s = new THREE.Vector3(), up = new THREE.Vector3(), y1 = new THREE.Vector3(0, 1, 0);
  let key = '', lastX = Infinity, lastZ = Infinity;

  /** @param {number} id @returns {Patch} */
  function make(id) {
    if (id >= 0) {
      const d = trees.data, tall = treeHeight(d[id * 4 + 3], o.tuning.mountain), big = Math.min(1.15, Math.max(0.4, tall / 9)), r = G.tree * big;
      return discPatch(heightAt, d[id * 4], d[id * 4 + 1], r, Math.min(0.5, (tall * o.tuning.lookTrees.trunkWidth) / r), 0.65 + 0.35 * Math.min(1, big));
    }
    // A stone, standing just as props-mesh.js stands it.
    const t = -1 - id, R = /** @type {NonNullable<World['rocks']>} */ (rocks), [x, z, y, size, yaw] = R.data.subarray(t * 5, t * 5 + 5), kind = R.kinds?.[t] ?? OLD_STONE, old = kind === OLD_STONE;
    p.set(x, y - (old ? 0.25 * size : 0), z);
    q.setFromAxisAngle(y1, yaw);
    if (!old && R.tilts) q.premultiply(tilt.setFromUnitVectors(y1, up.fromArray(R.tilts, t * 3)));
    if (old) s.set(size, size * 0.8, size * 1.1); else s.setScalar(size);
    const g = heightAt(x, z), gx = (heightAt(x + size, z) - heightAt(x - size, z)) / (2 * size), gz = (heightAt(x, z + size) - heightAt(x, z - size)) / (2 * size);
    return rimPatch(heightAt, x, z, stoneOutline(stones[kind], m.compose(p, q, s).elements, x, g, z, gx, gz), Math.min(1.6, G.rock * (0.4 + 0.6 * size)), Math.min(1, 0.55 + 0.3 * size));
  }

  /** Everything near (x, z), the nearest first. @param {number} x @param {number} z */
  function pick(x, z) {
    const r = G.fadeTo + REFRESH, r2 = r * r;
    near = [];
    const look = (/** @type {{ data: Float32Array, near: (x: number, z: number, r: number, out: number[]) => number[] } | undefined} */ set, /** @type {number} */ step, /** @type {(t: number) => number} */ id) => {
      if (!set) return;
      for (const t of set.near(x, z, r, list)) {
        const d = (set.data[t * step] - x) ** 2 + (set.data[t * step + 1] - z) ** 2;
        if (d < r2) near.push({ id: id(t), d });
      }
    };
    look(trees, 4, (t) => t);
    look(rocks, 5, (t) => -1 - t);
    near.sort((a, b) => a.d - b.d);
    let corner = 0, n = 0, rims = 0, discs = 0;
    const put = (/** @type {Patch} */ patch, /** @type {number[]} */ order) => {
      at.array.set(patch.at, corner * 3);
      shape.array.set(patch.shape, corner * 4);
      for (const k of order) index.array[n++] = corner + k;
      corner += patch.at.length / 3;
    };
    for (const w of walls) { put(w, rim); rims++; }
    near = near.filter(({ id }) => {
      if (id < 0 ? rims++ >= RIMS : discs++ >= TREES) return false;
      let one = made.get(id);
      if (!one) { one = make(id); made.set(id, one); }
      put(one, id < 0 ? rim : disc);
      return true;
    });
    geo.setDrawRange(0, n);
    for (const a of parts) { a.clearUpdateRanges(); a.addUpdateRange(0, a === index ? n : corner * a.itemSize); a.needsUpdate = true; }
  }

  const contact = {
    /** Each drawn frame, after the world's own update. @param {THREE.Camera} camera @param {boolean} on the "Contact shadows" switch */
    update(camera, on) {
      mesh.visible = on;
      if (!on) return;
      u.uColor.value.set(G.color);
      u.uStrength.value = G.strength;
      u.uWell.value = G.well;
      u.uFade.value.set(G.fadeFrom, Math.max(G.fadeFrom + 1, G.fadeTo));
      const L = o.tuning.lookTrees, k = [G.tree, G.rock, G.building, G.fadeTo, L.trunkWidth, L.rough, o.tuning.mountain.treeHeight].join();
      if (k !== key) { // the first time, or a slider moved
        key = k;
        made.clear();
        lastX = Infinity;
        stones = [rockGeometry(L), ...[BOULDER, CRAG, STONE].map((kind) => stoneGeometry(L, kind, STONES[kind]))].map((g) => g.getAttribute('position').array);
        walls = Array.from({ length: houses }, (_, i) => {
          const [x, z, , size, yaw] = /** @type {NonNullable<World['lodges']>} */ (lodges).data.subarray(i * 5, i * 5 + 5);
          return rimPatch(heightAt, x, z, wallsOutline(LODGE[0] * size, LODGE[1] * size, yaw), G.building * Math.sqrt(size), 1);
        });
      }
      const { x, z } = camera.position;
      if (Math.hypot(x - lastX, z - lastZ) < REFRESH) return;
      lastX = x; lastZ = z;
      pick(x, z);
    },
    /** What's drawn now: ids (trees 0, 1, 2…, rocks -1, -2, -3…). For scripts/graphics/grounding.mjs. */
    get shown() { return near.map((n) => n.id); },
    /** Its patch. @param {number} id */
    patch: (id) => made.get(id) ?? null,
  };
  mesh.userData.contact = contact;
  return contact;
}

// The mountain's ground as geometry clipmaps: nested rings of the same flat
// grids round the point the camera looks at, raised by a height texture in
// the vertex shader. Fine snow by the skis, big triangles in the distance, and
// every change between them blended so it can't be seen.
//
//   rings.js      where the rings go and how they join up (pure maths)
//   heights.js    the numbers in the textures, from the physics' own heights
//   ring-glsl.js  the shader side
//   support.js    whether this phone can do it
//
// Every ring is cut into blocks and all the blocks are one draw call: one
// small flat grid, drawn many times (instancing) with its place, size and
// ring. Blocks off the screen are left out each frame.
//
// Texture formats, and why:
// - Heights are R32F (32-bit floats) read point by point (texelFetch) in the
//   vertex shader. WebGL 2 promises that everywhere, with at least 16 textures
//   in the vertex shader; only *smoothing* 32-bit floats is an optional extra
//   (OES_texture_float_linear), so nothing here needs it. 16-bit floats are
//   out: at 280 m up their steps are 25 cm.
// - Slopes, tint and direction are 16-bit floats (RG16F, RGBA16F), which
//   WebGL 2 promises to read smoothly. 8 bits would show bands on smooth snow
//   under the low sun. Their smaller copies are made here, because letting the
//   graphics chip do it needs another extension.
// If the phone can't do this after all (support.js), createClipmap returns
// null and the old chunks draw the ground.
import * as THREE from 'three';
import { canDrawClipmap } from './support.js';
import { createHeights, NEAR_LEVELS, NEAR_SIZE, TEXEL, toHalf } from './heights.js';
import { BLOCK, cellOf, morphStart, placeRings, ringBlocks, ringCount, surfaceHeight } from './rings.js';

/**
 * @param {object} o
 * @param {import('three').Group} o.group what to add the meshes to
 * @param {import('../mountain/heightfield.js').Heightfield} o.hf the ground, without the jumps (they have their own mesh)
 * @param {(x: number, z: number) => number} o.heightAt the ground the skis ride on: `hf` plus the jumps
 * @param {(i: number, j: number, out: import('three').Color) => import('../mountain/terrain-mesh.js').Surface} o.surfaceAt colour, groomed or rocky, and direction at a point of hf's 4 m grid
 * @param {ReturnType<typeof import('../../look/snow.js').createSnowSurface>} o.snow the snow's materials
 * @param {typeof import('../../config/tuning.js').tuning} o.tuning
 * @returns {Clipmap | null}
 */
export function createClipmap(o) {
  const { hf } = o, T = o.tuning.clipmap;
  const width = hf.xMax - hf.xMin, depth = hf.zMax - hf.zMin;
  if (!canDrawClipmap(width + 1, depth + 1)) return null;
  /** @type {ReturnType<typeof createHeights>} */ let H;
  try { H = createHeights(hf); } catch { return null; } // no room for them

  const texture = (/** @type {THREE.TypedArray} */ data, /** @type {number} */ w, /** @type {number} */ h, /** @type {THREE.PixelFormat} */ format, /** @type {THREE.TextureDataType} */ type) => {
    const t = new THREE.DataTexture(data, w, h, format, type);
    t.minFilter = t.magFilter = type === THREE.FloatType ? THREE.NearestFilter : THREE.LinearFilter;
    return t;
  };
  const heights = texture(H.map, H.nx, H.nz, THREE.RedFormat, THREE.FloatType);
  const near = H.near.map((w) => texture(w.data, NEAR_SIZE, NEAR_SIZE, THREE.RedFormat, THREE.FloatType));
  const slopes = texture(H.slopes[0].data, H.nx, H.nz, THREE.RGFormat, THREE.HalfFloatType);
  slopes.mipmaps = H.slopes;
  slopes.minFilter = THREE.LinearMipmapLinearFilter;
  slopes.anisotropy = 4;
  const tintData = new Float32Array(hf.nx * hf.nz * 4), dirData = new Float32Array(hf.nx * hf.nz * 2);
  const tint = texture(new Uint16Array(tintData.length), hf.nx, hf.nz, THREE.RGBAFormat, THREE.HalfFloatType);
  const dir = texture(new Uint16Array(dirData.length), hf.nx, hf.nz, THREE.RGFormat, THREE.HalfFloatType);

  const centre = new THREE.Vector3();
  const uniforms = {
    uHeights: { value: heights }, uNear: { value: near }, uSlopes: { value: slopes }, uTint: { value: tint }, uRunDir: { value: dir },
    uMap: { value: new THREE.Vector4(hf.xMin, hf.zMin, width, depth) }, uCentre: { value: centre },
    uBeyond: { value: 0 }, uTintCell: { value: hf.cell },
  };

  // One block of flat grid; the shader raises it. Spare rows fold away.
  const geo = new THREE.InstancedBufferGeometry();
  const P = BLOCK + 1, pos = new Float32Array(P * P * 3), up = new Float32Array(P * P * 3), index = new Uint16Array(BLOCK * BLOCK * 6);
  for (let j = 0, k = 0; j < P; j++) for (let i = 0; i < P; i++, k += 3) { pos[k] = i; pos[k + 2] = j; up[k + 1] = 1; }
  for (let j = 0, n = 0; j < BLOCK; j++) for (let i = 0; i < BLOCK; i++, n += 6) {
    const a = j * P + i; // cut from the +x corner to the +z corner, like the chunks
    index.set([a, a + P, a + 1, a + 1, a + P, a + P + 1], n);
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(up, 3));
  geo.setIndex(new THREE.BufferAttribute(index, 1));

  /** @type {import('./rings.js').Ring[]} */
  const rings = Array.from({ length: ringCount(width, depth, T.beyond) }, () => ({ lx: 0, lz: 0 }));
  const MAX = rings.length * 80;
  const blockAttr = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4), ringAttr = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
  blockAttr.setUsage(THREE.DynamicDrawUsage); ringAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aBlock', blockAttr);
  geo.setAttribute('aRing', ringAttr);
  geo.instanceCount = 0;
  const mesh = new THREE.Mesh(geo, o.snow.clipmap(uniforms));
  mesh.name = 'clipmap';
  mesh.receiveShadow = true;
  mesh.frustumCulled = false; // done per block, below
  mesh.visible = false;
  o.group.add(mesh);

  /** The jumps' own mesh, once it's made (mountain/jumps-mesh.js). */
  const jumps = () => o.snow.jumps.mesh;
  let ready = false, on = false, count = 0, tried = 0;

  /** Works out everything the textures hold (about 0.1 s), the first time the rings are shown. */
  function build() {
    ready = true;
    const j = jumps();
    H.fill(j?.spots ?? [], (x, z) => o.heightAt(x, z) - hf.heightAt(x, z));
    const color = new THREE.Color();
    for (let n = 0, z = 0; z < hf.nz; z++) for (let x = 0; x < hf.nx; x++, n++) {
      const s = o.surfaceAt(x, z, color);
      tintData[n * 4] = color.r; tintData[n * 4 + 1] = color.g; tintData[n * 4 + 2] = color.b; tintData[n * 4 + 3] = s.groom;
      dirData[n * 2] = s.dirX; dirData[n * 2 + 1] = s.dirZ;
    }
    toHalf(tintData, /** @type {Uint16Array} */ (tint.image.data));
    toHalf(dirData, /** @type {Uint16Array} */ (dir.image.data));
    j?.build(hf.heightAt, sampleSlope, sampleSurface);
    for (const t of [heights, slopes, tint, dir]) t.needsUpdate = true;
  }

  const slope = [0, 0];
  /** The slopes the pixel shader reads at a spot: along x, along z (the same array each time). @param {number} x @param {number} z */
  function sampleSlope(x, z) {
    const fx = (x - hf.xMin) / TEXEL, fz = (z - hf.zMin) / TEXEL, i = Math.floor(fx), k = Math.floor(fz), u = fx - i, v = fz - k;
    for (let c = 0; c < 2; c++) {
      const at = (/** @type {number} */ p) => THREE.DataUtils.fromHalfFloat(H.slopes[0].data[p * 2 + c]), p = k * H.nx + i;
      slope[c] = (at(p) * (1 - u) + at(p + 1) * u) * (1 - v) + (at(p + H.nx) * (1 - u) + at(p + H.nx + 1) * u) * v;
    }
    return slope;
  }

  /** The tint, grooming and direction the pixel shader reads at a spot: r, g, b, groom, x, z. @param {number} x @param {number} z @param {number[]} out */
  function sampleSurface(x, z, out) {
    const fx = Math.min(hf.nx - 1, Math.max(0, (x - hf.xMin) / hf.cell)), fz = Math.min(hf.nz - 1, Math.max(0, (z - hf.zMin) / hf.cell));
    const i = Math.min(hf.nx - 2, Math.floor(fx)), k = Math.min(hf.nz - 2, Math.floor(fz)), u = fx - i, v = fz - k;
    const mix = (/** @type {Float32Array} */ a, /** @type {number} */ size, /** @type {number} */ c) => {
      const p = (k * hf.nx + i) * size + c, q = p + hf.nx * size;
      return (a[p] * (1 - u) + a[p + size] * u) * (1 - v) + (a[q] * (1 - u) + a[q + size] * u) * v;
    };
    for (let c = 0; c < 4; c++) out[c] = mix(tintData, 4, c);
    out[4] = mix(dirData, 2, 0); out[5] = mix(dirData, 2, 1);
  }

  const forward = new THREE.Vector3(), matrix = new THREE.Matrix4(), frustum = new THREE.Frustum(), box = new THREE.Box3();
  const range = { low: 0, high: 0 };

  /**
   * The rings' middle: where the camera's line of sight meets the snow, but
   * not far ahead, so the skier stays in the finest ring when the view runs
   * to the horizon. Found by stepping (not by searching along the ray), so it
   * glides along smoothly even as the view passes over a ridge.
   * @param {THREE.PerspectiveCamera} camera
   */
  function findCentre(camera) {
    const { x, y, z } = camera.position;
    camera.getWorldDirection(forward);
    const flat = Math.hypot(forward.x, forward.z) || 1e-9, dx = forward.x / flat, dz = forward.z / flat;
    const most = T.ahead + T.aheadPerMetre * Math.max(0, y - hf.heightAt(x, z)), drop = Math.max(1e-3, -forward.y / flat);
    let d = 0;
    for (let i = 0; i < 4; i++) d = Math.min(most, Math.max(0, y - hf.heightAt(x + dx * d, z + dz * d)) / drop);
    centre.set(x + dx * d - hf.xMin, z + dz * d - hf.zMin, morphStart(T.blend));
  }

  let level = 0;
  /** Adds a block to draw if it's on the screen. @type {(gx: number, gz: number, w: number, d: number) => void} */
  const addBlock = (gx, gz, w, d) => {
    const s = cellOf(level), x0 = gx * s, z0 = gz * s, x1 = (gx + w) * s, z1 = (gz + d) * s;
    tried++;
    // How far past the map's edge it is, at the nearest and the furthest.
    const px = Math.max(0, -x1, x0 - width), pz = Math.max(0, -z1, z0 - depth);
    if (px * px + pz * pz > T.beyond * T.beyond || count >= MAX) return;
    const qx = Math.max(0, -x0, x1 - width), qz = Math.max(0, -z0, z1 - depth);
    H.rangeIn(x0 - s, z0 - s, x1 + s, z1 + s, range); // blending looks one cell further
    box.min.set(x0 + hf.xMin, range.low - (qx * qx + qz * qz) * T.beyondFall, z0 + hf.zMin);
    box.max.set(x1 + hf.xMin, range.high, z1 + hf.zMin);
    if (!frustum.intersectsBox(box)) return;
    const k = count++ * 4, b = blockAttr.array, r = ringAttr.array;
    b[k] = gx; b[k + 1] = gz; b[k + 2] = w; b[k + 3] = d;
    r[k] = level; r[k + 1] = rings[level].lx; r[k + 2] = rings[level].lz; r[k + 3] = level === rings.length - 1 ? 1 : 0;
  };

  return {
    setVisible(v) {
      if (v === on) return;
      on = v;
      if (on && !ready) build();
      mesh.visible = on;
      jumps()?.show(on);
    },
    update(camera) {
      if (!on) return;
      camera.updateMatrixWorld();
      findCentre(camera);
      uniforms.uBeyond.value = T.beyondFall;
      placeRings(centre.x, centre.y, rings);
      for (let i = 0; i < NEAR_LEVELS; i++) if (H.moveWindow(i, rings[i])) near[i].needsUpdate = true;
      frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      count = tried = 0;
      for (level = 0; level < rings.length; level++) ringBlocks(rings, level, addBlock);
      geo.instanceCount = count;
      for (const a of [blockAttr, ringAttr]) {
        a.clearUpdateRanges();
        a.addUpdateRange(0, count * 4);
        a.needsUpdate = true;
      }
      jumps()?.update(camera, frustum);
    },
    drawnHeightAt(x, z) {
      const mx = x - hf.xMin, mz = z - hf.zMin;
      const past = (/** @type {number} */ v, /** @type {number} */ size) => Math.max(0, -v, v - size);
      const read = (/** @type {number} */ l, /** @type {number} */ gx, /** @type {number} */ gz) => {
        const s = cellOf(l), ax = past(gx * s, width), az = past(gz * s, depth);
        return H.read(l, gx, gz) - (ax * ax + az * az) * T.beyondFall;
      };
      const ground = surfaceHeight(read, rings, mx, mz, centre.x, centre.y, centre.z);
      return Math.max(ground, jumps()?.drawnHeightAt(x, z) ?? -Infinity);
    },
    get info() { return `rings ${rings.length}, blocks ${count}/${tried}`; },
  };
}

/**
 * @typedef {object} Clipmap
 * @property {(on: boolean) => void} setVisible
 * @property {(camera: import('three').PerspectiveCamera) => void} update each drawn frame, after the camera has moved
 * @property {(x: number, z: number) => number} drawnHeightAt the height actually drawn there now, worked out the way the vertex shader does (for the checks)
 * @property {string} info for the debug overlay
 */

// Draws the mountain's ground in square chunks. Chunks near the camera use every
// grid point; farther ones skip 2, 4 or 8 at a time, so the whole mountain
// stays within the triangle budget. Each chunk has a skirt hanging down from
// its edges, which hides gaps where a fine chunk meets a coarse one.
import * as THREE from 'three';

/** @typedef {import('./heightfield.js').Heightfield} Heightfield */

/**
 * What the snow material needs to know about a spot, besides its colour.
 * @typedef {object} Surface
 * @property {number} groom 1 = groomed, 0 = wild snow, down to −1 = bare rock
 * @property {number} dirX the run's direction there (the corduroy's lines follow it)
 * @property {number} dirZ
 */

/**
 * @typedef {object} ChunkOptions
 * @property {number} chunkCells grid cells along each chunk side
 * @property {number[]} lodDistances metres: closer than [0] = full detail, [1] = half, [2] = quarter, else eighth
 * @property {number} skirt metres the edge skirts hang down
 */

/**
 * @param {THREE.Group} group
 * @param {Heightfield} hf
 * @param {(i: number, j: number, out: THREE.Color) => Surface} surfaceAt the ground at a grid point; `out` gets its colour
 * @param {ChunkOptions} o
 * @param {THREE.Material} material the snow's (look/snow.js)
 */
export function createTerrainMesh(group, hf, surfaceAt, o, material) {
  const C = o.chunkCells;
  const ci = Math.ceil((hf.nx - 1) / C), cj = Math.ceil((hf.nz - 1) / C);
  /** @type {{ mesh: THREE.Mesh | null, lod: number, cx: number, cz: number, i0: number, j0: number }[]} */
  const chunks = [];
  for (let b = 0; b < cj; b++) {
    for (let a = 0; a < ci; a++) {
      const i0 = a * C, j0 = b * C;
      const i1 = Math.min(hf.nx - 1, i0 + C), j1 = Math.min(hf.nz - 1, j0 + C);
      chunks.push({
        mesh: null, lod: -1, i0, j0,
        cx: hf.xMin + ((i0 + i1) / 2) * hf.cell, cz: hf.zMin + ((j0 + j1) / 2) * hf.cell,
      });
    }
  }
  const color = new THREE.Color();

  /**
   * Builds one chunk at a level of detail (step = grid points skipped).
   * @param {number} i0 @param {number} j0 @param {number} step
   */
  function build(i0, j0, step) {
    const i1 = Math.min(hf.nx - 1, i0 + C), j1 = Math.min(hf.nz - 1, j0 + C);
    const cols = Math.ceil((i1 - i0) / step) + 1, rows = Math.ceil((j1 - j0) / step) + 1;
    // One extra ring all round for the skirt.
    const W = cols + 2, H = rows + 2;
    const pos = new Float32Array(W * H * 3), nor = new Float32Array(W * H * 3), col = new Float32Array(W * H * 3);
    const groom = new Float32Array(W * H * 3);
    for (let r = 0; r < H; r++) {
      const rr = Math.max(0, Math.min(rows - 1, r - 1));
      const j = Math.min(j1, j0 + rr * step);
      for (let c = 0; c < W; c++) {
        const cc = Math.max(0, Math.min(cols - 1, c - 1));
        const i = Math.min(i1, i0 + cc * step);
        const k = (r * W + c) * 3;
        const edge = r === 0 || c === 0 || r === H - 1 || c === W - 1;
        pos[k] = hf.xMin + i * hf.cell;
        pos[k + 1] = hf.sample(i, j) - (edge ? o.skirt : 0);
        pos[k + 2] = hf.zMin + j * hf.cell;
        const s = Math.max(1, step);
        const dx = (hf.sample(i + s, j) - hf.sample(i - s, j)) / (2 * s * hf.cell);
        const dz = (hf.sample(i, j + s) - hf.sample(i, j - s)) / (2 * s * hf.cell);
        const len = Math.hypot(dx, 1, dz);
        nor[k] = -dx / len; nor[k + 1] = 1 / len; nor[k + 2] = -dz / len;
        const on = surfaceAt(i, j, color);
        groom[k] = on.groom; groom[k + 1] = on.dirX; groom[k + 2] = on.dirZ;
        col[k] = color.r; col[k + 1] = color.g; col[k + 2] = color.b;
      }
    }
    const index = new Uint32Array((W - 1) * (H - 1) * 6);
    let n = 0;
    for (let r = 0; r < H - 1; r++) {
      for (let c = 0; c < W - 1; c++) {
        const a = r * W + c, b = a + 1, d = a + W, e = d + 1;
        index[n++] = a; index[n++] = d; index[n++] = b;
        index[n++] = b; index[n++] = d; index[n++] = e;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('groom', new THREE.BufferAttribute(groom, 3));
    geo.setIndex(new THREE.BufferAttribute(index, 1));
    geo.computeBoundingSphere();
    return geo;
  }

  /** @param {number} d metres from the focus */
  function lodFor(d) {
    const L = o.lodDistances;
    return d < L[0] ? 1 : d < L[1] ? 2 : d < L[2] ? 4 : 8;
  }

  return {
    /**
     * Picks each chunk's detail from its distance to (x, z) and rebuilds the
     * ones that changed. Builds at most `budget` chunks per call so a big jump
     * never freezes a frame for long (except the first call).
     * @param {number} x @param {number} z @param {number} [budget]
     */
    update(x, z, budget = Infinity) {
      let built = 0;
      // Nearest first, so the ground under the skier is always ready.
      const order = chunks.map((ch) => ({ ch, d: Math.max(0, Math.hypot(ch.cx - x, ch.cz - z) - (C * hf.cell) / 2) }))
        .sort((p, q) => p.d - q.d);
      for (const { ch, d } of order) {
        const lod = lodFor(d);
        if (lod === ch.lod) continue;
        if (built >= budget && ch.mesh) continue;
        const geo = build(ch.i0, ch.j0, lod);
        if (ch.mesh) {
          ch.mesh.geometry.dispose();
          ch.mesh.geometry = geo;
        } else {
          ch.mesh = new THREE.Mesh(geo, material);
          ch.mesh.receiveShadow = true;
          group.add(ch.mesh);
        }
        ch.lod = lod;
        built++;
      }
    },
    /** Rebuilds every chunk's colours (e.g. after the run tint changes). */
    refresh() { for (const ch of chunks) ch.lod = -1; },
    get chunkCount() { return chunks.length; },
  };
}

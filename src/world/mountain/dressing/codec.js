// Packs the dressing into short text for dressing/saved.js, and unpacks it.
// Only places and looks are saved, never heights: those always come from the
// ground the game is using.
import { fromBase64, groundKey, toBase64 } from '../terrain-data.js';

/**
 * Everything the bake planted.
 * @typedef {object} Planting
 * @property {{ x: number, z: number, size: number, yaw: number, lean: number, wide: number, kind: number }[]} trees yaw in radians, lean 0 to 1, wide = × the usual width
 * @property {{ x: number, z: number, size: number, yaw: number, kind: number }[]} rocks
 * @property {{ x: number, z: number, size: number, yaw: number }[]} scrub
 * @property {Uint8Array} dense 1 = forest floor, for each point of the ground's 4 m grid (0 on protected ground)
 */

/**
 * What dressing/saved.js holds.
 * @typedef {object} SavedDressing
 * @property {string} key matches dressingKey() for the mountain it was made for
 * @property {number} seed
 * @property {{ size: number, nx: number, nz: number, names: string[], map: string }} tiles what the tiles became, one digit each, row by row from the ground's corner
 * @property {string} trees 8 bytes each, base64
 * @property {string} rocks 7 bytes each, base64
 * @property {string} scrub 6 bytes each, base64
 * @property {string} dense one bit for each ground point, base64
 * @property {{ name: string, theme: string, from: string, points: number[] }[]} lines the off-run lines it was dressed around: x, z pairs
 * @property {{ x: number, z: number, dx: number, dz: number, run: number, land: number }[]} kickers natural lips: where, which way, metres of run-in and of flight and landing kept clear
 */

/** Places are saved to this many metres. */
const PLACE = 0.05, SIZE = 0.02, TURN = (Math.PI * 2) / 256;

/**
 * A short code for the layout, the ground settings and the baked terrain.
 * @param {import('../layout.js').Layout} L
 * @param {typeof import('../../../config/tuning.js').tuning.mountain} T
 * @param {import('../terrain-data.js').BakedTerrain | null} terrain
 */
export function dressingKey(L, T, terrain) {
  const text = terrain ? terrain.key + terrain.delta : '';
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return `${groundKey(L, T)}-${(h >>> 0).toString(16).padStart(8, '0')}`;
}

/** @param {number} count @param {number} each bytes @param {(view: DataView, at: number, i: number) => void} write */
function pack(count, each, write) {
  const view = new DataView(new ArrayBuffer(count * each));
  for (let i = 0; i < count; i++) write(view, i * each, i);
  return toBase64(new Uint8Array(view.buffer));
}

/** @template T @param {string} text @param {number} each @param {(view: DataView, at: number) => T} read @returns {T[]} */
function unpack(text, each, read) {
  const bytes = fromBase64(text), view = new DataView(bytes.buffer);
  return Array.from({ length: bytes.length / each }, (_, i) => read(view, i * each));
}

/** @param {{ xMin: number, zMin: number }} corner */
const placer = (corner) => ({
  /** @param {DataView} v @param {number} at @param {{ x: number, z: number, size: number, yaw: number }} o */
  write(v, at, o) {
    v.setUint16(at, Math.round((o.x - corner.xMin) / PLACE), true);
    v.setUint16(at + 2, Math.round((o.z - corner.zMin) / PLACE), true);
    v.setUint8(at + 4, Math.max(1, Math.min(255, Math.round(o.size / SIZE))));
    v.setUint8(at + 5, Math.round(o.yaw / TURN) & 255);
  },
  /** @param {DataView} v @param {number} at */
  read: (v, at) => ({ x: corner.xMin + v.getUint16(at, true) * PLACE, z: corner.zMin + v.getUint16(at + 2, true) * PLACE, size: v.getUint8(at + 4) * SIZE, yaw: v.getUint8(at + 5) * TURN }),
});

/** @param {Planting} p @param {{ xMin: number, zMin: number }} corner the ground's corner */
export function encodePlanting(p, corner) {
  const place = placer(corner);
  return {
    trees: pack(p.trees.length, 8, (v, at, i) => {
      const o = p.trees[i];
      place.write(v, at, o);
      v.setUint8(at + 6, Math.max(0, Math.min(255, Math.round((o.wide - 0.5) * 200))));
      v.setUint8(at + 7, o.kind * 64 + Math.max(0, Math.min(63, Math.round(o.lean * 63))));
    }),
    rocks: pack(p.rocks.length, 7, (v, at, i) => { place.write(v, at, p.rocks[i]); v.setUint8(at + 6, p.rocks[i].kind); }),
    scrub: pack(p.scrub.length, 6, (v, at, i) => place.write(v, at, p.scrub[i])),
    dense: pack(Math.ceil(p.dense.length / 8), 1, (v, at) => {
      let b = 0;
      for (let k = 0; k < 8; k++) if (p.dense[at * 8 + k]) b |= 1 << k;
      v.setUint8(at, b);
    }),
  };
}

/** @param {SavedDressing} s @param {{ xMin: number, zMin: number, nx: number, nz: number }} grid the ground's @returns {Planting} */
export function decodePlanting(s, grid) {
  const place = placer(grid), bits = fromBase64(s.dense), dense = new Uint8Array(grid.nx * grid.nz);
  for (let k = 0; k < dense.length; k++) dense[k] = (bits[k >> 3] >> (k & 7)) & 1;
  return {
    trees: unpack(s.trees, 8, (v, at) => { const b = v.getUint8(at + 7); return { ...place.read(v, at), wide: 0.5 + v.getUint8(at + 6) / 200, kind: b >> 6, lean: (b & 63) / 63 }; }),
    rocks: unpack(s.rocks, 7, (v, at) => ({ ...place.read(v, at), kind: v.getUint8(at + 6) })),
    scrub: unpack(s.scrub, 6, (v, at) => place.read(v, at)),
    dense,
  };
}

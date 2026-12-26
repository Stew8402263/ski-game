// The baked terrain maps: what erosion and snowfall did to the mountain,
// worked out ahead of time by `node scripts/bake/terrain.mjs` and saved as
// text in baked/terrain.js (so the game, the tests and the scripts all load
// it the same way). Nothing is simulated while you play.
//
// The maps are layers on top of the ground sculpted from layout.js:
//   final height = sculpted ground + delta
// `delta` is exactly 0 on and beside the runs (protect.js), so they ski the
// same with or without it. Every map is a grid of nx × nz points, `cell`
// metres apart, row by row from (xMin, zMin), like heightfield.js.

/**
 * @typedef {object} TerrainData
 * @property {import('./heightfield.js').Grid} grid
 * @property {Float32Array} delta metres added to the sculpted ground (rock worn away, soil dropped, snow on top)
 * @property {Float32Array} snow snow depth, metres (0 to 2.55)
 * @property {Float32Array} flow how much water ran over each spot, 0 to 1 (1 = the main stream beds)
 * @property {Float32Array} sediment how much washed-down soil settled there, 0 to 1
 */

/**
 * What baked/terrain.js holds.
 * @typedef {object} BakedTerrain
 * @property {string} key matches groundKey() for the layout it was made from
 * @property {number} seed
 * @property {number} cell
 * @property {number} nx
 * @property {number} nz
 * @property {string} delta base64 of little-endian 16-bit whole numbers, in steps of DELTA_STEP metres
 * @property {string} snow base64 bytes, in centimetres
 * @property {string} flow base64 bytes, 255 = 1
 * @property {string} sediment base64 bytes, 255 = 1
 */

/** Height steps in the saved `delta`, metres (so it can hold ±160 m). */
export const DELTA_STEP = 0.005;

/** The settings in tuning.mountain that change the sculpted ground. */
const GROUND_KEYS = /** @type {const} */ (['gridCell', 'bankPerCurve', 'bankMax', 'drainSlope', 'roughness', 'ridgeHeight', 'ridgeSize', 'treeGap', 'treeBand']);

/**
 * A short code for the layout and ground settings. Baked maps only fit the
 * ground they were made from, so a different code means "bake again".
 * @param {import('./layout.js').Layout} L
 * @param {typeof import('../../config/tuning.js').tuning.mountain} T
 */
export function groundKey(L, T) {
  const text = JSON.stringify([L, GROUND_KEYS.map((k) => T[k])]);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(16).padStart(8, '0');
}

/** @param {Uint8Array} bytes */
export function toBase64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

/** @param {string} text @returns {Uint8Array<ArrayBuffer>} */
export function fromBase64(text) {
  const s = atob(text), out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

/**
 * Packs the maps for baked/terrain.js.
 * @param {TerrainData} d @param {string} key @param {number} seed
 * @returns {BakedTerrain}
 */
export function encodeTerrain(d, key, seed) {
  const n = d.delta.length, bytes = new Uint8Array(n * 2), view = new DataView(bytes.buffer);
  for (let k = 0; k < n; k++) view.setInt16(k * 2, Math.max(-32768, Math.min(32767, Math.round(d.delta[k] / DELTA_STEP))), true);
  const pack = (/** @type {Float32Array} */ a, /** @type {number} */ scale) => toBase64(Uint8Array.from(a, (v) => Math.max(0, Math.min(255, Math.round(v * scale)))));
  return { key, seed, cell: d.grid.cell, nx: d.grid.nx, nz: d.grid.nz, delta: toBase64(bytes), snow: pack(d.snow, 100), flow: pack(d.flow, 255), sediment: pack(d.sediment, 255) };
}

/**
 * Unpacks the baked maps, or null if there are none or they were made for a different layout.
 * @param {BakedTerrain | null} b @param {string} key from groundKey
 * @param {import('./heightfield.js').Grid} ground the sculpted ground's grid (its corner is the maps' corner)
 * @returns {TerrainData | null}
 */
export function decodeTerrain(b, key, ground) {
  if (!b || b.key !== key) return null;
  const bytes = fromBase64(b.delta), view = new DataView(bytes.buffer), n = b.nx * b.nz;
  const delta = new Float32Array(n);
  for (let k = 0; k < n; k++) delta[k] = view.getInt16(k * 2, true) * DELTA_STEP;
  const unpack = (/** @type {string} */ t, /** @type {number} */ scale) => Float32Array.from(fromBase64(t), (v) => v / scale);
  return {
    grid: { cell: b.cell, nx: b.nx, nz: b.nz, xMin: ground.xMin, zMin: ground.zMin },
    delta, snow: unpack(b.snow, 100), flow: unpack(b.flow, 255), sediment: unpack(b.sediment, 255),
  };
}

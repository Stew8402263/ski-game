// Chooses where shafts of light fall: beside the runs and along the off-run
// lines, wherever low sunlight really does slip through a gap between trees.
// Every tree, hill and jump is checked against the sun's direction, and
// nothing is left to chance, so the same mountain and sun always give the
// same shafts. Pure maths, unit tested.
import { hash2, treeHeight } from '../../world/mountain/masks.js';
import { pointAlong } from '../../world/mountain/run-path.js';

/**
 * What it needs to know about the mountain.
 * @typedef {object} SpotWorld
 * @property {{ heightAt: (x: number, z: number) => number, xMin: number, xMax: number, zMin: number, zMax: number }} heightfield
 * @property {import('../../world/mountain/masks.js').TreeSet} trees
 * @property {import('../../world/mountain/run-path.js').RunPath[]} paths
 * @property {import('../../world/mountain/jumps.js').Jump[]} jumps
 * @property {import('../../world/park.js').RailFeature[]} rails
 * @property {(x: number, z: number, r: number) => { x: number, z: number, radius: number, trunk?: number }[]} thingsNear everything solid within r metres
 * @property {{ points: number[] }[]} lines off-run lines: x, z, x, z …
 * @property {{ x: number, z: number, dx: number, dz: number, run: number, land: number }[]} kickers off-run jumps
 */

/**
 * @typedef {object} Shaft
 * @property {number} x where it meets the snow
 * @property {number} y
 * @property {number} z
 * @property {number} width metres
 * @property {number} seed 0 to 1, for its streaks
 */

/** A strip to keep clear: from (x, z) along (dx, dz), from `a` to `b` metres, `w` to each side. @typedef {{ x: number, z: number, dx: number, dz: number, a: number, b: number, w: number }} Strip */

/** Metres either side of a strip that a shaft's own width needs. */
const ROOM = 3;

/** Every jump, landing, rail and cliff, as strips no shaft may cross. @param {SpotWorld} W @returns {Strip[]} */
export function keepClear(W) {
  /** @type {Strip[]} */ const out = [];
  for (const j of W.jumps) out.push({ x: j.x, z: j.z, dx: j.dx, dz: j.dz, a: -j.k.length - 8, b: 50, w: j.k.halfWidth + ROOM });
  for (const k of W.kickers) out.push({ x: k.x, z: k.z, dx: k.dx, dz: k.dz, a: -k.run, b: k.land + 10, w: 5 + ROOM });
  for (const r of W.rails) out.push({ x: r.x, z: 0, dx: 0, dz: -1, a: r.s0 - 8, b: r.s1 + 10, w: r.halfWidth + ROOM + 1 });
  for (const p of W.paths) {
    for (const c of p.def.cliffs || []) {
      const at = pointAlong(p, c.along);
      out.push({ x: at.x, z: at.z, dx: at.dx, dz: at.dz, a: -10, b: c.run + 40, w: at.w });
    }
  }
  return out;
}

/** Whether the ground under a line from (x0, z0) to (x1, z1) stays off every strip. @param {Strip[]} strips @param {number} x0 @param {number} z0 @param {number} x1 @param {number} z1 */
export function staysClear(strips, x0, z0, x1, z1) {
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 2));
  for (const s of strips) {
    for (let i = 0; i <= n; i++) {
      const x = x0 + ((x1 - x0) * i) / n - s.x, z = z0 + ((z1 - z0) * i) / n - s.z;
      const along = x * s.dx + z * s.dz;
      if (along > s.a && along < s.b && Math.abs(x * s.dz - z * s.dx) < s.w) return false;
    }
  }
  return true;
}

/**
 * Whether a shaft keeps away from boulders, buildings and towers, so it's never drawn over one. Trees are fine: light falls between them.
 * @param {SpotWorld} W @param {number} x0 @param {number} z0 @param {number} x1 @param {number} z1
 */
export function missesThings(W, x0, z0, x1, z1) {
  const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, dx = x1 - x0, dz = z1 - z0, l2 = dx * dx + dz * dz || 1;
  for (const o of W.thingsNear(mx, mz, Math.sqrt(l2) / 2 + 5)) {
    if (o.trunk !== o.radius) continue; // a tree: its trunk is slimmer than its branches
    const t = Math.min(1, Math.max(0, ((o.x - x0) * dx + (o.z - z0) * dz) / l2));
    if (Math.hypot(o.x - x0 - t * dx, o.z - z0 - t * dz) < o.radius + 4) return false;
  }
  return true;
}

/** Whether no hill stands between a point and the sun. @param {SpotWorld['heightfield']} hf @param {number} x @param {number} y @param {number} z @param {{ x: number, y: number, z: number }} sun */
export function seesSun(hf, x, y, z, sun) {
  for (let d = 4; d < 900; d += 4 + d * 0.06) {
    const px = x + sun.x * d, pz = z + sun.z * d;
    if (px < hf.xMin || px > hf.xMax || pz < hf.zMin || pz > hf.zMax) return true;
    if (hf.heightAt(px, pz) > y + sun.y * d) return false;
  }
  return true;
}

/**
 * The gap between trees that sunlight comes through to reach a point: its
 * width, or 0 if a tree is in the way or there aren't trees close on both sides.
 * @param {SpotWorld} W @param {{ treeHeight: number, treeHeightCurve: number }} T
 * @param {number} x @param {number} y @param {number} z @param {{ x: number, y: number, z: number }} sun
 * @param {number[]} near scratch
 */
export function gapAt(W, T, x, y, z, sun, near) {
  const flat = Math.hypot(sun.x, sun.z), ux = sun.x / flat, uz = sun.z / flat, rise = sun.y / flat, D = W.trees.data;
  let left = 99, right = 99;
  for (const t of W.trees.near(x + ux * 16, z + uz * 16, 22, near)) {
    const a = D[t * 4] - x, b = D[t * 4 + 1] - z, along = a * ux + b * uz;
    if (along < -1 || along > 36) continue;
    const side = b * ux - a * uz;
    if (side > 8 || side < -8) continue;
    // How wide the tree is where the light passes it: a cone.
    const h = treeHeight(D[t * 4 + 3], T), up = (y + along * rise - D[t * 4 + 2]) / h;
    if (up > 0.95) continue;
    const room = Math.abs(side) - 0.2 * h * (1 - Math.max(0, up));
    if (room < 0.5) return 0;
    if (side > 0) left = Math.min(left, room); else right = Math.min(right, room);
  }
  return left < 7.5 && right < 7.5 ? left + right : 0;
}

/**
 * Every shaft on the mountain.
 * @param {SpotWorld} W
 * @param {{ treeHeight: number, treeHeightCurve: number }} T
 * @param {{ x: number, y: number, z: number }} sun towards it, length 1
 * @param {{ shaftLength: number, shaftWidth: number, shaftSpacing: number }} S
 * @returns {Shaft[]}
 */
export function chooseShafts(W, T, sun, S) {
  /** @type {Shaft[]} */ const out = [];
  if (sun.y < 0.02 || Math.hypot(sun.x, sun.z) < 0.2) return out; // nearly overhead: no slanting light
  const strips = keepClear(W), hf = W.heightfield;
  /** @type {number[]} */ const near = [];
  /** @type {Map<number, Shaft[]>} */ const taken = new Map();
  const G = S.shaftSpacing, key = (/** @type {number} */ i, /** @type {number} */ j) => i * 65536 + j;
  const crowded = (/** @type {number} */ x, /** @type {number} */ z) => {
    const i = Math.floor(x / G), j = Math.floor(z / G);
    for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) for (const s of taken.get(key(a, b)) ?? []) if (Math.hypot(s.x - x, s.z - z) < G) return true;
    return false;
  };
  const consider = (/** @type {number} */ x, /** @type {number} */ z) => {
    if (crowded(x, z)) return;
    const y = hf.heightAt(x, z), gap = gapAt(W, T, x, y + 0.5, z, sun, near);
    if (!gap) return;
    const x1 = x + sun.x * S.shaftLength, z1 = z + sun.z * S.shaftLength;
    if (!staysClear(strips, x, z, x1, z1) || !missesThings(W, x, z, x1, z1) || !seesSun(hf, x, y + 0.5, z, sun)) return;
    const s = { x, y, z, width: Math.min(S.shaftWidth, Math.max(1.4, gap * 0.8)), seed: hash2(Math.round(x * 4), Math.round(z * 4), 77) };
    out.push(s);
    const k = key(Math.floor(x / G), Math.floor(z / G)), l = taken.get(k);
    if (l) l.push(s); else taken.set(k, [s]);
  };
  for (const p of W.paths) {
    for (let s = 12; s < p.length; s += 6) {
      const w = pointAlong(p, s).w;
      for (const off of [-1, 2, 5, 9, -5, -10]) for (const side of [1, -1]) { const at = pointAlong(p, s, side * (w + off)); consider(at.x, at.z); }
    }
  }
  for (const { points: P } of W.lines) {
    for (let i = 0; i + 3 < P.length; i += 2) {
      const dx = P[i + 2] - P[i], dz = P[i + 3] - P[i + 1], l = Math.hypot(dx, dz) || 1;
      for (const off of [4, -4, 8, -8]) consider(P[i] - (dz / l) * off, P[i + 1] + (dx / l) * off);
    }
  }
  return out;
}

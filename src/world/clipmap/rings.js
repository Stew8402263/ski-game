// The clipmap's rings as pure maths, shared by the game, the checks and (line
// for line) the vertex shader in ring-glsl.js.
//
// Ring 0 is a full square of N × N cells round the centre; every ring after it
// has cells twice as big and a hole where the one inside sits. All grid
// numbers are whole cells counted from the map's corner, so a point's place is
// always (cell number × cell size) and two rings agree exactly where they meet.
//
// Each ring's middle is snapped to twice its own cell size, so its points
// always land on the same spots of the ground and never swim. Its outer band
// blends every second point onto the straight line between its neighbours,
// which is exactly how the next, coarser ring draws the same ground. By the
// time a point is at the edge it's fully blended, so rings meet without gaps
// and nothing moves when a ring steps along.

/** Cells across a ring. Must divide by 8. */
export const N = 96;
/** Ring 0's cells, metres. */
export const CELL0 = 0.25;
/** Cells in one drawn block (the biggest piece a ring is cut into, see ringBlocks). */
export const BLOCK = N / 8 + 1;
/** Blending is finished this many cells before the ring's edge: snapping moves the edge by up to 1. */
export const MORPH_MARGIN = 2;

/** @typedef {{ lx: number, lz: number }} Ring its lowest cell numbers; it reaches N cells further */
/** @typedef {(level: number, gx: number, gz: number) => number} HeightOf the height at a ring's grid point */

/** @param {number} level */
export const cellOf = (level) => CELL0 * 2 ** level;

/**
 * How many rings it takes to cover the map and the strip past its edge from anywhere on it.
 * @param {number} width metres @param {number} depth metres @param {number} beyond metres past the edge
 */
export function ringCount(width, depth, beyond) {
  const reach = Math.max(width, depth) + beyond;
  let n = 1;
  while ((N / 2 - 1) * cellOf(n - 1) < reach) n++;
  return n;
}

/**
 * Every ring's place for a centre, snapped.
 * @param {number} cx @param {number} cz metres from the map's corner
 * @param {Ring[]} rings filled in
 */
export function placeRings(cx, cz, rings) {
  rings.forEach((r, level) => {
    const step = 2 * cellOf(level);
    r.lx = 2 * Math.round(cx / step) - N / 2;
    r.lz = 2 * Math.round(cz / step) - N / 2;
  });
}

/**
 * How far a point is blended into the next ring, 0 to 1.
 * @param {number} gx @param {number} gz the point @param {number} level
 * @param {number} cx @param {number} cz the exact (unsnapped) centre, metres from the map's corner
 * @param {number} start cells from the centre where blending starts
 */
export function morphAt(gx, gz, level, cx, cz, start) {
  const s = cellOf(level), d = Math.max(Math.abs(gx * s - cx), Math.abs(gz * s - cz)) / s;
  return Math.min(1, Math.max(0, (d - start) / (N / 2 - MORPH_MARGIN - start)));
}

/** Cells from the centre where blending starts, for a share of the ring (tuning clipmap.blend). @param {number} blend */
export const morphStart = (blend) => (N / 2 - MORPH_MARGIN) * (1 - Math.min(0.45, Math.max(0.02, blend)));

/**
 * The height drawn at a ring's grid point: its own height, or on the way to
 * the middle of the two neighbours the next ring joins with a line there.
 * @param {HeightOf} height @param {number} level @param {number} gx @param {number} gz
 * @param {number} m from morphAt (0 on the last ring)
 */
export function vertexHeight(height, level, gx, gz, m) {
  const h = height(level, gx, gz), ox = gx & 1, oz = gz & 1;
  if (m <= 0 || !(ox || oz)) return h;
  return h + (0.5 * (height(level, gx + ox, gz - oz) + height(level, gx - ox, gz + oz)) - h) * m;
}

/**
 * Where a point on a ring's outer edge is drawn. Every second one slides
 * onto its neighbour, so both rings have exactly the same points along the
 * edge. The way it slides follows the triangles, so the surface stays the same.
 * @param {number} gx @param {number} gz @param {Ring} r @param {{ x: number, z: number }} out
 */
export function edgePoint(gx, gz, r, out) {
  out.x = gx; out.z = gz;
  if (gx & 1) out.x += gz === r.lz ? 1 : gz === r.lz + N ? -1 : 0;
  if (gz & 1) out.z += gx === r.lx ? 1 : gx === r.lx + N ? -1 : 0;
  return out;
}

/**
 * Which ring draws a spot, or -1 past the last one.
 * @param {Ring[]} rings @param {number} x @param {number} z metres from the map's corner
 */
export function ringAt(rings, x, z) {
  return rings.findIndex((r, level) => {
    const s = cellOf(level), gx = x / s - r.lx, gz = z / s - r.lz;
    return gx >= 0 && gz >= 0 && gx < N && gz < N;
  });
}

/**
 * The height of the drawn triangles at a spot. Cells are cut from their
 * (+x) corner to their (+z) corner, like the old chunks.
 * @param {HeightOf} height @param {Ring[]} rings @param {number} x @param {number} z metres from the map's corner
 * @param {number} cx @param {number} cz the exact centre @param {number} start see morphAt
 */
export function surfaceHeight(height, rings, x, z, cx, cz, start) {
  const level = ringAt(rings, x, z);
  if (level < 0) return NaN;
  const s = cellOf(level), gx = Math.floor(x / s), gz = Math.floor(z / s), u = x / s - gx, v = z / s - gz;
  const at = (/** @type {number} */ i, /** @type {number} */ j) =>
    vertexHeight(height, level, i, j, level === rings.length - 1 ? 0 : morphAt(i, j, level, cx, cz, start));
  const b = at(gx + 1, gz), d = at(gx, gz + 1);
  if (u + v < 1) return at(gx, gz) * (1 - u - v) + b * u + d * v;
  return at(gx + 1, gz + 1) * (u + v - 1) + b * (1 - v) + d * (1 - u);
}

/**
 * Cuts a ring into blocks of at most BLOCK × BLOCK cells: ring 0 whole, the
 * others round the hole that the ring inside them fills. The hole can sit
 * one cell off the middle, so the strips round it differ by a cell or two.
 * @param {Ring[]} rings @param {number} level
 * @param {(gx: number, gz: number, w: number, d: number) => void} add
 */
export function ringBlocks(rings, level, add) {
  const { lx, lz } = rings[level], hx = lx + N, hz = lz + N;
  if (level === 0) { cut(lx, lz, hx, hz, add); return; }
  const inner = rings[level - 1], ax = inner.lx / 2, az = inner.lz / 2, bx = ax + N / 2, bz = az + N / 2;
  cut(lx, lz, hx, az, add);
  cut(lx, bz, hx, hz, add);
  cut(lx, az, ax, bz, add);
  cut(bx, az, hx, bz, add);
}

/** @param {number} x0 @param {number} z0 @param {number} x1 @param {number} z1 @param {(gx: number, gz: number, w: number, d: number) => void} add */
function cut(x0, z0, x1, z1, add) {
  const nx = Math.ceil((x1 - x0) / BLOCK), nz = Math.ceil((z1 - z0) / BLOCK);
  for (let j = 0; j < nz; j++) {
    const a = z0 + Math.round(((z1 - z0) * j) / nz), b = z0 + Math.round(((z1 - z0) * (j + 1)) / nz);
    for (let i = 0; i < nx; i++) {
      const p = x0 + Math.round(((x1 - x0) * i) / nx), q = x0 + Math.round(((x1 - x0) * (i + 1)) / nx);
      add(p, a, q - p, b - a);
    }
  }
}

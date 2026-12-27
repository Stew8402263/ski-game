// Sets up the tile puzzle for wave function collapse (wfc.mjs): which tiles
// are already settled (runs, stations, buildings, natural kickers), what each
// of the others may become on its ground, and what it would like to be.
import { ease, roughBumps } from '../grid.mjs';
import { TILES } from './settings.mjs';
import { outsideLane } from './kickers.mjs';

/** @typedef {import('./survey.mjs').Survey} Survey */
/** @typedef {import('./settings.mjs').DressingSettings} DressingSettings */
/** @typedef {import('./settings.mjs').TileName} TileName */
/** @typedef {{ size: number, nx: number, nz: number, xMin: number, zMin: number }} TileGrid */
/** @typedef {{ name: string, theme: string, from: string, points: number[] }} ThemedLine */

export const tileIndex = /** @type {Record<TileName, number>} */ (Object.fromEntries(TILES.map((t, i) => [t, i])));
const bit = (/** @type {TileName[]} */ ...names) => names.reduce((m, t) => m | (1 << tileIndex[t]), 0);

/** @param {DressingSettings['beside']} pairs a bit for every tile that may sit beside each */
export function besideBits(pairs) {
  const out = TILES.map(() => 0);
  for (const [a, list] of pairs) for (const b of list) { out[tileIndex[a]] |= bit(b); out[tileIndex[b]] |= bit(a); }
  return out;
}

/** What each theme asks for near its line: times likelier. @type {Record<string, Partial<Record<TileName, number>>>} */
export const THEMES = {
  glades: { glade: 5, edge: 1.4, sparse: 1, dense: 0.4, open: 0.2, rocks: 0.1 },
  bowl: { open: 6, sparse: 0.6, edge: 0.6, glade: 0.1, dense: 0.03, rocks: 0.4 },
  rocks: { rocks: 4.5, cliff: 1.6, sparse: 1.2, open: 0.9, glade: 0.1, dense: 0.03 },
  forest: { dense: 4, clearing: 7, glade: 2.5, edge: 1, sparse: 0.2, open: 0.05, rocks: 0.05 },
  mixed: { sparse: 2.4, glade: 1.6, edge: 1.4, open: 1, rocks: 0.8 },
};

/** How tree-friendly the height is, 1 below the tree line to 0 above it. @param {DressingSettings['land']} o @param {number} seed @param {number} x @param {number} z @param {number} high */
export function timber(o, seed, x, z, high) {
  return 1 - ease((high - o.treeLine - o.treeLineWander * 2 * roughBumps(x / 90, z / 90, seed + 71, 2)) / o.treeLineFade);
}

/**
 * @param {Survey} S @param {DressingSettings} o @param {number} seed
 * @param {ThemedLine[]} lines @param {import('./kickers.mjs').Kicker[]} kickers
 */
export function tilePuzzle(S, o, seed, lines, kickers) {
  const g = S.grid, step = Math.round(o.tile / g.cell), L = o.land;
  /** @type {TileGrid} */ const grid = { size: o.tile, nx: Math.floor((g.nx - 1) / step), nz: Math.floor((g.nz - 1) / step), xMin: g.xMin, zMin: g.zMin };
  const n = grid.nx * grid.nz, kinds = TILES.length;
  const allowed = new Uint32Array(n), weights = new Float32Array(n * kinds);
  const all = bit('open', 'sparse', 'glade', 'dense', 'edge', 'rocks', 'clearing');
  for (let k = 0; k < n; k++) {
    const i = k % grid.nx, j = Math.floor(k / grid.nx), cx = grid.xMin + (i + 0.5) * o.tile, cz = grid.zMin + (j + 0.5) * o.tile;
    // The tile's ground, averaged.
    let steep = 0, snow = 0, hollow = 0, fixed = 0, runs = 0, high = 0, count = 0;
    for (let b = 0; b <= step; b++) {
      for (let a = 0; a <= step; a++) {
        const m = (j * step + b) * g.nx + i * step + a;
        steep += S.steep[m]; snow += S.snow[m]; hollow += S.hollow[m]; high += S.high[m]; fixed += S.fixed[m] > 0 ? 1 : 0; runs += S.run[m]; count++;
      }
    }
    steep /= count; snow /= count; hollow /= count; high /= count; fixed /= count; runs /= count;
    let trees = 0;
    for (let t = 0; t < S.standing.length; t += 3) if (Math.abs(S.standing[t] - cx) < o.tile * 0.7 && Math.abs(S.standing[t + 1] - cz) < o.tile * 0.7) trees++;
    if (runs > 0.3) { allowed[k] = bit('run'); continue; }
    if (fixed > 0.55) { allowed[k] = trees >= 3 ? bit('bank') : bit('bare'); continue; }

    const wood = timber(L, seed, cx, cz, high) * (1 - ease((steep - L.treeSteep) / (L.treeTooSteep - L.treeSteep)));
    // Big patches of forest and of open snow.
    const patch = 1.9 * roughBumps(cx / L.patch, cz / L.patch, seed + 3, 2);
    const wooded = Math.max(0.04, L.wooded + patch) * wood, deep = Math.min(1.5, snow), thin = Math.max(0, 1 - snow / 0.8);
    const w = /** @type {Record<string, number>} */ ({
      open: (0.12 + 0.3 * deep + 0.25 * Math.max(0, hollow) + 1.3 * (1 - wood)) * Math.max(0.15, 1 - patch),
      sparse: 0.6 * wood, glade: 1.25 * wooded, dense: 2 * wooded ** 1.7, edge: 0.4 * wood, clearing: 0.3 * wooded,
      rocks: (L.rocky + 0.9 * thin + 0.25 * Math.max(0, -hollow)) * (0.5 + 0.8 * ease((steep - 22) / 14)),
    });
    if (steep > L.cliffSteep) w.cliff = 0.25 + (steep - L.cliffSteep) * 0.45;
    for (const l of lines) {
      let d = Infinity;
      for (let q = 0; q < l.points.length; q += 2) d = Math.min(d, Math.hypot(l.points[q] - cx, l.points[q + 1] - cz));
      const pull = 1 - ease((d - o.tile * 0.4) / L.themeReach);
      if (pull > 0) for (const t of Object.keys(w)) w[t] *= Math.max(0.02, 1 + pull * (L.themePull * (THEMES[l.theme][/** @type {TileName} */ (t)] ?? 0.3) / 5 - 1));
      if (pull > 0.5 && w.cliff) w.cliff *= 0.3;
    }
    let may = all;
    if (w.cliff) may |= bit('cliff');
    if (wood < 0.35) may &= ~bit('sparse', 'glade', 'dense', 'edge', 'clearing');
    else if (wood < 0.7) may &= ~bit('dense', 'clearing');
    for (const K of kickers) {
      // The lip's own tile, and nothing thick or rocky where you fly and land.
      if (Math.abs(K.x - cx) <= o.tile / 2 && Math.abs(K.z - cz) <= o.tile / 2) { may = bit('kicker'); break; }
      if (outsideLane(K, o.kickers.clear, cx, cz) < o.tile * 0.5) may &= ~bit('dense', 'cliff', 'glade', 'clearing');
    }
    allowed[k] = may;
    for (const t of TILES) weights[k * kinds + tileIndex[t]] = t === 'kicker' ? 1 : Math.max(0, w[t] ?? 0);
  }
  const love = new Float32Array(kinds * kinds).fill(1);
  for (const [a, b, m] of o.likes) { love[tileIndex[a] * kinds + tileIndex[b]] = m; love[tileIndex[b] * kinds + tileIndex[a]] = m; }
  return { grid, allowed, weights, kinds, beside: besideBits(o.beside), likes: (/** @type {number} */ a, /** @type {number} */ b) => love[a * kinds + b] };
}

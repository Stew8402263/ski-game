// Plants the mountain: works out by wave function collapse where forest,
// glades, open powder, rock gardens and the rest go, stands trees and boulders
// there, checks it's all good to ski, and saves it to
// src/world/mountain/dressing/saved.js. The same input always gives the same file.
//   node scripts/bake/dressing.mjs [--explore] [--out=file]
// Run it after baking the terrain (scripts/bake/terrain.mjs). When the ground
// has changed (or with --explore) it first spends about five minutes skiing
// robots all over to find the best lines off the runs (dressing/tracks.json).
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { tuningDefaults } from '../../src/config/tuning.js';
import { layout } from '../../src/world/mountain/layout.js';
import { bakedTerrain } from '../../src/world/mountain/baked/terrain.js';
import { buildMountain } from '../../src/world/mountain/mountain-build.js';
import { dressingKey, encodePlanting, decodePlanting } from '../../src/world/mountain/dressing/codec.js';
import { dress } from '../../src/world/mountain/dressing/index.js';
import { treeHeight } from '../../src/world/mountain/masks.js';
import { randomFrom } from './grid.mjs';
import { checkDressing, checkDrops } from './dressing/check.mjs';
import { bareWorld, exploreMountain, pickLines } from './dressing/explore.mjs';
import { findKickers } from './dressing/kickers.mjs';
import { plant } from './dressing/plant.mjs';
import { LINE_CAP, LINE_TRIES, skiLine } from './dressing/robot.mjs';
import { dressingSettings as settings, TILES } from './dressing/settings.mjs';
import { checkRocks } from '../mountain/rocks.mjs';
import { surveyMountain } from './dressing/survey.mjs';
import { giveThemes } from './dressing/themes.mjs';
import { tilePuzzle } from './dressing/tiles.mjs';
import { collapse } from './dressing/wfc.mjs';

const began = Date.now(), say = (/** @type {string} */ what) => console.log(`${((Date.now() - began) / 1000).toFixed(1)} s  ${what}`);
const args = process.argv.slice(2), T = tuningDefaults.mountain;
const M = buildMountain(tuningDefaults, layout, { wfc: false }), S = surveyMountain(M), key = dressingKey(layout, T, bakedTerrain);
if (!M.terrainData) throw new Error('The baked terrain does not fit this layout. Run: node scripts/bake/terrain.mjs');
const world = bareWorld(M, S.standing);

// 1. Where can you go, which lines are best, and where are the natural kickers?
const kept = fileURLToPath(new URL('./dressing/tracks.json', import.meta.url));
let known = fs.existsSync(kept) ? JSON.parse(fs.readFileSync(kept, 'utf8')) : null;
if (known?.key !== key || args.includes('--explore')) {
  say('the ground has changed: skiing robots all over it (about five minutes)');
  const tracks = exploreMountain(M, S.standing, settings.explore, say);
  const follow = (/** @type {number[]} */ p) => LINE_TRIES.filter(([aside, speed]) => { const r = skiLine(world, p, { aside, speed, cap: LINE_CAP }); return r.share > 0.95 && r.crashes.length <= 1; }).length / LINE_TRIES.length;
  known = { key, lines: pickLines(tracks, settings.lines, follow), kickers: findKickers(M, world, tracks, settings.kickers) };
  fs.writeFileSync(kept, `${JSON.stringify(known)}\n`);
}
const lines = giveThemes(S, known.lines), kickers = known.kickers;
say(`${lines.length} lines (${lines.map((l) => l.name).join(', ')}), ${kickers.length} natural kickers`);

// 2. Collapse, plant and check, until a layout passes.
for (let seed = settings.seed; seed < settings.seed + settings.seeds; seed++) {
  const P = tilePuzzle(S, settings, seed, lines, kickers);
  const answer = collapse({ ...P, nx: P.grid.nx, nz: P.grid.nz, chance: randomFrom(seed), backtracks: settings.backtracks });
  if (!answer) { say(`seed ${seed}: no way to fit the tiles`); continue; }
  const raw = plant(S, answer.tiles, P.grid, settings, seed, lines, kickers, M.protectedAt);
  // Check what will be loaded, rounded for saving, not what was planted.
  const packed = encodePlanting(raw, M.ground.grid);
  const saved = {
    key, seed,
    tiles: { size: P.grid.size, nx: P.grid.nx, nz: P.grid.nz, names: [...TILES], map: Array.from(answer.tiles, (t) => t.toString(16)).join('') },
    ...packed, lines, kickers,
  };
  const planting = decodePlanting(saved, M.ground.grid), D = dress(planting, { T, ground: M.ground, hf: M.hf, trees: M.trees, protectedAt: M.protectedAt });
  const finished = { shape: { ...M.shape, treesNear: treesOf(D) } };
  const { problems, notes } = checkDressing({ S, planting, tiles: answer.tiles, grid: P.grid, beside: P.beside, lines, kickers, protectedAt: M.protectedAt, world: finished, settings });
  if (!problems.length) {
    const drops = checkDrops({ ...M, shape: finished.shape }, settings.checks);
    problems.push(...drops.problems); notes.push(...drops.notes);
    const rocks = checkRocks(finished, D.obstacles);
    notes.push(`${rocks.hit} skiers hit a rock on purpose, ${rocks.trapped.length} trapped`);
    problems.push(...new Set(rocks.trapped.map((w) => `a skier is trapped at ${w}`)));
  }
  const count = TILES.map((t, i) => `${t} ${answer.tiles.reduce((n, v) => n + (v === i ? 1 : 0), 0)}`).join(', ');
  say(`seed ${seed}: ${answer.backtracks} dead ends; ${count}`);
  say(`  ${D.trees.count} trees (${planting.trees.length} new), ${planting.rocks.length} new stones (${D.obstacles.length} posts to crash into), ${planting.scrub.length} new twigs`);
  for (const n of notes) say(`  ${n}`);
  for (const p of problems) say(`  PROBLEM ${p}`);
  if (problems.length && !args.includes('--force')) continue;
  const file = args.find((a) => a.startsWith('--out='))?.slice(6) || fileURLToPath(new URL('../../src/world/mountain/dressing/saved.js', import.meta.url));
  fs.writeFileSync(file, `// Made by \`node scripts/bake/dressing.mjs\`. Don't edit by hand.
/** @type {import('./codec.js').SavedDressing | null} */
export const savedDressing = ${JSON.stringify(saved, null, 1).replace(/\n\s+(-?[\d.]+,?)(?=\n)/g, ' $1')};
`);
  say(`saved ${file} (${(fs.statSync(file).size / 1024).toFixed(0)} KB)`);
  process.exit(0);
}
say('no seed passed every check: loosen scripts/bake/dressing/settings.mjs');
process.exit(1);

/** Everything solid near a spot, as the game will see it. @param {import('../../src/world/mountain/dressing/index.js').Dressing} D */
function treesOf(D) {
  /** @type {number[]} */ const list = [];
  const posts = M.obstacles;
  return (/** @type {number} */ x, /** @type {number} */ z, /** @type {number} */ r) => {
    const out = posts.filter((o) => Math.hypot(o.x - x, o.z - z) < r + o.radius), d = D.trees.data;
    D.trees.near(x, z, r, list);
    for (const t of list) {
      if (Math.hypot(d[t * 4] - x, d[t * 4 + 1] - z) > r) continue;
      const size = d[t * 4 + 3], h = treeHeight(size, T) - 0.3;
      out.push({ x: d[t * 4], z: d[t * 4 + 1], top: d[t * 4 + 2] + h, height: h, radius: 0.6 * size, trunk: T.treeHitRadius * size });
    }
    D.bouldersNear(x, z, r, out);
    return out;
  };
}

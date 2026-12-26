// Bakes the eroded, snow-covered mountain into src/world/mountain/baked/terrain.js.
// Run it again after changing layout.js or the bake's settings:
//   node scripts/bake/terrain.mjs
// The same input always gives exactly the same file.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { tuningDefaults } from '../../src/config/tuning.js';
import { layout } from '../../src/world/mountain/layout.js';
import { buildMountain } from '../../src/world/mountain/mountain-build.js';
import { encodeTerrain, groundKey } from '../../src/world/mountain/terrain-data.js';
import { bakeTerrain } from './bake.mjs';
import { bakeSettings } from './settings.mjs';

const began = Date.now();
const M = buildMountain(tuningDefaults, layout, { erosion: false });
const maps = bakeTerrain(M, bakeSettings, (what) => console.log(`${((Date.now() - began) / 1000).toFixed(1)} s  ${what}`));
const saved = encodeTerrain(maps, groundKey(layout, tuningDefaults.mountain), bakeSettings.seed);
const file = process.argv[2] || fileURLToPath(new URL('../../src/world/mountain/baked/terrain.js', import.meta.url));
fs.writeFileSync(file, `// Made by \`node scripts/bake/terrain.mjs\`. Don't edit by hand.
/** @type {import('../terrain-data.js').BakedTerrain | null} */
export const bakedTerrain = ${JSON.stringify(saved, null, 2)};
`);
console.log(`saved ${file} (${(fs.statSync(file).size / 1024).toFixed(0)} KB)`);

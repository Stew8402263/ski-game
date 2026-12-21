// Pictures of the mountain in Chrome, in all three iPhone Duo layouts
// (checks only): named places, the piste map before and after exploring, and
// a view of the whole mountain.
//   node scripts/mountain/pictures.mjs <outdir> [--layouts=outer-upright] [--only=map,places] [--places=cliff,lodge] [--dsf=1]
import fs from 'node:fs';
import path from 'node:path';
import { LAYOUTS, serveRepo, launch, openPage, waitFor, advance, flags } from '../look/browser.mjs';
import { layout as L } from '../../src/world/mountain/layout.js';

const { opts, rest } = flags(process.argv.slice(2));
const outDir = rest[0] || 'out';
fs.mkdirSync(outDir, { recursive: true });
const layouts = /** @type {(keyof typeof LAYOUTS)[]} */ (opts.layouts ? opts.layouts.split(',') : Object.keys(LAYOUTS));
const kinds = (opts.only || 'map,places').split(',');
const wanted = opts.places ? opts.places.split(',') : null;

/** Where to stand: [across, down], then which camera. @type {[string, number[], 'mountain' | 'chase'][]} */
const PLACES = [
  ['summit', [0, 10], 'chase'], ['homeward', [-230, 170], 'mountain'], ['timber', [-60, 230], 'chase'], ['cliff', [150, 205], 'chase'],
  ['below-cliff', [165, 285], 'mountain'], ['hollow', [-140, 312], 'mountain'], ['keyhole', [236, 250], 'mountain'],
  ['park', [L.park.start[0], L.park.start[1]], 'chase'], ['park-top', [102, 655], 'mountain'], ['lodge', [0, 845], 'chase'],
];

const server = await serveRepo();
const browser = await launch();
let failed = false;

/** @param {keyof typeof LAYOUTS} name */
async function shoot(name) {
  const [width, height] = LAYOUTS[name];
  const own = await browser.createBrowserContext();
  const { page, errors } = await openPage(/** @type {any} */ (own), server.url + 'index.html?probe', { width, height, dsf: Number(opts.dsf || 1) });
  await waitFor(page, 'window.__probe && window.__probePlay');
  await advance(page, 200, 100);
  const snap = async (/** @type {string} */ what) => {
    const file = path.join(outDir, `${what}-${name}.png`);
    await page.screenshot({ path: file });
    console.log(file, JSON.stringify(await page.evaluate(() => /** @type {any} */ (window).__probeDraws())));
  };
  await snap('start');
  await page.evaluate(() => /** @type {HTMLElement} */ (document.querySelector('#start-screen .menu-btn.primary')).click());
  if (kinds.includes('map')) {
    const map = async (/** @type {string} */ what) => {
      await page.evaluate(() => /** @type {any} */ (window).__probePlay.map.setOpen(true));
      await advance(page, 200, 100);
      await snap(what);
      await page.evaluate(() => /** @type {any} */ (window).__probePlay.map.setOpen(false));
    };
    await map('map-new');
    // Pretend some runs have been skied and one hidden spot found.
    await page.evaluate((runs) => {
      const play = /** @type {any} */ (window).__probePlay;
      for (const pts of runs) {
        for (let i = 0; i + 1 < pts.length; i++) {
          for (let t = 0; t <= 1; t += 0.1) play.explored.mark(-(pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t), -(pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t), 36);
        }
      }
      play.secrets.add('hollow');
    }, L.runs.filter((r) => ['Homeward', 'The Hollow', 'The Plunge'].includes(r.name)).map((r) => r.points));
    await map('map-skied');
  }
  if (kinds.includes('places')) {
    for (const [what, at, view] of PLACES.filter((p) => !wanted || wanted.includes(p[0]))) {
      await page.evaluate((x, z, v) => {
        const w = /** @type {any} */ (window);
        const cam = /** @type {HTMLElement} */ (document.getElementById('cam-btn'));
        if (cam.dataset.view !== v) cam.click();
        w.__probePlay.goTo(x, z);
      }, -at[0], -at[1], view);
      await advance(page, 1200, 100);
      await snap(what);
    }
  }
  if (errors.length) { failed = true; console.error(name, errors.join('\n')); }
  await own.close();
}

try {
  await Promise.all(layouts.map(shoot));
} catch (err) { failed = true; console.error(err); } finally { await browser.close(); server.close(); }
process.exit(failed ? 1 : 0);

// Before/after pictures from fixed camera spots, in all three iPhone Duo
// layouts (checks only). Everything repeats exactly, so two folders of
// pictures can be compared spot by spot.
//   node scripts/graphics/shots.mjs <outdir> [--spots=top,trees] [--layouts=outer-upright] [--dsf=1] [--graphics=erosion:0,skyPreset:golden]
// `--graphics` sets the Graphics Test switches (src/core/graphics.js).
import fs from 'node:fs';
import path from 'node:path';
import { LAYOUTS, serveRepo, launch, openPage, waitFor, advance, flags } from '../look/browser.mjs';

/**
 * Where to stand [across, down] (see layout.js), which camera, and for the
 * whole-mountain views, a fixed camera instead of the game's.
 * @type {Record<string, { at: number[], view: 'mountain' | 'chase', cam?: { from: number[], at: number[], fov: number } }>}
 */
export const SPOTS = {
  top: { at: [0, 10], view: 'chase' },
  midrun: { at: [-230, 170], view: 'mountain' },
  trees: { at: [-60, 230], view: 'mountain' },
  jump: { at: [102, 640], view: 'chase' },
  cliff: { at: [150, 205], view: 'chase' },
  // The widest a player sees is out of the gondola; these two see at least as far.
  wide: { at: [0, 460], view: 'chase', cam: { from: [40, 330, -20], at: [-40, 60, -560], fov: 50 } },
  mountain: { at: [0, 460], view: 'chase', cam: { from: [-330, 420, -1080], at: [30, 90, -380], fov: 48 } },
};

const { opts, rest } = flags(process.argv.slice(2));
const outDir = rest[0] || 'out';
fs.mkdirSync(outDir, { recursive: true });
const layouts = /** @type {(keyof typeof LAYOUTS)[]} */ (opts.layouts ? opts.layouts.split(',') : Object.keys(LAYOUTS));
const spots = opts.spots ? opts.spots.split(',') : Object.keys(SPOTS);
/** @type {Record<string, unknown>} */
const graphics = {};
for (const pair of (opts.graphics || '').split(',').filter(Boolean)) {
  const [k, v] = pair.split(':');
  graphics[k] = v === '0' ? false : v === '1' ? true : v;
}

const server = await serveRepo();
const browser = await launch();
let failed = false;
/** @type {Record<string, any>} */
const counts = {};

/** @param {keyof typeof LAYOUTS} name */
async function shoot(name) {
  const [width, height] = LAYOUTS[name];
  const own = await browser.createBrowserContext();
  const { page, errors } = await openPage(/** @type {any} */ (own), server.url + 'index.html?probe', {
    width, height, dsf: Number(opts.dsf || 1), hideVersion: true, graphics,
  });
  await waitFor(page, 'window.__probe && window.__probePlay');
  await page.evaluate(() => {
    const w = /** @type {any} */ (window), gl = /** @type {any} */ (WebGL2RenderingContext.prototype);
    for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
      const real = gl[k];
      gl[k] = function draw(/** @type {any[]} */ ...a) { if (!w.__skipDraw) real.apply(this, a); };
    }
  });
  await page.evaluate(() => /** @type {HTMLElement} */ (document.querySelector('#start-screen .menu-btn.primary')).click());
  for (const spot of spots) {
    const s = SPOTS[spot];
    await page.evaluate((x, z, v, cam) => {
      const w = /** @type {any} */ (window), btn = /** @type {HTMLElement} */ (document.getElementById('cam-btn'));
      if (btn.dataset.view !== v) btn.click();
      w.__probeView(cam);
      w.__probePlay.goTo(x, z);
    }, -s.at[0], -s.at[1], s.view, s.cam ?? null);
    // Only the last frame needs drawing; the ones before it let the camera and the ground settle.
    await page.evaluate(() => { /** @type {any} */ (window).__skipDraw = true; });
    await advance(page, 1100, 100);
    await page.evaluate(() => { /** @type {any} */ (window).__skipDraw = false; });
    await advance(page, 100, 100);
    const file = path.join(outDir, `${spot}-${name}.jpg`);
    await page.screenshot({ path: /** @type {any} */ (file), type: 'jpeg', quality: 88 });
    counts[`${spot}-${name}`] = await page.evaluate(() => /** @type {any} */ (window).__probeDraws());
  }
  if (errors.length) { failed = true; console.error(name, errors.join('\n')); }
  await own.close();
}

try {
  await Promise.all(layouts.map(shoot));
  for (const k of Object.keys(counts).sort()) console.log(k.padEnd(26), `${counts[k].calls} draws`, `${(counts[k].tris / 1000).toFixed(0)}k triangles`);
  fs.writeFileSync(path.join(outDir, 'counts.json'), JSON.stringify(counts, null, 1));
} catch (err) { failed = true; console.error(err); } finally { await browser.close(); server.close(); }
process.exit(failed ? 1 : 0);

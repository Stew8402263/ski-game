// Pictures of the skier in the middle of turns: tracks, spray and snow up
// close, always the same moment (checks only). Only the last frames are drawn.
//   node scripts/graphics/turns.mjs <outdir> [--spots=powder,run] [--views=mountain,chase] [--layouts=inner-sideways] [--dsf=1] [--graphics=carve:0,skyPreset:golden] [--tuning={"powder.carveDepth":30}]
import fs from 'node:fs';
import path from 'node:path';
import { LAYOUTS, serveRepo, launch, openPage, waitFor, advance, flags } from '../look/browser.mjs';

/** Where the turns start, [across, down]. @type {Record<string, number[]>} */
const SPOTS = { powder: [-60, 230], run: [-230, 170], open: [-310, 70] };
/** Which side is held, for how long (ms). @type {[number, number][]} */
const TURNS = [[0.15, 900], [0.85, 1300]];

const { opts, rest } = flags(process.argv.slice(2)), out = rest[0] || 'out';
fs.mkdirSync(out, { recursive: true });
/** @type {Record<string, unknown>} */ const graphics = {};
for (const pair of (opts.graphics || '').split(',').filter(Boolean)) {
  const [k, v] = pair.split(':');
  graphics[k] = v === '0' ? false : v === '1' ? true : v;
}
const layouts = /** @type {(keyof typeof LAYOUTS)[]} */ (opts.layouts === 'all' ? Object.keys(LAYOUTS) : (opts.layouts || 'inner-sideways').split(','));
const jobs = layouts.flatMap((layout) => (opts.spots || 'powder,run').split(',').flatMap((spot) => (opts.views || 'mountain,chase').split(',').map((view) => ({ layout, spot, view }))));
const server = await serveRepo(), browser = await launch();
let failed = false;

/** @param {typeof jobs[number]} job */
async function shoot({ layout, spot, view }) {
  const [width, height] = LAYOUTS[layout], own = await browser.createBrowserContext(), at = SPOTS[spot];
  const { page, errors } = await openPage(/** @type {any} */ (own), server.url + 'index.html?probe', {
    width, height, dsf: Number(opts.dsf || 1), hideVersion: true, graphics, tuning: opts.tuning ? JSON.parse(opts.tuning) : null,
  });
  await waitFor(page, 'window.__probe && window.__probePlay');
  await page.evaluate(() => {
    const w = /** @type {any} */ (window), gl = /** @type {any} */ (WebGL2RenderingContext.prototype);
    w.__skipDraw = true;
    for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
      const real = gl[k];
      gl[k] = function draw(/** @type {any[]} */ ...a) { if (!w.__skipDraw) real.apply(this, a); };
    }
    /** @type {HTMLElement} */ (document.querySelector('#start-screen .menu-btn.primary')).click();
  });
  await page.evaluate((x, z, v) => {
    const btn = /** @type {HTMLElement} */ (document.getElementById('cam-btn'));
    if (btn.dataset.view !== v) btn.click();
    /** @type {any} */ (window).__probePlay.goTo(x, z);
  }, -at[0], -at[1], view);
  await advance(page, 2000, 1000 / 30);
  for (const [i, [side, ms]] of TURNS.entries()) {
    const touch = (/** @type {string} */ type) => page.evaluate((t, x, y) => {
      const to = t === 'pointerdown' ? /** @type {HTMLElement} */ (document.getElementById('game')) : window;
      to.dispatchEvent(new PointerEvent(t, { pointerId: 7, clientX: x, clientY: y, bubbles: true, pointerType: 'touch' }));
    }, type, width * side, height * 0.8);
    await touch('pointerdown');
    await advance(page, ms, 1000 / 30);
    if (i === TURNS.length - 1) {
      await page.evaluate(() => { /** @type {any} */ (window).__skipDraw = false; });
      await advance(page, 67, 1000 / 30);
      await page.screenshot({ path: /** @type {any} */ (path.join(out, `${spot}-${view}-${layout}.png`)) });
    }
    await touch('pointerup');
  }
  const n = await page.evaluate(() => ({ ...(/** @type {any} */ (window).__probeDraws()), speed: /** @type {any} */ (window).__probe().speed }));
  console.log(`${spot}-${view}-${layout}`.padEnd(34), n.calls, 'draws', (n.tris / 1000).toFixed(0) + 'k triangles', n.speed.toFixed(1), 'm/s');
  if (errors.length) { failed = true; console.error(errors.join('\n')); }
  await own.close();
}

try { while (jobs.length) await Promise.all(jobs.splice(0, 4).map(shoot)); } catch (err) { failed = true; console.error(err); } finally { await browser.close(); server.close(); }
process.exit(failed ? 1 : 0);

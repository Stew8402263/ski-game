// Screenshots for the look work, with the preinstalled Chrome (checks only).
//
//   node scripts/look/shoot.mjs lab <outdir> [--name=after] [--layouts=all] [--dsf=2] [--tuning=values.json] [--kit=old|new] [--ui] [--fitcam]
//     The look lab in its reference pose. Default: inner sideways at pixel ratio 2, no lab buttons.
//     --fitcam places the trees with the tuned camera instead of the default one (for fitting the camera).
//   node scripts/look/shoot.mjs game <outdir> [--layouts=all]
//     the mountain and the test slope after a few seconds of skiing on a fixed clock,
//     version numbers hidden: run before and after a change to prove they didn't change.
//   node scripts/look/shoot.mjs pause <outdir>
//     The pause menu (with the Look lab button) in all three layouts.
import fs from 'node:fs';
import path from 'node:path';
import { LAYOUTS, serveRepo, launch, openPage, waitFor, advance, flags } from './browser.mjs';

const { opts, rest } = flags(process.argv.slice(2));
const [mode, outDir = 'out'] = rest;
fs.mkdirSync(outDir, { recursive: true });
const wanted = opts.layouts || (mode === 'lab' ? 'inner-sideways' : 'all');
/** @type {(keyof typeof LAYOUTS)[]} */
const layouts = wanted === 'all' ? /** @type {any} */ (Object.keys(LAYOUTS))
  : /** @type {any} */ (wanted.split(',').map((s) => s.trim()).filter((s) => s in LAYOUTS));
const tuning = opts.tuning ? JSON.parse(fs.readFileSync(opts.tuning, 'utf8')) : null;
const values = tuning && tuning.changed ? tuning.changed : tuning;

const server = await serveRepo();
const browser = await launch();
let failed = false;
try {
  for (const layout of layouts) {
    const [width, height] = LAYOUTS[layout];
    if (mode === 'lab') await shootLab(layout, width, height);
    else if (mode === 'game') await shootGame(layout, width, height);
    else if (mode === 'pause') await shootPause(layout, width, height);
    else throw new Error(`unknown mode ${mode}`);
  }
} catch (err) {
  failed = true;
  console.error(err);
} finally {
  await browser.close();
  server.close();
}
process.exit(failed ? 1 : 0);

/** @param {string} layout @param {number} width @param {number} height */
async function shootLab(layout, width, height) {
  const dsf = Number(opts.dsf || 2);
  const q = new URLSearchParams({ looklab: '', shot: '', probe: '' });
  if (!opts.ui) q.set('clean', '');
  if (opts.kit) q.set('kit', opts.kit);
  if (opts.fitcam) q.set('fitcam', '');
  const { page, errors } = await openPage(browser, server.url + 'index.html?' + q.toString().replace(/=(&|$)/g, '$1'), { width, height, dsf, tuning: values });
  await waitFor(page, 'window.__lookLab && window.__lookLab.ready');
  await page.evaluate(() => /** @type {any} */ (window).__lookLab.settle());
  await advance(page, 1000 / 60 * 3); // a few frames: resize, then draw
  if (opts.ui) await advance(page, 400, 100); // long enough for the frame-rate line to show
  const stats = await page.evaluate(() => /** @type {any} */ (window).__lookLab.stats());
  const file = path.join(outDir, `${opts.name || 'lab'}-${layout}.png`);
  await page.screenshot({ path: file });
  console.log(file, JSON.stringify(stats));
  if (errors.length) throw new Error(`page errors in ${layout}:\n${errors.join('\n')}`);
  await page.close();
}

/** @param {string} layout @param {number} width @param {number} height */
async function shootGame(layout, width, height) {
  for (const [name, query] of [['mountain', '?probe'], ['testslope', '?probe&testslope']]) {
    const { page, errors } = await openPage(browser, server.url + 'index.html' + query, { width, height, dsf: 1, hideVersion: true });
    await waitFor(page, 'window.__probe');
    await advance(page, 1500, 1000 / 30);
    await page.click('#start-screen .menu-btn.primary');
    await advance(page, 3000, 1000 / 30);
    const draws = await page.evaluate(() => /** @type {any} */ (window).__probeDraws());
    const file = path.join(outDir, `game-${name}-${layout}.png`);
    await page.screenshot({ path: file });
    console.log(file, JSON.stringify(draws));
    if (errors.length) throw new Error(`page errors in ${name} ${layout}:\n${errors.join('\n')}`);
    await page.close();
  }
}

/** @param {string} layout @param {number} width @param {number} height */
async function shootPause(layout, width, height) {
  const { page, errors } = await openPage(browser, server.url + 'index.html?probe&testslope', { width, height, dsf: 1 });
  await waitFor(page, 'window.__probe');
  await advance(page, 500, 1000 / 30);
  await page.click('#start-screen .menu-btn.primary');
  await advance(page, 500, 1000 / 30);
  await page.click('#pause-btn');
  await advance(page, 100, 1000 / 30);
  const file = path.join(outDir, `pause-${layout}.png`);
  await page.screenshot({ path: file });
  console.log(file);
  if (errors.length) throw new Error(`page errors in ${layout}:\n${errors.join('\n')}`);
  await page.close();
}

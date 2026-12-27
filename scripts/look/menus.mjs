// Pictures of the pause menu, Controls & feel and the crash Rewind button in
// all three layouts (checks only):  node scripts/look/menus.mjs <outdir>
import fs from 'node:fs';
import path from 'node:path';
import { LAYOUTS, serveRepo, launch, openPage, waitFor, advance } from './browser.mjs';

const out = process.argv[2] || 'out';
fs.mkdirSync(out, { recursive: true });
const server = await serveRepo(), browser = await launch();
let bad = 0;
try {
  await Promise.all(Object.entries(LAYOUTS).map(async ([layout, [width, height]]) => {
    const { page, errors } = await openPage(browser, server.url + 'index.html?probe&testslope', { width, height, dsf: 1 });
    await waitFor(page, 'window.__probe');
    await advance(page, 500, 50);
    await page.click('#start-screen .menu-btn.primary');
    await advance(page, 500, 50);
    const shot = (/** @type {string} */ name) => page.screenshot({ path: path.join(out, `${name}-${layout}.png`) });
    // A crash: throw the skier at the snow, upside down.
    await page.evaluate(() => { const s = /** @type {any} */ (window).__probe(); s.airborne = true; s.airTime = 2; s.y += 3; s.vy = -12; s.vz = -14; s.qx = 1; s.qw = 0; });
    await advance(page, 1100, 1000 / 30);
    await shot('crash');
    const before = await page.evaluate(() => /** @type {any} */ (window).__probe().crashed);
    await page.click('#crash-rewind');
    await advance(page, 700, 1000 / 30);
    const after = await page.evaluate(() => /** @type {any} */ (window).__probe().crashed);
    if (!before || after) { bad++; console.log(layout, 'crash rewind did not work', before, after); }
    await page.click('#pause-btn');
    await advance(page, 100, 50);
    await shot('pause');
    await page.click('#pause-menu [data-act="feel"]');
    await page.evaluate(() => { const i = /** @type {HTMLInputElement} */ (document.querySelector('.knob input')); i.value = '1.2'; i.dispatchEvent(new Event('input')); i.dispatchEvent(new Event('change')); });
    await shot('feel');
    const saved = await page.evaluate(() => localStorage.getItem('ski-game-tuning'));
    if (!saved?.includes('knobs.turnSharpness')) { bad++; console.log(layout, 'slider not saved', saved); }
    await page.click('#pause-menu [data-act="feel-reset"]');
    const reset = await page.evaluate(() => localStorage.getItem('ski-game-tuning'));
    if (reset?.includes('knobs.')) { bad++; console.log(layout, 'reset did not work', reset); }
    if (errors.length) { bad++; console.log(layout, errors.join('\n')); }
    await page.close();
  }));
} finally { await browser.close(); server.close(); }
console.log(bad ? `${bad} problems` : 'menus fine');
process.exit(bad ? 1 : 0);

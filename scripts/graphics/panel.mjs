// Checks the hidden Graphics Test panel in Chrome, in all three layouts: a
// long press on pause opens it, the skier waits while it's up, every switch
// works, "Ski" shrinks it, and a short press still pauses.
//   node scripts/graphics/panel.mjs [picture folder]
import fs from 'node:fs';
import { LAYOUTS, serveRepo, launch, openPage, waitFor, advance } from '../look/browser.mjs';

const out = process.argv[2];
if (out) fs.mkdirSync(out, { recursive: true });
const server = await serveRepo(), browser = await launch();
let failed = false;
const sleep = (/** @type {number} */ ms) => new Promise((r) => setTimeout(r, ms));

/** @param {keyof typeof LAYOUTS} name */
async function check(name) {
  const [width, height] = LAYOUTS[name];
  const own = await browser.createBrowserContext();
  const { page, errors } = await openPage(/** @type {any} */ (own), server.url + 'index.html?probe', { width, height, dsf: 1 });
  const want = (/** @type {boolean} */ ok, /** @type {string} */ what) => { if (!ok) errors.push(what); };
  const q = (/** @type {string} */ js) => page.evaluate(js);
  const hold = async (/** @type {number} */ ms) => {
    const b = /** @type {any} */ (await (await page.$('#pause-btn'))?.boundingBox());
    await page.mouse.move(b.x + 20, b.y + 20);
    await page.mouse.down();
    await sleep(ms);
    await page.mouse.up();
  };
  await waitFor(page, 'window.__probePlay');
  await q('document.querySelector("#start-screen .menu-btn.primary").click()');
  await advance(page, 1500, 100);
  await hold(800);
  want(await q('document.querySelector("#graphics-test").classList.contains("open")'), 'a long press did not open the panel');
  want(!await q('document.querySelector("#pause-menu").classList.contains("open")'), 'a long press also paused');
  const before = await q('({ z: __probe().z })');
  await advance(page, 700, 100);
  want(JSON.stringify(before) === JSON.stringify(await q('({ z: __probe().z })')), 'the skier moved while the panel was up');
  if (out) await page.screenshot({ path: /** @type {any} */ (`${out}/panel-${name}.png`) });
  const box = /** @type {any} */ (await q('(() => { const r = document.querySelector("#graphics-test").getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: innerWidth, h: innerHeight }; })()'));
  want(box.l >= 0 && box.r <= box.w && box.b <= box.h, 'the panel runs off the screen');
  if (name === 'inner-sideways') want(box.r < box.w / 2, 'the panel crosses the fold');
  if (name === 'inner-upright') want(box.b < box.h / 2, 'the panel crosses the fold');
  // Every live switch, off and on again.
  const live = /** @type {string[]} */ (await q('[...document.querySelectorAll("#graphics-test [data-tech]")].filter((b) => !b.parentElement.textContent.includes("restarts")).map((b) => b.dataset.tech)'));
  for (const t of live) {
    for (const state of ['false', 'true']) {
      await q(`document.querySelector('[data-tech="${t}"]').click()`);
      want(await q(`document.querySelector('[data-tech="${t}"]').getAttribute('aria-checked')`) === state, `switch ${t} did not change`);
      await advance(page, 100, 100);
    }
  }
  await q('document.querySelector(\'#graphics-test [data-act="ski"]\').click()');
  await advance(page, 1500, 100);
  want(JSON.stringify(before) !== JSON.stringify(await q('({ z: __probe().z })')), 'the skier did not carry on');
  want(/^\d+ fps/.test(/** @type {string} */ (await q('document.querySelector("#graphics-pill").textContent'))), 'no fps on the small counter');
  if (out) await page.screenshot({ path: /** @type {any} */ (`${out}/pill-${name}.png`) });
  await q('document.querySelector("#graphics-pill").click()');
  const redo = await page.$('[data-tech="erosion"]');
  if (redo && name === 'outer-upright') {
    // A switch that rebuilds the world comes back to the same spot.
    const at = /** @type {any} */ (await q('({ x: __probe().x, z: __probe().z })'));
    await Promise.all([page.waitForNavigation(), q('document.querySelector(\'[data-tech="erosion"]\').click()')]);
    await waitFor(page, 'window.__probePlay');
    await advance(page, 200, 100);
    const now = /** @type {any} */ (await q('({ x: __probe().x, z: __probe().z })'));
    want(Math.hypot(now.x - at.x, now.z - at.z) < 1, 'did not come back to the same spot');
    want(await q('document.querySelector("#graphics-test").classList.contains("open")'), 'the panel did not reopen');
  }
  await q('document.querySelector(\'#graphics-test [data-act="close"]\').click()');
  await hold(80);
  want(await q('document.querySelector("#pause-menu").classList.contains("open")'), 'a short press did not pause');
  console.log(name, errors.length ? errors.join('\n') : 'ok', live.length, 'live switches');
  if (errors.length) failed = true;
  await own.close();
}

try { await Promise.all(/** @type {(keyof typeof LAYOUTS)[]} */ (Object.keys(LAYOUTS)).map(check)); } catch (err) { failed = true; console.error(err); }
await browser.close();
server.close();
process.exit(failed ? 1 : 0);

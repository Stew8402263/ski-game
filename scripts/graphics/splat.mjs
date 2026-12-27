// Checks the snow and rock types (src/look/splat/) in Chrome (checks only):
// the switch works live and leaves nothing behind, the clipmap and the old
// ground show the same types, nothing shimmers more than the plain snow does
// while the camera glides, and there are no errors. Under a minute.
// Where each type lies is checked in tests/splat.test.js.
//   node scripts/graphics/splat.mjs [picture folder]
import fs from 'node:fs';
import { serveRepo, launch, openPage, waitFor, advance } from '../look/browser.mjs';
import { TECHNIQUES } from '../../src/core/graphics.js';

if (!TECHNIQUES.find((t) => t.id === 'splat')?.ready) {
  console.error('The splat switch is not marked ready in src/core/graphics.js, so the game cannot turn it on: nothing to check.');
  process.exit(1);
}
const out = process.argv[2];
if (out) fs.mkdirSync(out, { recursive: true });
/** Fixed cameras, away from the moving cabins: each looks at some of the types (from, at, field of view). @type {Record<string, { from: number[], at: number[], fov: number }>} */
const VIEWS = {
  groomed: { from: [230, 212, -160], at: [228, 181, -182], fov: 50 }, // Homeward from the Mountain view's height
  rock: { from: [-150, 215, -190], at: [-172, 180, -240], fov: 50 }, // The Keyhole's walls
  plunge: { from: [-136, 172, -228], at: [-120, 130, -340], fov: 50 }, // down The Plunge
};
const quiet = { 'lookFlakes.count': 0, 'lookBlur.amount': 0, 'lookGrade.dither': 0 };
const server = await serveRepo(), browser = await launch();
let failed = false;
const want = (/** @type {boolean} */ ok, /** @type {string} */ what) => { console.log(ok ? 'ok     ' : 'PROBLEM', what); if (!ok) failed = true; };

/** Opens the game with the Graphics Test panel up, so the skier waits. @param {Record<string, unknown>} graphics */
async function open(graphics) {
  const own = await browser.createBrowserContext();
  const { page, errors } = await openPage(/** @type {any} */ (own), `${server.url}index.html?probe`, { width: 382, height: 678, hideVersion: true, graphics: { gma: false, ...graphics }, tuning: quiet }); // GMA's lower sun brings the moving gondola's shadow into these views
  await waitFor(page, 'window.__probePlay');
  await page.evaluate('document.querySelector("#start-screen .menu-btn.primary").click()');
  await advance(page, 400, 16); // slower frames would make the game lower its picture quality
  const b = /** @type {any} */ (await (await page.$('#pause-btn'))?.boundingBox());
  await page.mouse.move(b.x + 20, b.y + 20);
  await page.mouse.down();
  await new Promise((r) => setTimeout(r, 800));
  await page.mouse.up();
  await page.addStyleTag({ content: 'body > :not(canvas) { visibility: hidden !important; }' });
  await advance(page, 80, 16);
  /** @param {{ from: number[], at: number[], fov: number }} view @param {string} [name] */
  const shot = async (view, name) => {
    await page.evaluate((v) => /** @type {any} */ (window).__probeView(v), view);
    await advance(page, 32, 16);
    const png = await page.screenshot({ encoding: 'base64' });
    if (out && name) fs.writeFileSync(`${out}/${name}.png`, /** @type {any} */ (globalThis).Buffer.from(png, 'base64'));
    const s = await page.evaluate(async (b64) => {
      const im = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
      const c = new OffscreenCanvas(im.width, im.height), g = /** @type {OffscreenCanvasRenderingContext2D} */ (c.getContext('2d'));
      g.drawImage(im, 0, 0);
      const d = g.getImageData(0, 0, im.width, im.height).data;
      let t = '';
      for (let i = 0; i < d.length; i += 32768) t += String.fromCharCode(...d.subarray(i, i + 32768));
      return btoa(t);
    }, png);
    return /** @type {Uint8Array} */ (/** @type {any} */ (globalThis).Buffer.from(s, 'base64'));
  };
  const flip = (/** @type {string} */ id) => page.evaluate((t) => /** @type {HTMLElement} */ (document.querySelector(`[data-tech="${t}"]`)).click(), id);
  return { shot, flip, errors };
}

/** Average difference, of 255. @param {Uint8Array} a @param {Uint8Array} b */
function apart(a, b) {
  let s = 0;
  for (let i = 0; i < a.length; i++) if (i % 4 < 3) s += Math.abs(a[i] - b[i]);
  return s / (a.length * 0.75);
}

/** The switch, live, and the old ground against the clipmap. */
async function checkLive() {
  const { shot, flip, errors } = await open({ splat: false });
  for (const [name, view] of Object.entries(VIEWS)) {
    const off = await shot(view, `${name}-off`);
    await flip('splat');
    const on = await shot(view, `${name}-on`);
    want(apart(off, on) > 2, `${name}: switching on changes the picture (by ${apart(off, on).toFixed(1)} of 255)`);
    await flip('clipmap');
    const old = await shot(view, `${name}-chunks`);
    await flip('splat');
    const oldPlain = await shot(view);
    await flip('clipmap');
    // The two grounds are a little different anyway; the types mustn't make it worse by much.
    want(apart(on, old) < apart(off, oldPlain) * 1.5 + 1, `${name}: the old ground shows the same types (${apart(on, old).toFixed(2)} apart, ${apart(off, oldPlain).toFixed(2)} on plain snow)`);
    const again = await shot(view);
    want(apart(off, again) < 0.01, `${name}: switching off gives exactly the old picture back (${apart(off, again).toFixed(3)})`);
    await flip('splat');
    const twice = await shot(view);
    want(apart(on, twice) < 0.01, `${name}: and on again the same as before (${apart(on, twice).toFixed(3)})`);
    await flip('splat');
  }
  want(!errors.length, `no errors ${errors.join('; ')}`);
}

/** Glides the camera and measures how much each picture jumps away from the average of the ones before and after. */
async function checkShimmer() {
  const { shot, flip, errors } = await open({ splat: false });
  for (const [name, view] of Object.entries(VIEWS)) {
    /** @type {number[]} */ const jumps = [];
    for (let on = 0; on < 2; on++) {
      if (on) await flip('splat');
      const p = [];
      // As far as the snow moves between two frames at full speed, seen from afar.
      for (let i = 0; i < 3; i++) p.push(await shot({ ...view, from: view.from.map((v, k) => v + (k === 2 ? -0.25 * i : 0)), at: view.at.map((v, k) => v + (k === 2 ? -0.25 * i : 0)) }));
      let s = 0;
      for (let i = 0; i < p[0].length; i++) if (i % 4 < 3) s += Math.abs(p[1][i] - (p[0][i] + p[2][i]) / 2);
      jumps.push(s / (p[0].length * 0.75));
    }
    await flip('splat');
    want(jumps[1] < jumps[0] * 1.6 + 1, `${name}: flicker while gliding ${jumps[1].toFixed(2)} of 255 (plain snow ${jumps[0].toFixed(2)})`);
  }
  want(!errors.length, `gliding: no errors ${errors.join('; ')}`);
}

try { await Promise.all([checkLive(), checkShimmer()]); } catch (err) { failed = true; console.error(err); }
await browser.close();
server.close();
process.exit(failed ? 1 : 0);

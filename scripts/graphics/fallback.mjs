// Checks the safety net for the clipmap ground (checks only): in a browser
// that can't draw with 32-bit float height textures, the old ground must
// still be drawn, with no errors.
//   node scripts/graphics/fallback.mjs
import { serveRepo, launch, openPage, waitFor, advance } from '../look/browser.mjs';

const server = await serveRepo(), browser = await launch();
const { page, errors } = await openPage(browser, server.url + 'index.html?probe', { width: 382, height: 678 });
await page.evaluateOnNewDocument(() => {
  const gl = /** @type {any} */ (WebGL2RenderingContext.prototype);
  for (const name of ['texImage2D', 'texStorage2D', 'texSubImage2D']) {
    const real = gl[name];
    gl[name] = function upload(/** @type {any[]} */ ...a) {
      if (a.includes(this.R32F)) { /** @type {any} */ (window).__refused = true; a = a.map((v) => (v === this.R32F ? -1 : v)); }
      return real.apply(this, a);
    };
  }
});
await page.reload({ waitUntil: 'load' });
await waitFor(page, 'window.__probePlay');
await advance(page, 300, 100);
const got = /** @type {any} */ (await page.evaluate(() => {
  const w = /** @type {any} */ (window);
  let chunks = 0, clipmap = false;
  w.__probeScene.traverseVisible((/** @type {any} */ o) => { if (o.name === 'clipmap') clipmap = true; if (o.isMesh && o.geometry.getAttribute('groom')) chunks++; });
  return { refused: !!w.__refused, chunks, clipmap };
}));
const ok = got.refused && got.chunks > 5 && !got.clipmap && !errors.length;
console.log(ok ? 'ok' : 'FAILED', JSON.stringify(got), errors.join('\n'));
await browser.close();
server.close();
process.exit(ok ? 0 : 1);

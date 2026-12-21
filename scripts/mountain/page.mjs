// Opens the game for the robot skier (checks only): a private window, past
// the start screen, with the slow software drawing skipped unless
// window.__draw is true. Everything else runs as normal.
import { openPage, waitFor } from '../look/browser.mjs';

/**
 * @param {import('puppeteer-core').Browser} browser @param {string} url
 * @param {{ width: number, height: number }} size
 */
export async function openGame(browser, url, size) {
  const own = await browser.createBrowserContext(); // its own saved data, like a fresh phone
  const { page, errors } = await openPage(/** @type {any} */ (own), url + 'index.html?probe', { ...size, hideVersion: true });
  await waitFor(page, 'window.__probe && window.__probePlay');
  await page.evaluate(() => {
    const w = /** @type {any} */ (window);
    /** @type {HTMLElement} */ (document.querySelector('#start-screen .menu-btn.primary')).click();
    for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
      const real = /** @type {any} */ (WebGL2RenderingContext.prototype)[k];
      /** @type {any} */ (WebGL2RenderingContext.prototype)[k] = function draw(/** @type {any[]} */ ...a) { if (w.__draw) real.apply(this, a); };
    }
    const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('game'));
    /** A thumb going down, moving or up: side -1 = left, 1 = right. */
    w.__touch = (/** @type {string} */ type, /** @type {number} */ side) => canvas.dispatchEvent(new PointerEvent(type, {
      pointerId: side < 0 ? 11 : 12, pointerType: 'touch', isPrimary: side < 0, bubbles: true, cancelable: true,
      clientX: innerWidth * (side < 0 ? 0.2 : 0.8), clientY: innerHeight * 0.75,
    }));
  });
  return { page, errors, close: () => own.close() };
}

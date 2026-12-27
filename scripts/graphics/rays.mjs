// Checks the sunbeams in Chrome: off or useless means the very same picture
// with nothing extra drawn, bright snow never passes for sky, beams come and
// go smoothly as the sun crosses the screen's edge, midday has next to none,
// and trees and the skier keep their contrast. About a minute.
//   node scripts/graphics/rays.mjs [picture folder]
import fs from 'node:fs';
import { serveRepo, launch, openPage, waitFor, advance, holdStill } from '../look/browser.mjs';
import { TECHNIQUES } from '../../src/core/graphics.js';

if (!TECHNIQUES.find((t) => t.id === 'rays')?.ready) {
  console.error('The "Sunbeams" switch is not marked ready in src/core/graphics.js, so the game cannot turn it on: nothing to check.');
  process.exit(1);
}
/** Trees must stay this many times darker than the snow beside them (3:1 is the usual rule for shapes people must be able to make out). */
const LEAST_RATIO = 3;
/** And they may lose this share of their contrast on average: a change you'd have to look for. */
const MOST_LOST = 0.2;
const SIZE = 669;
const out = process.argv[2];
if (out) fs.mkdirSync(out, { recursive: true });
const server = await serveRepo(), browser = await launch();
/** @type {string[]} */ const problems = [];
const want = (/** @type {boolean} */ ok, /** @type {string} */ what) => { console.log(ok ? 'ok     ' : 'PROBLEM', what); if (!ok) problems.push(what); };
/** @typedef {import('puppeteer-core').Page} Page */

/** Opens the game with the Graphics Test panel up, so the skier waits and the picture holds still. @param {string} sky @param {number[]} at across, down @param {'front' | 'behind'} view */
async function open(sky, at, view) {
  const own = await browser.createBrowserContext();
  const { page, errors } = await openPage(/** @type {any} */ (own), `${server.url}index.html?probe`, {
    width: SIZE, height: SIZE, hideVersion: true, graphics: { sky: true, ibl: true, rays: true, skyPreset: sky }, tuning: { 'lookFlakes.count': 0, 'mountain.cabinSpeed': 0 },
  });
  await waitFor(page, 'window.__probePlay');
  await page.evaluate((x, z, v) => {
    const w = /** @type {any} */ (window), btn = /** @type {HTMLElement} */ (document.getElementById('cam-btn'));
    /** @type {HTMLElement} */ (document.querySelector('#start-screen .menu-btn.primary')).click();
    if (btn.dataset.view !== v) btn.click();
    w.__probePlay.goTo(x, z);
    w.__probeScene.traverse((/** @type {any} */ o) => { if (o.userData.rays) w.__rays = o.userData.rays; });
    // What the quality level allows, as world-look.js passes it on.
    const update = w.__rays.update;
    w.__share = 1;
    w.__rays.update = (/** @type {any} */ c, /** @type {any} */ f) => update(c, f, w.__share);
  }, -at[0], -at[1], view);
  await advance(page, 300, 50);
  const b = /** @type {any} */ (await (await page.$('#pause-btn'))?.boundingBox());
  await page.mouse.move(b.x + 20, b.y + 20);
  await page.mouse.down();
  await new Promise((r) => setTimeout(r, 800));
  await page.mouse.up();
  await page.addStyleTag({ content: 'body > :not(canvas) { visibility: hidden !important; }' });
  await holdStill(page, { camera: true });
  return { page, errors };
}

/** The picture as red, green, blue, alpha. @param {Page} page @param {string} [name] saves it too */
async function pixels(page, name) {
  const png = await page.screenshot({ encoding: 'base64' }), B = /** @type {any} */ (globalThis).Buffer;
  if (out && name) fs.writeFileSync(`${out}/${name}.png`, B.from(png, 'base64'));
  return /** @type {Uint8Array} */ (B.from(await page.evaluate(async (b64) => {
    const im = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
    const g = /** @type {OffscreenCanvasRenderingContext2D} */ (new OffscreenCanvas(im.width, im.height).getContext('2d'));
    g.drawImage(im, 0, 0);
    const d = g.getImageData(0, 0, im.width, im.height).data;
    let s = '';
    for (let i = 0; i < d.length; i += 32768) s += String.fromCharCode(...d.subarray(i, i + 32768));
    return btoa(s);
  }, png), 'base64'));
}
const frame = (/** @type {Page} */ page) => advance(page, 20, 20);
/** Sets what the quality level allows and draws. @param {Page} page @param {number} v */
const share = async (page, v) => { await page.evaluate((s) => { /** @type {any} */ (window).__share = s; }, v); await frame(page); };
const press = async (/** @type {Page} */ page, /** @type {string} */ sel) => { await page.evaluate((s) => /** @type {HTMLElement} */ (document.querySelector(s)).click(), sel); await frame(page); };
const state = (/** @type {Page} */ page) => page.evaluate(() => {
  const w = /** @type {any} */ (window), r = w.__rays;
  return { active: r.active, strength: r.strength, passes: r.passes, shafts: r.shafts, calls: w.__probeDraws().calls };
});
/** Average difference, 0 to 255. @param {Uint8Array} a @param {Uint8Array} b */
function differ(a, b) {
  let n = 0;
  for (let i = 0; i < a.length; i++) n += Math.abs(a[i] - b[i]);
  return n / (a.length * 0.75);
}
/** What was added on average in every block of 16 × 16 pixels (so rounding to whole colours doesn't count). @param {Uint8Array} a @param {Uint8Array} b */
function blocks(a, b) {
  const n = Math.floor(SIZE / 16), sum = new Array(n * n).fill(0);
  for (let y = 0; y < n * 16; y++) for (let x = 0; x < n * 16; x++) { const i = (y * SIZE + x) * 4; sum[(y >> 4) * n + (x >> 4)] += (b[i] + b[i + 1] + b[i + 2] - a[i] - a[i + 1] - a[i + 2]) / 768; }
  return sum;
}
/** How much the pixels of every such block changed on average, whichever way: large where an edge moved. @param {Uint8Array} a @param {Uint8Array} b */
function moved(a, b) {
  const n = Math.floor(SIZE / 16), sum = new Array(n * n).fill(0);
  for (let y = 0; y < n * 16; y++) for (let x = 0; x < n * 16; x++) { const i = (y * SIZE + x) * 4; for (let k = 0; k < 3; k++) sum[(y >> 4) * n + (x >> 4)] += Math.abs(a[i + k] - b[i + k]) / 768; }
  return sum;
}
const lin = Float64Array.from({ length: 256 }, (_, v) => (v <= 10 ? v / 3294.6 : ((v / 255 + 0.055) / 1.055) ** 2.4));
const light = (/** @type {Uint8Array} */ d, /** @type {number} */ i) => 0.2126 * lin[d[i]] + 0.7152 * lin[d[i + 1]] + 0.0722 * lin[d[i + 2]];

/** Trees against the snow beside them, before and after, in every 48-pixel tile with plenty of both. @param {Uint8Array} off @param {Uint8Array} on */
function contrast(off, on) {
  const T = 48;
  let worst = Infinity, was = 0, lost = 0, n = 0;
  for (let ty = 0; ty + T <= SIZE; ty += T) {
    for (let tx = 0; tx + T <= SIZE; tx += T) {
      const s = [0, 0, 0, 0, 0, 0]; // dark count, before, after; bright count, before, after
      for (let y = ty; y < ty + T; y++) for (let x = tx; x < tx + T; x++) {
        const i = (y * SIZE + x) * 4, a = light(off, i), k = a < 0.05 ? 0 : a > 0.3 ? 3 : -1;
        if (k >= 0) { s[k]++; s[k + 1] += a; s[k + 2] += light(on, i); }
      }
      if (s[0] < 150 || s[3] < 150) continue;
      const ratio = (/** @type {number} */ q) => (s[3 + q] / s[3] + 0.05) / (s[q] / s[0] + 0.05), before = ratio(1), after = ratio(2);
      if (before < LEAST_RATIO) continue;
      if (after < worst) { worst = after; was = before; }
      lost += 1 - after / before; n++;
    }
  }
  return { worst, was, lost: n ? lost / n : 0, n };
}
const say = (/** @type {ReturnType<typeof contrast>} */ c) => `${c.n} tiles, the weakest ${c.worst.toFixed(2)}:1 (${c.was.toFixed(2)} without), ${(c.lost * 100).toFixed(1)}% lost on average`;

/** Looks from a spot towards `azimuth` degrees (0 = downhill) and `up` degrees above level. @param {Page} page @param {number[]} from @param {number} azimuth @param {number} up */
async function look(page, from, azimuth, up) {
  await page.evaluate((f, az, u) => {
    const a = (az * Math.PI) / 180, e = (u * Math.PI) / 180;
    /** @type {any} */ (window).__probeView({ from: f, at: [f[0] + Math.sin(a) * Math.cos(e), f[1] + Math.sin(e), f[2] - Math.cos(a) * Math.cos(e)], fov: 60 });
  }, from, azimuth, up);
}

/** Golden hour among trees, the sun on the screen. */
async function checkGolden() {
  const { page, errors } = await open('golden', [-60, 230], 'front');
  const at = await page.evaluate(() => { const s = /** @type {any} */ (window).__probe(), a = 0.87; return [s.x - Math.sin(a) * 10, s.y + 5, s.z + Math.cos(a) * 10]; });
  await look(page, at, 50, -8);
  await frame(page);
  const on = await pixels(page, 'golden-on'), a = await state(page);
  await press(page, '[data-tech="rays"]');
  const off = await pixels(page, 'golden-off'), b = await state(page);
  const added = differ(off, on);
  want(a.active && a.passes === 2 && added > 2, `golden, sun in view: 2 small passes, picture changes by ${added.toFixed(1)} of 255`);
  want(!b.active && b.passes === 0 && a.calls - b.calls === 3, `switched off: no passes, ${a.calls - b.calls} fewer draw calls (${b.calls})`);
  await press(page, '[data-tech="rays"]');
  want(differ(on, await pixels(page)) === 0, 'switched on again: the same picture');
  await share(page, 0);
  want(differ(off, await pixels(page)) === 0 && (await state(page)).calls === b.calls, 'the quality level can turn them off: exactly the switched-off picture');
  await share(page, 0.5);
  const half = differ(off, await pixels(page));
  want(half > 0.3 * added && half < 0.8 * added, `at half strength it changes by ${half.toFixed(1)}`);
  await share(page, 1);
  const c = contrast(off, on);
  want(c.n > 5 && c.worst >= LEAST_RATIO && c.lost < MOST_LOST, `Front view, trees against snow: ${say(c)}`);
  // The skier, in the middle of the picture: a box round their shape.
  const s = await page.evaluate((size) => {
    const w = /** @type {any} */ (window), p = w.__probe(), v = w.__probeCam().position.clone().set(p.x, p.y + 0.8, p.z).project(w.__probeCam());
    return [((v.x + 1) / 2) * size, ((1 - v.y) / 2) * size];
  }, SIZE);
  let change = 0, n = 0;
  for (let y = Math.round(s[1] - 40); y < s[1] + 40; y++) for (let x = Math.round(s[0] - 20); x < s[0] + 20; x++) for (let k = 0; k < 3; k++) { change += Math.abs(on[(y * SIZE + x) * 4 + k] - off[(y * SIZE + x) * 4 + k]); n++; }
  want(n > 0 && change / n < 1.5, `the skier's colours change by ${(change / n).toFixed(2)} of 255`);

  // Without the sky's dome the same view is all snow, trees and backdrop: nothing may feed the beams.
  const dome = (/** @type {boolean} */ show) => page.evaluate((v) => {
    /** @type {any} */ (window).__probeScene.traverse((/** @type {any} */ o) => { if (o.material?.uniforms?.uSunEdge) { if (v) o.layers.enable(0); else o.layers.disableAll(); } });
  }, show);
  await page.evaluate(async () => { const path = './src/config/tuning.js', { tuning } = await import(path); tuning.raysGolden.shafts = 0; });
  await dome(false);
  await frame(page);
  const snowOn = await pixels(page), still = (await state(page)).active;
  await share(page, 0);
  want(still && differ(snowOn, await pixels(page)) === 0, 'bright snow never passes for sky: with the sky hidden, the beams add exactly nothing');
  await dome(true);

  // The sun sliding off the screen: brightness added at each step of a turn.
  const adds = [], strengths = [];
  for (let turn = 16; turn <= 56; turn += 4) {
    await look(page, at, 50 + turn, 2);
    await share(page, 0);
    const plain = await pixels(page);
    await share(page, 1);
    adds.push(differ(plain, await pixels(page)));
    strengths.push((await state(page)).strength);
  }
  const top = Math.max(...adds), jump = Math.max(...adds.slice(1).map((v, i) => Math.abs(v - adds[i]))), gone = strengths.findIndex((v) => v === 0);
  want(gone > 3 && gone < strengths.length - 1 && adds.slice(gone).every((v) => v === 0) && jump < 4 * 0.1 * top,
    `turning away: ${adds.map((v) => v.toFixed(1)).join(' ')}; at most ${((100 * jump) / 4 / top).toFixed(0)}% a degree, then exactly 0`);
  const near = [], /** @type {Uint8Array[]} */ turned = [];
  for (const turn of [20, 20.05]) {
    await look(page, at, 50 + turn, 2);
    await share(page, 0);
    const plain = await pixels(page);
    await share(page, 1);
    const lit = await pixels(page);
    near.push(blocks(plain, lit));
    turned.push(plain);
  }
  // Half a pixel's turn. Where nothing in the picture moved, the beams may barely change; where a tree's
  // edge moved, the light behind it is covered or uncovered, so it may change by half of what the tree did.
  const edge = moved(turned[0], turned[1]), steps = near[0].map((v, i) => Math.abs(v - near[1][i]));
  const calm = Math.max(...steps.filter((_, i) => edge[i] < 2)), atEdges = Math.max(...steps.map((v, i) => (edge[i] < 2 ? 0 : v / edge[i])));
  const mean = steps.reduce((a, v) => a + v, 0) / steps.length;
  want(calm < 1 && atEdges < 0.5 && mean < 0.2, `no shimmer: a twentieth of a degree changes the beams by ${mean.toFixed(2)} of 255 on average, ${calm.toFixed(2)} at most where nothing moved, and ${(atEdges * 100).toFixed(0)}% of what a moving tree edge changes by itself`);
  want(!errors.length, `golden: no errors ${errors.join('; ').slice(0, 600)}`);
  await page.browserContext().close();
}

/** The same view towards each sky's own sun, which the game's cameras never quite have. */
async function checkOthers() {
  const { page, errors } = await open('midday', [-60, 230], 'front');
  const at = await page.evaluate(() => { const s = /** @type {any} */ (window).__probe(); return [s.x - 8, s.y + 5, s.z + 6]; });
  /** @type {Record<string, number>} */ const added = {};
  for (const [sky, az, up] of /** @type {[string, number, number][]} */ ([['midday', 70, 35], ['morning', 82, 22], ['golden', 52, 5]])) {
    await press(page, `[data-sky="${sky}"]`);
    await look(page, at, az, up);
    await share(page, 0);
    const plain = await pixels(page, `${sky}-sun-off`);
    await share(page, 1);
    added[sky] = differ(plain, await pixels(page, `${sky}-sun-on`));
  }
  want(added.midday < 0.15 * added.golden && added.morning < 0.5 * added.golden, `looking at the sun: midday adds ${added.midday.toFixed(2)}, morning ${added.morning.toFixed(2)}, golden ${added.golden.toFixed(2)} of 255`);
  want(!errors.length, `other skies: no errors ${errors.join('; ').slice(0, 600)}`);
  await page.browserContext().close();
}

/** Mountain view: only the shafts between the trees. */
async function checkShafts() {
  const { page, errors } = await open('golden', [-60, 230], 'behind');
  /** @type {ReturnType<typeof contrast>[]} */ const seen = [];
  let most = 0, calls = 0;
  const { shafts } = await state(page);
  want(shafts > 0, `${shafts} shafts on the mountain${shafts ? '' : ' (main.js must call look.useWorld(mountain))'}`);
  for (const [i, spot] of [[-60, 230], [21, 142], [-30, 385]].entries()) {
    await page.evaluate((x, z) => /** @type {any} */ (window).__probePlay.goTo(x, z), -spot[0], -spot[1]);
    await holdStill(page, { camera: true });
    const on = await pixels(page, `shafts-${i}-on`), a = await state(page);
    await share(page, 0);
    const off = await pixels(page, `shafts-${i}-off`), b = await state(page);
    await share(page, 1);
    most = Math.max(most, differ(off, on));
    calls = Math.max(calls, a.calls - b.calls + (a.passes || a.active ? 100 : 0));
    const c = contrast(off, on);
    if (c.n) seen.push(c);
  }
  want(most > 0.3 && calls === 1, `Mountain view: shafts change the picture by up to ${most.toFixed(2)} of 255, in ${calls} draw call and no passes`);
  want(seen.length > 0 && seen.every((c) => c.worst >= LEAST_RATIO && c.lost < MOST_LOST), `Mountain view, trees against snow: ${seen.map(say).join('; ')}`);
  await press(page, '[data-sky="midday"]');
  const m = await state(page), mid = await pixels(page);
  await share(page, 0);
  want(differ(mid, await pixels(page)) === 0 && m.calls === (await state(page)).calls, 'Mountain view at midday: nothing drawn at all');
  await share(page, 1);
  await press(page, '[data-sky="golden"]');
  await press(page, '[data-tech="sky"]');
  const p = await state(page);
  await share(page, 0);
  want(!p.active && p.calls === (await state(page)).calls, 'with the plain sky: nothing drawn at all');
  want(!errors.length, `Mountain view: no errors ${errors.join('; ').slice(0, 600)}`);
  await page.browserContext().close();
}

try {
  await Promise.all([checkGolden(), checkOthers().then(checkShafts)]);
} catch (err) { problems.push(String(err)); console.error(err); } finally { await browser.close(); server.close(); }
console.log(problems.length ? `${problems.length} problems` : 'all good');
process.exit(problems.length ? 1 : 0);

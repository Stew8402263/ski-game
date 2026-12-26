// Checks the physical sky and haze in Chrome: no errors, every ordinary
// material has the haze exactly once, the switch and the presets work live
// and leave nothing behind, the look lab keeps its own light, smooth skies
// show no bands, and the sky's table is quick to work out. Takes pictures too.
//   node scripts/graphics/sky.mjs [picture folder]
import fs from 'node:fs';
import { serveRepo, launch, openPage, waitFor, advance } from '../look/browser.mjs';
import { TECHNIQUES } from '../../src/core/graphics.js';

if (!TECHNIQUES.find((t) => t.id === 'sky')?.ready) {
  console.error('The sky switch is not marked ready in src/core/graphics.js, so the game cannot turn it on: nothing to check.');
  process.exit(1);
}
const out = process.argv[2];
if (out) fs.mkdirSync(out, { recursive: true });
const PRESETS = ['morning', 'midday', 'golden'];
/** Fixed cameras: two that look at open sky and one across the mountain (from, at, field of view). @type {Record<string, { from: number[], at: number[], fov: number }>} */
const VIEWS = {
  sun: { from: [0, 400, -300], at: [80, 430, -365], fov: 60 },
  away: { from: [0, 400, -300], at: [-80, 440, -235], fov: 60 },
  wide: { from: [40, 330, -20], at: [-40, 60, -560], fov: 50 },
};
const quiet = { 'lookFlakes.count': 0, 'lookBlur.amount': 0 };
const server = await serveRepo(), browser = await launch();
/** @type {string[]} */ const problems = [];
const want = (/** @type {boolean} */ ok, /** @type {string} */ what) => { console.log(ok ? 'ok     ' : 'PROBLEM', what); if (!ok) problems.push(what); };

/** Opens the game in its own profile. @param {string} query @param {Record<string, unknown>} graphics @param {Record<string, number>} [tuning] */
async function open(query, graphics, tuning) {
  const own = await browser.createBrowserContext();
  const got = await openPage(/** @type {any} */ (own), `${server.url}index.html?probe${query}`, { width: 669, height: 869, hideVersion: true, graphics, tuning });
  await waitFor(got.page, 'window.__probePlay');
  return got;
}

/** A picture's pixels, read back inside the page. @param {import('puppeteer-core').Page} page @param {string} [name] saves it too */
async function pixels(page, name) {
  await page.addStyleTag({ content: 'body > :not(canvas) { visibility: hidden !important; }' });
  const png = await page.screenshot({ encoding: 'base64' });
  if (out && name) fs.writeFileSync(`${out}/${name}.png`, /** @type {any} */ (globalThis).Buffer.from(png, 'base64'));
  const list = await page.evaluate(async (b64) => {
    const im = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
    const c = new OffscreenCanvas(im.width, im.height), g = /** @type {OffscreenCanvasRenderingContext2D} */ (c.getContext('2d'));
    g.drawImage(im, 0, 0);
    const d = g.getImageData(0, 0, im.width, im.height).data;
    let s = '';
    for (let i = 0; i < d.length; i += 32768) s += String.fromCharCode(...d.subarray(i, i + 32768));
    return { w: im.width, h: im.height, s: btoa(s) };
  }, png);
  return { w: list.w, h: list.h, d: /** @type {Uint8Array} */ (/** @type {any} */ (globalThis).Buffer.from(list.s, 'base64')) };
}

/** Share of pixels that differ, percent. @param {{ d: Uint8Array }} a @param {{ d: Uint8Array }} b */
function differ(a, b) {
  let n = 0;
  for (let i = 0; i < a.d.length; i += 4) if (a.d[i] !== b.d[i] || a.d[i + 1] !== b.d[i + 1] || a.d[i + 2] !== b.d[i + 2]) n++;
  return (n / (a.d.length / 4)) * 100;
}

/**
 * How much a smooth sky steps instead of sliding. Each row's average over 48
 * pixels is compared with a smooth curve through the rows around it: `steps`
 * is the typical miss, in 8-bit levels, and `rounded` what it would be had the
 * same sky been drawn without dither. `flat` is the share of 12 × 12 squares of a single colour.
 * @param {{ w: number, h: number, d: Uint8Array }} p
 */
function banding(p) {
  let miss = 0, rounded = 0, n = 0, flat = 0, squares = 0;
  const rows = Math.floor(p.h * 0.75), R = 10;
  for (let c = 0; c < 3; c++) {
    for (let x0 = 20; x0 + 48 < p.w; x0 += 80) {
      const mean = Array.from({ length: rows }, (_, y) => {
        let s = 0;
        for (let x = x0; x < x0 + 48; x++) s += p.d[(y * p.w + x) * 4 + c];
        return s / 48;
      });
      for (let y = R; y < rows - R; y++) {
        let s = 0;
        for (let k = -R; k <= R; k++) s += mean[y + k];
        // Steep parts (right beside the sun) can't show bands, and the smooth curve doesn't fit them.
        if (Math.abs(mean[y + R] - mean[y - R]) > 8 || Math.abs(mean[y + R] + mean[y - R] - 2 * mean[y]) > 1.5) continue;
        const smooth = s / (2 * R + 1);
        miss += (mean[y] - smooth) ** 2;
        rounded += (Math.round(smooth) - smooth) ** 2;
        n++;
      }
    }
    for (let y = 0; y + 12 < rows; y += 12) {
      for (let x = 0; x + 12 < p.w; x += 12) {
        const v = p.d[(y * p.w + x) * 4 + c];
        let same = true;
        for (let k = 0; k < 144 && same; k++) same = p.d[((y + Math.floor(k / 12)) * p.w + x + (k % 12)) * 4 + c] === v;
        squares++;
        if (same) flat++;
      }
    }
  }
  return { steps: Math.sqrt(miss / n), rounded: Math.sqrt(rounded / n), flat: (flat / squares) * 100 };
}

/** One preset: errors, bands, pictures. @param {string} preset */
async function checkPreset(preset) {
  const { page, errors } = await open('', { sky: true, skyPreset: preset }, quiet);
  await page.evaluate(() => /** @type {HTMLElement} */ (document.querySelector('#start-screen .menu-btn.primary')).click());
  for (const [name, view] of Object.entries(VIEWS)) {
    await page.evaluate((v) => /** @type {any} */ (window).__probeView(v), view);
    await advance(page, 200, 100);
    const p = await pixels(page, `${name}-${preset}`);
    if (name === 'wide') continue;
    const b = banding(p);
    want(b.steps < 0.15 && b.flat < 2, `${preset}, ${name}: sky steps ${b.steps.toFixed(3)} of a level (${b.rounded.toFixed(3)} without dither), ${b.flat.toFixed(2)}% single-colour squares`);
  }
  want(!errors.length, `${preset}: no errors ${errors.join('; ')}`);
}

/** The switch and the presets, live in one page, and which materials have the haze. */
async function checkLive() {
  const { page, errors } = await open('', { sky: false }, quiet);
  const q = (/** @type {string} */ js) => page.evaluate(js);
  await q('document.querySelector("#start-screen .menu-btn.primary").click()');
  // Frames at the phone's pace from here on: slow ones would make the game lower its picture quality.
  await advance(page, 400, 16);
  const b = /** @type {any} */ (await (await page.$('#pause-btn'))?.boundingBox());
  await page.mouse.move(b.x + 20, b.y + 20);
  await page.mouse.down();
  await new Promise((r) => setTimeout(r, 800));
  await page.mouse.up();
  await advance(page, 80, 16);
  const press = async (/** @type {string} */ sel) => { await q(`document.querySelector('${sel}').click()`); await advance(page, 40, 16); return pixels(page); };
  // A fixed camera and a waiting skier: nothing moves but what the switches change.
  await page.evaluate((v) => /** @type {any} */ (window).__probeView(v), VIEWS.wide);
  await advance(page, 80, 16);
  const off = await pixels(page);
  const on = await press('[data-tech="sky"]');
  want(differ(off, on) > 50, `switching on changes the picture (${differ(off, on).toFixed(0)}% of pixels)`);
  /** @type {Record<string, any>} */ const seen = { morning: on };
  for (const p of ['midday', 'golden', 'morning']) {
    const now = await press(`[data-sky="${p}"]`);
    if (p === 'morning') want(differ(seen.morning, now) < 0.5, `back to morning gives the same picture (${differ(seen.morning, now).toFixed(2)}% of pixels differ)`);
    else want(differ(seen.morning, now) > 50, `${p} looks different from morning (${differ(seen.morning, now).toFixed(0)}% of pixels)`);
  }
  const again = await press('[data-tech="sky"]');
  want(differ(off, again) < 0.5, `switching off gives the old picture back (${differ(off, again).toFixed(2)}% of pixels differ)`);
  const list = /** @type {any} */ (await q(`(() => {
    const all = new Map();
    __probeScene.traverse((o) => { for (const m of [o.material].flat()) if (m && !m.isShaderMaterial) all.set(m.uuid, { key: m.customProgramCacheKey(), fog: m.fog, type: m.type, what: o.name || o.parent?.name || o.type }); });
    const v = [...all.values()];
    return { all: v.length, once: v.filter((m) => m.key.startsWith('air|') && !m.key.startsWith('air|air|')).length, not: v.filter((m) => !m.key.startsWith('air|')), twice: v.filter((m) => m.key.startsWith('air|air|')).length };
  })()`));
  want(list.not.length === 0 && list.twice === 0, `haze on ${list.once} of ${list.all} materials, twice on ${list.twice} ${list.not.length ? JSON.stringify(list.not) : ''}`);
  const time = /** @type {any} */ (await q(`(async () => {
    const { createAtmosphere } = await import('./src/look/atmosphere/index.js'), { tuning } = await import('./src/config/tuning.js');
    delete performance.now; // the real clock, not the test's
    const a = createAtmosphere(tuning), ms = [];
    for (const p of ['morning', 'midday', 'golden', 'morning', 'golden', 'golden']) { const t = Date.now(); const t1 = Performance.prototype.now.call(performance); a.update(p); ms.push(Performance.prototype.now.call(performance) - t1); }
    return ms;
  })()`));
  console.log('        time to work out morning, midday, golden, morning again, golden again, no change:', time.map((/** @type {number} */ t) => `${t.toFixed(1)} ms`).join(', '));
  want(time[5] < 1, 'nothing is worked out again when nothing changed');
  want(!errors.length, `live switching: no errors ${errors.join('; ')}`);
}

/** The look lab with the switch on and off. */
async function checkLab() {
  const shots = await Promise.all([true, false].map(async (sky) => {
    const { page, errors } = await open('&looklab', { sky }, quiet);
    await advance(page, 300, 100);
    want(!errors.length, `look lab, sky ${sky ? 'on' : 'off'}: no errors ${errors.join('; ')}`);
    return pixels(page, `lab-${sky ? 'on' : 'off'}`);
  }));
  want(differ(shots[0], shots[1]) === 0, `the look lab is the same with the switch on or off (${differ(shots[0], shots[1]).toFixed(2)}% of pixels differ)`);
}

try {
  await Promise.all([...PRESETS.map(checkPreset), checkLive()]);
  await checkLab();
} catch (err) { problems.push(String(err)); console.error(err); } finally { await browser.close(); server.close(); }
console.log(problems.length ? `${problems.length} problems` : 'all good');
process.exit(problems.length ? 1 : 0);

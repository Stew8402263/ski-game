// Performance checks in Chrome (checks only). There's no graphics chip here,
// so it never says how fast the phone is: it counts, times the game's own
// code, and looks for anything that could make one frame late.
//   node scripts/graphics/perf.mjs [--only=hitches|folds|lost|memory|levels] [--out=folder for pictures]
//     hitches  new shaders, big uploads and slow code while playing everything (add --long for whole runs, 2 minutes)
//     folds    every way of folding and turning, while skiing, in the air and on the gondola
//     lost     the graphics go away and come back, or don't
//     memory   what's held in graphics memory in each layout
//     levels   what each quality level draws
import fs from 'node:fs';
import { LAYOUTS, serveRepo, launch, openPage, waitFor, flags } from '../look/browser.mjs';
import { createPilot } from '../mountain/pilot.mjs';
import { ROUTES, routeLine } from '../mountain/lines.mjs';
import { layout as L, toWorld } from '../../src/world/mountain/layout.js';
import { checkScreen, setUp, ski, watchGl, watchMemory } from './perf-page.mjs';

const { opts } = flags(process.argv.slice(2));
if (opts.out) fs.mkdirSync(opts.out, { recursive: true });
const server = await serveRepo(), browser = await launch();
/** @type {string[]} */ const problems = [];
const want = (/** @type {boolean} */ ok, /** @type {string} */ what) => { if (!ok) problems.push(what); return ok ? 'ok' : 'PROBLEM'; };

/** @param {keyof typeof LAYOUTS} name @param {{ graphics?: Record<string, unknown>, dsf?: number }} [o] */
async function open(name, o = {}) {
  const own = await browser.createBrowserContext(), [width, height] = LAYOUTS[name];
  const { page, errors } = await openPage(/** @type {any} */ (own), 'about:blank', { width, height, dsf: o.dsf, graphics: o.graphics });
  await page.evaluateOnNewDocument(watchGl);
  await page.evaluateOnNewDocument(watchMemory);
  await page.goto(server.url + 'index.html?probe', { waitUntil: 'load' });
  await waitFor(page, 'window.__probe && window.__probePlay');
  await page.evaluate(setUp);
  return { page, errors, close: async () => { for (const e of errors) problems.push(e); await own.close(); } };
}
const start = () => /** @type {HTMLElement} */ (document.querySelector('#start-screen .menu-btn.primary')).click();
const frames = (/** @type {import('puppeteer-core').Page} */ page, /** @type {string} */ what, /** @type {number} */ n) => page.evaluate((w, k) => { for (let i = 0; i < k; i++) /** @type {any} */ (window).__frame(w); }, what, n);
/** Folds or turns the phone, and waits until the page has noticed. @param {import('puppeteer-core').Page} page @param {readonly number[]} to @param {number} [dsf] */
async function size(page, [width, height], dsf = 1) {
  await page.setViewport({ width, height, deviceScaleFactor: dsf });
  await page.waitForFunction((w, h) => innerWidth === w && innerHeight === h, { polling: 20 }, width, height);
  await new Promise((r) => setTimeout(r, 60));
}
const pilot = createPilot.toString();
/** The game's own route to the gondola's door. */
const toLift = () => { const z = toWorld(L.gondola.bottom).z; return [40, 20, 0, -3, -6].map((d) => ({ x: 0, z: z + d })); };

/** Skis everything while watching for new shaders, big uploads and slow code. */
async function hitches() {
  const { page, close } = await open('inner-upright', { graphics: { skyPreset: 'golden' } });
  await frames(page, 'start screen', 30);
  await page.evaluate(start);
  const run = (/** @type {Record<string, unknown>} */ o) => page.evaluate(ski, /** @type {any} */ ({ src: pilot, limit: 40, from: false, ...o }));
  const down = await run({ line: routeLine(Object.keys(ROUTES)[0]), what: 'Mountain view', limit: opts.long ? 120 : 45, from: true });
  await run({ line: toLift(), what: 'to the lift', from: true });
  await frames(page, 'gondola', 240);
  await page.evaluate(() => { const c = /** @type {any} */ (document.getElementById('game')); c.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 3, bubbles: true, clientX: 200, clientY: 300 })); c.dispatchEvent(new PointerEvent('pointerup', { pointerId: 3, bubbles: true, clientX: 200, clientY: 300 })); });
  await frames(page, 'gondola arrives', 20);
  await page.evaluate(() => document.getElementById('cam-btn')?.click());
  await frames(page, 'camera switch', 5);
  const chase = await run({ line: routeLine(Object.keys(ROUTES)[1]), what: 'Front view', limit: opts.long ? 60 : 30, from: true });
  // Dropped onto its head: a real crash, the tumble, and getting up again.
  const crash = await page.evaluate(() => {
    const w = /** @type {any} */ (window);
    w.__probePlay.goTo(60, -230);
    const s = w.__probe();
    Object.assign(s, { y: s.y + 8, vx: 0, vy: 0, vz: -14, airborne: true, tricked: true, airTime: 0.3, qx: 1, qy: 0, qz: 0, qw: 0 });
    let down = 0;
    for (let i = 0; i < 300; i++) { w.__frame('crash'); if (w.__probe().fallTimer > 0) down++; }
    return down;
  });
  want(crash > 0, 'the crash did not happen');
  for (const [what, to] of /** @type {const} */ ([['fold', 'outer-upright'], ['unfold', 'inner-upright'], ['turn', 'inner-sideways'], ['turn back', 'inner-upright']])) {
    await size(page, LAYOUTS[to]);
    await frames(page, what, 20);
  }
  /** @type {{ what: string, ms: number, links: number, kb: number, made: number, across: number, down: number }[]} */
  const log = await page.evaluate('__log');
  console.log('runs:', JSON.stringify({ down, chase, framesLyingDown: crash }), log.length, 'frames');
  const say = (/** @type {typeof log[number]} */ f) => `  ${f.ms.toFixed(1).padStart(6)} ms  ${f.what.padEnd(16)} new shaders ${f.links}, new buffers ${f.made}, sent ${f.kb.toFixed(0)} KB, at ${f.across} across, ${f.down} down`;
  console.log('frames with new shaders:');
  for (const f of log.filter((v) => v.links)) console.log(say(f));
  console.log('slowest:');
  for (const f of [...log].sort((a, b) => b.ms - a.ms).slice(0, 14)) console.log(say(f));
  for (const what of new Set(log.map((f) => f.what))) {
    const of = log.filter((f) => f.what === what), ms = of.map((f) => f.ms).sort((a, b) => a - b), kb = of.map((f) => f.kb).sort((a, b) => a - b);
    console.log(what.padEnd(16), `${of.length} frames, code ${ms[ms.length >> 1].toFixed(2)} ms typical, ${ms[Math.floor(ms.length * 0.99)].toFixed(1)} slowest 1%; sent ${kb[kb.length >> 1].toFixed(0)} KB typical, ${kb[kb.length - 1].toFixed(0)} most`);
  }
  const late = log.filter((f) => f.links && f.what !== 'start screen');
  console.log('no new shaders while playing:', want(!late.length, `${late.length} frames compiled shaders while playing`));
  await close();
}

/** Every way from one layout to another, while skiing, in the air with a trick going, and on the gondola. */
async function folds() {
  const { page, close } = await open('inner-upright', { dsf: 2 }), all = { ...LAYOUTS, 'outer-sideways': [678, 382] };
  const names = /** @type {(keyof typeof all)[]} */ (Object.keys(all));
  // One walk that takes each of the 12 ways once, starting and ending on the inner screen.
  const walk = ['inner-upright', 'outer-upright', 'inner-sideways', 'outer-sideways', 'inner-upright', 'inner-sideways', 'outer-upright', 'outer-sideways', 'inner-sideways', 'inner-upright', 'outer-sideways', 'outer-upright', 'inner-upright'];
  want(new Set(walk.slice(1).map((v, i) => walk[i] + v)).size === names.length * (names.length - 1), 'the walk misses a way');
  await page.evaluate(start);
  await frames(page, 'start', 5);
  const things = () => page.evaluate(() => { const w = /** @type {any} */ (window), m = w.__probeRenderer.info.memory; return { textures: m.textures, geometries: m.geometries, held: w.__held.size, mb: [...w.__held.values()].reduce((a, v) => a + v.bytes, 0) / 1e6 }; });
  for (const where of ['skiing', 'in the air', 'on the gondola']) {
    /** @type {string[]} */ const bad = [];
    const before = await things();
    if (where === 'on the gondola') {
      await page.evaluate(ski, { src: pilot, line: toLift(), limit: 20, what: where, from: true });
      await frames(page, where, 30);
    }
    for (const [i, name] of walk.slice(1).entries()) {
      if (where === 'skiing') await page.evaluate((k) => { const w = /** @type {any} */ (window); if (k % 4 === 0) w.__probePlay.goTo(60, -230); for (let n = 0; n < 40; n++) w.__frame('skiing'); }, i);
      if (where === 'in the air') {
        // Up in the air off a jump of its own, spinning.
        await page.evaluate(() => {
          const w = /** @type {any} */ (window), s = w.__probe();
          if (document.documentElement.dataset.layout === 'outer-sideways') return;
          w.__probePlay.goTo(60, -230);
          Object.assign(w.__probe(), { y: s.y + 14, vy: 6, vx: 0, vz: -12, airborne: true, airTime: 0.3 });
          w.__touch('pointerdown', 1);
          for (let n = 0; n < 12; n++) w.__frame('air');
        });
      }
      // A thumb is held through the fold, except on the gondola, where a tap skips to the top.
      const was = await page.evaluate((hold) => { const w = /** @type {any} */ (window); if (hold && document.documentElement.dataset.layout !== 'outer-sideways') { w.__touch('pointerup', 1); w.__touch('pointerdown', -1); } w.__gl.views.clear(); return JSON.stringify({ ...w.__probe(), landed: null }); }, where !== 'on the gondola');
      await size(page, all[/** @type {keyof typeof all} */ (name)], 2);
      await frames(page, name, 1);
      for (const b of await page.evaluate(checkScreen, was, name === 'outer-sideways', walk[i] === 'outer-sideways', where === 'on the gondola')) bad.push(`${where}, ${walk[i]} to ${name}: ${b}`);
      if (where === 'on the gondola') want(await page.evaluate(() => !!(/** @type {any} */ (window).__probePlay.riding.lift)), `${name}: the ride ended`);
    }
    const after = await things();
    // The first time round, the gondola's cabin or a jump may still be new; nothing may grow with the folds.
    if (after.held !== before.held || after.textures !== before.textures || after.geometries !== before.geometries) bad.push(`${where}: left something behind: ${JSON.stringify(before)} then ${JSON.stringify(after)}`);
    problems.push(...bad);
    console.log(`${where}: 12 folds and turns`, bad.length ? 'PROBLEM' : 'ok', JSON.stringify(after));
  }
  await close();
}

/** The graphics go away mid-run and come back; then they go away for good. */
async function lost() {
  const { page, errors, close } = await open('outer-upright', { graphics: { skyPreset: 'golden' } });
  await page.evaluate(start);
  await page.evaluate(ski, { src: pilot, line: routeLine('Homeward'), limit: 9, what: 'ski', from: true });
  const shot = async (/** @type {string} */ name) => {
    const png = await page.screenshot({ type: 'png' });
    if (opts.out) fs.writeFileSync(`${opts.out}/lost-${name}.png`, png);
    return Buffer.from(png).toString('base64');
  };
  const state = () => page.evaluate(() => JSON.stringify({ ...(/** @type {any} */ (window)).__probe(), landed: null }));
  await page.evaluate(() => { const w = /** @type {any} */ (window); w.__skip = false; const css = document.createElement('style'); css.id = 'bare'; css.textContent = 'body > :not(#game) { visibility: hidden !important }'; document.head.append(css); w.__frame('look'); });
  const before = await shot('before'), was = await state();
  await page.evaluate(() => { const w = /** @type {any} */ (window); w.__off = w.__probeRenderer.getContext().getExtension('WEBGL_lose_context'); w.__off.loseContext(); });
  await page.waitForFunction(() => /** @type {any} */ (window).__probeUpkeep.loss.lost);
  await frames(page, 'lost', 40);
  console.log('the skier waits while the picture is gone:', want(await state() === was, 'moved while the picture was gone'));
  await page.evaluate(() => /** @type {any} */ (window).__off.restoreContext());
  await page.waitForFunction(() => !(/** @type {any} */ (window).__probeUpkeep.loss.lost));
  await frames(page, 'back', 1); // the first frame back draws the same moment
  const after = await shot('after');
  await page.evaluate(() => document.getElementById('bare')?.remove());
  console.log('nothing lost:', want(await state() === was, 'the run changed'));
  // Compared as pictures, in the page.
  const off = await page.evaluate(async (a, b) => {
    const read = async (/** @type {string} */ v) => { const i = new Image(); i.src = 'data:image/png;base64,' + v; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d')); x.drawImage(i, 0, 0); return x.getImageData(0, 0, c.width, c.height).data; };
    const [x, y] = await Promise.all([read(a), read(b)]);
    let sum = 0, most = 0;
    for (let i = 0; i < x.length; i++) { const d = Math.abs(x[i] - y[i]); sum += d; most = Math.max(most, d); }
    return { average: sum / x.length, most };
  }, before, after);
  console.log('the same picture comes back:', JSON.stringify(off), want(off.average < 0.01, `the picture came back ${off.average.toFixed(2)} different`));
  await page.evaluate(() => { /** @type {any} */ (window).__skip = true; });
  await frames(page, 'after', 60);
  console.log('and the run carries on:', want(await state() !== was, 'the run did not carry on'));
  for (const e of errors.splice(0)) if (!/context lost/i.test(e)) problems.push(e);
  // For good: a message, then it restarts itself at the same spot.
  const at = await page.evaluate(() => { const s = /** @type {any} */ (window).__probe(); return { x: s.x, z: s.z }; });
  const back = page.waitForNavigation({ timeout: 20000 });
  await page.evaluate(() => /** @type {any} */ (window).__off.loseContext());
  await new Promise((r) => setTimeout(r, 2600));
  const told = await page.evaluate(() => { const e = /** @type {HTMLElement} */ (document.getElementById('picture-lost')); return getComputedStyle(e).display === 'none' ? '' : e.textContent; });
  if (opts.out) await shot('message');
  console.log(`it says "${told}":`, want(!!told?.includes('Bringing it back'), 'no message'));
  await back;
  await waitFor(page, 'window.__probePlay');
  const now = await page.evaluate(() => { const s = /** @type {any} */ (window).__probe(); return { x: s.x, z: s.z, menu: document.querySelector('#pause-menu')?.classList.contains('open') }; });
  console.log('then restarts at the same spot, paused:', want(Math.hypot(now.x - at.x, now.z - at.z) < 1 && now.menu === true, `came back at ${JSON.stringify(now)}, not ${JSON.stringify(at)}`));
  errors.length = 0;
  await close();
}

/** What's held in graphics memory once everything has been drawn, in each layout at the phone's own pixels. */
async function memory() {
  for (const name of /** @type {(keyof typeof LAYOUTS)[]} */ (Object.keys(LAYOUTS))) {
    const { page, close } = await open(name, { dsf: 2 });
    await page.evaluate(start);
    await frames(page, 'start', 3);
    const [list, canvas] = await page.evaluate(() => { const w = /** @type {any} */ (window), c = w.__probeRenderer.domElement; return [[...w.__held.values()], [c.width, c.height]]; });
    /** @type {Map<string, { bytes: number, n: number, kind: string }>} */ const by = new Map();
    for (const v of list) { const e = by.get(v.what) || { bytes: 0, n: 0, kind: v.kind }; e.bytes += v.bytes; e.n++; by.set(v.what, e); }
    const mb = (/** @type {number} */ b) => (b / 1e6).toFixed(2).padStart(7);
    console.log(`\n${name}, screen ${canvas.join(' × ')}: ${mb(canvas[0] * canvas[1] * 4).trim()} MB each time it's held`);
    for (const [k, v] of [...by].sort((a, b) => b[1].bytes - a[1].bytes)) if (v.bytes > 2000) console.log(`${mb(v.bytes)} MB  ${v.n > 1 ? `${v.n} × ` : ''}${k}`);
    const sum = (/** @type {string} */ kind) => list.filter((v) => v.kind === kind).reduce((a, v) => a + v.bytes, 0);
    const total = sum('texture') + sum('picture') + sum('buffer');
    console.log(`textures ${mb(sum('texture')).trim()} MB, smoothed pictures ${mb(sum('picture')).trim()} MB, buffers ${mb(sum('buffer')).trim()} MB; together ${mb(total).trim()} MB`, want(total < 150e6, `${name}: ${mb(total)} MB`));
    const mapped = await page.evaluate(() => {
      const w = /** @type {any} */ (window), sum = () => [...w.__held.values()].reduce((a, v) => a + v.bytes, 0), btn = /** @type {HTMLElement} */ (document.getElementById('map-btn'));
      btn.click();
      for (let i = 0; i < 5; i++) w.__frame('map');
      return sum();
    });
    console.log(`with the map open ${mb(mapped).trim()} MB`, want(mapped < 150e6, `${name}, map open: ${mb(mapped)} MB`));
    await close();
  }
}

/** What each quality level draws from three spots, with pictures if asked. */
async function levels() {
  for (const name of /** @type {const} */ (['inner-upright', 'outer-upright'])) for (const quality of ['high', 'medium', 'low']) {
    const { page, close } = await open(name, { dsf: opts.out ? 1 : 2, graphics: { quality } });
    await page.evaluate(start);
    const out = [];
    for (const [spot, x, z, view] of /** @type {const} */ ([['trees', 60, -230, 'behind'], ['cliff', -150, -205, 'front'], ['wide', 0, -460, 'front']])) {
      await page.evaluate((px, pz, v, wide) => {
        const w = /** @type {any} */ (window), b = /** @type {HTMLElement} */ (document.getElementById('cam-btn'));
        if (b.dataset.view !== v) b.click();
        w.__probeView(wide ? { from: [40, 330, -20], at: [-40, 60, -560], fov: 50 } : null);
        w.__probePlay.goTo(px, pz);
      }, x, z, view, spot === 'wide');
      await frames(page, spot, 30);
      if (opts.out) await page.evaluate(() => { /** @type {any} */ (window).__skip = false; });
      await frames(page, spot, 1);
      if (opts.out) await page.screenshot({ path: /** @type {any} */ (`${opts.out}/${quality}-${spot}-${name}.png`) });
      const d = await page.evaluate(() => { const w = /** @type {any} */ (window); w.__skip = true; const c = w.__probeRenderer.domElement; return { ...w.__probeDraws(), px: `${c.width} × ${c.height}` }; });
      out.push(`${spot} ${d.calls} draws, ${(d.tris / 1000).toFixed(0)}k triangles${spot === 'wide' ? `; ${d.px}` : ''}`);
      want(d.calls <= 150 && d.tris <= 300000, `${name} ${quality} ${spot}: ${d.calls} draws, ${d.tris} triangles`);
    }
    console.log(name.padEnd(14), quality.padEnd(7), out.join('; '));
    await close();
  }
}

const parts = /** @type {Record<string, () => Promise<void>>} */ ({ hitches, folds, lost, memory, levels });
try { for (const [k, f] of Object.entries(parts)) if (!opts.only || opts.only.split(',').includes(k)) await f(); } catch (err) { problems.push(String(/** @type {any} */ (err)?.stack || err)); }
await browser.close();
server.close();
console.log(problems.length ? `\n${problems.length} problem(s):\n${problems.join('\n')}` : '\nAll good.');
process.exit(problems.length ? 1 : 0);

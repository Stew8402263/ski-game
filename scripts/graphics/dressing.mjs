// Checks the mountain's dressing in the real game (checks only): opens it at
// spots along the off-run lines, takes pictures from both cameras, counts
// draw calls and triangles, and makes sure every tree and boulder that's drawn
// is one you can crash into, in the same place, and stands on the snow. Also draws a map from above.
//   node scripts/graphics/dressing.mjs <outdir> [--layouts=inner-upright] [--spots=glades] [--graphics=splat:0] [--map-only]
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { LAYOUTS, serveRepo, launch, openPage, waitFor, advance, flags } from '../look/browser.mjs';
import { tuningDefaults } from '../../src/config/tuning.js';
import { buildMountain } from '../../src/world/mountain/mountain-build.js';
import { savedDressing } from '../../src/world/mountain/dressing/saved.js';
import { STONES } from '../../src/world/mountain/dressing/shapes.js';

const { opts, rest } = flags(process.argv.slice(2)), outDir = rest[0] || 'out';
fs.mkdirSync(outDir, { recursive: true });
const M = buildMountain(tuningDefaults), D = M.dressing, saved = savedDressing;
if (!D || !saved) throw new Error('No dressing fits this mountain. Run: node scripts/bake/dressing.mjs');

/** @typedef {{ name: string, x: number, z: number, view: 'mountain' | 'chase' }} Spot */
/** Places to look at: the middle of each line's free ground, the first clearing, and each kicker's run-in. @returns {Spot[]} */
function spots() {
  /** @type {Spot[]} */ const out = [];
  for (const l of /** @type {NonNullable<typeof saved>} */ (saved).lines) {
    const free = [];
    for (let i = 0; i < l.points.length; i += 2) if (M.protectedAt(l.points[i], l.points[i + 1]) <= 0) free.push([l.points[i], l.points[i + 1]]);
    for (const [k, view] of /** @type {[number, 'mountain' | 'chase'][]} */ ([[0.3, 'chase'], [0.6, 'mountain']])) {
      const [x, z] = free[Math.floor(free.length * k)];
      out.push({ name: `${l.name.replace(' ', '')}-${view}`, x, z, view });
    }
  }
  const T = /** @type {NonNullable<typeof saved>} */ (saved).tiles, clearing = T.map.indexOf(T.names.indexOf('clearing').toString(16));
  if (clearing >= 0) out.push({ name: 'clearing', x: M.hf.xMin + (clearing % T.nx + 0.5) * T.size, z: M.hf.zMin + (Math.floor(clearing / T.nx) + 0.6) * T.size, view: 'mountain' });
  /** @type {NonNullable<typeof saved>} */ (saved).kickers.forEach((k, i) => out.push({ name: `kicker${i + 1}`, x: k.x - k.dx * 12, z: k.z - k.dz * 12, view: 'chase' }));
  return out;
}

/** A plain picture file. @param {string} file @param {number} w @param {number} h @param {Buffer} rgb */
function savePng(file, w, h, rgb) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let j = 0; j < h; j++) rgb.copy(raw, j * (w * 3 + 1) + 1, j * w * 3, (j + 1) * w * 3);
  const chunk = (/** @type {string} */ name, /** @type {Buffer} */ data) => {
    const head = Buffer.alloc(4), body = Buffer.concat([Buffer.from(name), data]), sum = Buffer.alloc(4);
    head.writeUInt32BE(data.length); sum.writeUInt32BE(/** @type {any} */ (zlib).crc32(body) >>> 0);
    return Buffer.concat([head, body, sum]);
  };
  const size = Buffer.alloc(13);
  size.writeUInt32BE(w, 0); size.writeUInt32BE(h, 4); size[8] = 8; size[9] = 2;
  fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', size), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}

const TILE_COLORS = /** @type {Record<string, number[]>} */ ({
  open: [235, 240, 255], sparse: [205, 225, 190], glade: [120, 200, 120], dense: [40, 120, 60], edge: [170, 190, 95], rocks: [190, 160, 130],
  cliff: [150, 80, 70], kicker: [255, 60, 60], clearing: [255, 240, 90], run: [140, 175, 235], bank: [150, 190, 170], bare: [200, 200, 200],
});

/** The mountain from above, summit at the top, 2 pixels a metre. @param {string} file @param {boolean} withTiles */
function drawMap(file, withTiles) {
  const hf = M.hf, q = 2, w = Math.round((hf.xMax - hf.xMin) * q), h = Math.round((hf.zMax - hf.zMin) * q), px = Buffer.alloc(w * h * 3), n = { x: 0, y: 1, z: 0 };
  const T = /** @type {NonNullable<typeof saved>} */ (saved).tiles;
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const x = hf.xMax - (i + 0.5) / q, z = hf.zMax - (j + 0.5) / q;
      hf.normalAt(x, z, n);
      const light = 0.75 + 0.75 * (n.x * 0.5 - n.z * 0.3);
      const k = Math.min(T.nz - 1, Math.floor((z - hf.zMin) / T.size)) * T.nx + Math.min(T.nx - 1, Math.floor((x - hf.xMin) / T.size));
      const c = withTiles ? TILE_COLORS[T.names[parseInt(T.map[k], 16)]] : M.onRun(x, z) ? [170, 195, 240] : [238, 240, 248];
      for (let r = 0; r < 3; r++) px[(j * w + i) * 3 + r] = Math.max(0, Math.min(255, c[r] * light));
    }
  }
  const dot = (/** @type {number} */ x, /** @type {number} */ z, /** @type {number} */ r, /** @type {number[]} */ c) => {
    const ci = (hf.xMax - x) * q, cj = (hf.zMax - z) * q, s = r * q;
    for (let j = Math.max(0, Math.floor(cj - s)); j <= Math.min(h - 1, cj + s); j++) for (let i = Math.max(0, Math.floor(ci - s)); i <= Math.min(w - 1, ci + s); i++) if (Math.hypot(i - ci, j - cj) <= s) px.set(c, (j * w + i) * 3);
  };
  const d = /** @type {NonNullable<typeof D>} */ (D), R = d.rocks, t = d.trees, looks = /** @type {Float32Array} */ (t.looks);
  for (let i = 0; i < R.count; i++) dot(R.data[i * 5], R.data[i * 5 + 1], Math.max(0.6, R.data[i * 5 + 3]), R.kinds?.[i] ? [60, 40, 40] : [130, 110, 110]);
  for (let i = 0; i < t.count; i++) dot(t.data[i * 4], t.data[i * 4 + 1], 1.1 * t.data[i * 4 + 3], looks[i * 5] >= 0 ? [60, 110, 90] : [[10, 80, 20], [60, 140, 170], [150, 90, 40]][looks[i * 5 + 4]]);
  if (withTiles) for (const l of /** @type {NonNullable<typeof saved>} */ (saved).lines) for (let i = 0; i < l.points.length; i += 2) dot(l.points[i], l.points[i + 1], 0.9, [255, 120, 0]);
  savePng(file, w, h, px);
}
drawMap(path.join(outDir, 'map-tiles.png'), true);
drawMap(path.join(outDir, 'map-trees.png'), false);
console.log(`maps: ${path.join(outDir, 'map-tiles.png')}, map-trees.png`);
if (opts['map-only']) process.exit(0);

/** @type {Record<string, unknown>} */ const graphics = {};
for (const pair of (opts.graphics || '').split(',').filter(Boolean)) { const [k, v] = pair.split(':'); graphics[k] = v === '0' ? false : v === '1' ? true : v; }
const layouts = /** @type {(keyof typeof LAYOUTS)[]} */ (opts.layouts ? opts.layouts.split(',') : ['inner-upright']);
const only = opts.spots?.split(','), places = spots().filter((s) => !only || only.some((o) => s.name.includes(o)));
const server = await serveRepo(), browser = await launch();
let failed = false;

/** What's drawn now: the foot and size of every copy of every tree and stone. @param {import('puppeteer-core').Page} page */
const drawn = (page) => page.evaluate(() => {
  /** @type {number[][]} */ const out = [];
  /** @type {any} */ (window).__probeScene.traverse((/** @type {any} */ o) => {
    if (!o.isInstancedMesh || !o.userData.dressing) return;
    const a = o.instanceMatrix.array;
    for (let i = 0; i < o.count; i++) out.push([o.userData.dressing === 'trees' ? -1 : o.userData.kind, a[i * 16 + 12], a[i * 16 + 13], a[i * 16 + 14], Math.hypot(a[i * 16 + 4], a[i * 16 + 5], a[i * 16 + 6])]);
  });
  return out;
});

try {
  for (const name of layouts) {
    const [width, height] = LAYOUTS[name], own = await browser.createBrowserContext();
    const { page, errors } = await openPage(/** @type {any} */ (own), server.url + 'index.html?probe', { width, height, hideVersion: true, graphics });
    await waitFor(page, 'window.__probe && window.__probePlay');
    await page.evaluate(() => {
      const w = /** @type {any} */ (window), gl = /** @type {any} */ (WebGL2RenderingContext.prototype);
      for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) { const real = gl[k]; gl[k] = function draw(/** @type {any[]} */ ...a) { if (!w.__skipDraw) real.apply(this, a); }; }
      /** @type {HTMLElement} */ (document.querySelector('#start-screen .menu-btn.primary')).click();
    });
    for (const s of places) {
      await page.evaluate((x, z, v) => {
        const w = /** @type {any} */ (window), btn = /** @type {HTMLElement} */ (document.getElementById('cam-btn'));
        if (btn.dataset.view !== v) btn.click();
        w.__probePlay.goTo(x, z);
        w.__skipDraw = true;
      }, s.x, s.z, s.view);
      await advance(page, 1100, 100);
      await page.evaluate(() => { /** @type {any} */ (window).__skipDraw = false; });
      await advance(page, 100, 100);
      await page.screenshot({ path: /** @type {any} */ (path.join(outDir, `${s.name}-${name}.jpg`)), type: 'jpeg', quality: 88 });
      const n = await page.evaluate(() => /** @type {any} */ (window).__probeDraws());
      const things = await drawn(page);
      let ghosts = 0, floating = 0;
      for (const [kind, x, y, z, size] of things) {
        if (kind >= 0 && !STONES[kind].solid) continue;
        if (y > M.hf.heightAt(x, z) + 0.05) floating++;
        const reach = kind < 0 ? 0.3 : (STONES[kind].wide - STONES[kind].reach) * size + 0.3;
        if (!M.shape.treesNear?.(x, z, reach).length) ghosts++;
      }
      if (ghosts || floating || n.calls > 150 || n.tris > 300000) failed = true;
      console.log(`${s.name}-${name}`.padEnd(38), `${n.calls} draws, ${(n.tris / 1000).toFixed(0)}k triangles, ${things.length} trees and stones drawn, ${ghosts} not in the crash list, ${floating} floating`);
    }
    if (errors.length) { failed = true; console.error(name, errors.join('\n')); }
    await own.close();
  }
} catch (err) { failed = true; console.error(err); } finally { await browser.close(); server.close(); }
process.exit(failed ? 1 : 0);

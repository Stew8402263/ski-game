// Checks the deep powder snow in Chrome (checks only): GMA's colours in sun
// and shade, no pure white, blue shade, glints only near you and towards the
// sun, no more shimmer than the plain snow, ski tracks lit on one side and
// dark on the other, and switches that leave nothing behind and make no new
// shader. The tracks are made up here, so this needs nothing from fx/carve/.
// All of it takes several minutes; each part named by --only about one (its beginning is enough: live = all five).
//   node scripts/graphics/snowlook.mjs [picture folder] [--only=morning,midday,golden,glints,shimmer-powder,shimmer-run,tracks,live-all,live-splat,live-clipmap,live-ibl,live-sky] [--dsf=1]
import fs from 'node:fs';
import { serveRepo, launch, openPage, waitFor, advance, flags } from '../look/browser.mjs';

const { opts, rest } = flags(process.argv.slice(2)), out = rest[0];
if (out) fs.mkdirSync(out, { recursive: true });
const only = opts.only?.split(',');
const server = await serveRepo(), browser = await launch(), B = /** @type {any} */ (globalThis).Buffer;
let failed = false;
const want = (/** @type {boolean} */ ok, /** @type {string} */ what) => { console.log(ok ? 'ok     ' : 'PROBLEM', what); if (!ok) failed = true; };

/** GMA's snow, from LOOK.md. */
const GMA = { sun: [0x80, 0x86, 0xa8], shade: [0x44, 0x66, 0x92] };
const SKIES = { morning: 'iblMorning', midday: 'iblMidday', golden: 'iblGolden' };
/** Open powder and trees, and the middle of a groomed run, as in shots.mjs. */
const SPOTS = { trees: [60, -230], midrun: [230, -170] };

/** @param {number[]} c sRGB 0..255, to CIELAB */
function lab(c) {
  const l = c.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : Math.pow((v / 255 + 0.055) / 1.055, 2.4)));
  const f = (/** @type {number} */ t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const x = f((0.4124 * l[0] + 0.3576 * l[1] + 0.1805 * l[2]) / 0.95047), y = f(0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2]), z = f((0.0193 * l[0] + 0.1192 * l[1] + 0.9505 * l[2]) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
/** How different two colours look (as compare.mjs): 2 is barely visible. @param {number[]} a @param {number[]} b */
const deltaE = (a, b) => { const p = lab(a), q = lab(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
const hex = (/** @type {number[]} */ c) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');

/**
 * Opens the game past its start screen, without buttons, falling snow or noise.
 * @param {Record<string, unknown>} graphics @param {Record<string, number>} [tuning] @param {number[]} [size]
 */
async function open(graphics, tuning = {}, size = [500, 500]) {
  const own = await browser.createBrowserContext(), dsf = Number(opts.dsf || 1);
  const { page, errors } = await openPage(/** @type {any} */ (own), `${server.url}index.html?probe`, {
    width: size[0], height: size[1], dsf, hideVersion: true, graphics: { quality: 'high', rays: false, ...graphics },
    tuning: { 'lookFlakes.count': 0, 'lookBlur.amount': 0, 'lookGrade.dither': 0, 'lookGrade.vignette': 0, ...tuning },
  });
  await waitFor(page, 'window.__probePlay');
  await page.evaluate(() => /** @type {HTMLElement} */ (document.querySelector('#start-screen .menu-btn.primary')).click());
  await page.addStyleTag({ content: 'body > :not(canvas) { visibility: hidden !important; }' });
  const pixels = async (/** @type {string} */ name = '') => {
    await advance(page, 34, 17);
    const png = await page.screenshot({ encoding: 'base64' });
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
  };
  /** Changes a slider while `fn` runs. @param {string} key @param {number} value @param {() => Promise<Uint8Array>} fn */
  const during = async (key, value, fn) => {
    const put = (/** @type {number} */ v) => page.evaluate(async (k, to) => {
      const path = './src/config/tuning.js', { tuning } = await import(path), [a, b] = k.split('.'), was = tuning[a][b];
      tuning[a][b] = to;
      return was;
    }, key, v);
    const was = await put(value), got = await fn();
    await put(was);
    return got;
  };
  let held = false;
  /** Holds the pause button: the Graphics Test panel opens, and the skier waits. */
  async function hold() {
    if (held) return;
    held = true;
    const b = await page.evaluate(() => { const r = /** @type {HTMLElement} */ (document.getElementById('pause-btn')).getBoundingClientRect(); return [r.x + 20, r.y + 20]; });
    await page.addStyleTag({ content: '#pause-btn, #pause-btn * { visibility: visible !important; opacity: 0; }' });
    await page.mouse.move(b[0], b[1]);
    await page.mouse.down();
    await new Promise((r) => setTimeout(r, 800));
    await page.mouse.up();
    await advance(page, 80, 16);
  }
  /** Stands at a spot with one of the game's two cameras, and holds the camera there. @param {number[]} at @param {string} view 'behind' or 'front' */
  const stand = async (at, view = 'behind') => {
    await page.evaluate((x, z, v) => {
      const w = /** @type {any} */ (window), btn = /** @type {HTMLElement} */ (document.getElementById('cam-btn'));
      if (btn.dataset.view !== v) btn.click();
      w.__probeView(null);
      w.__probePlay.goTo(x, z);
    }, at[0], at[1], view);
    await advance(page, 1000, 100);
    await page.evaluate(() => {
      const c = /** @type {any} */ (window).__probeCam(), e = c.matrixWorld.elements;
      /** @type {any} */ (window).__probeView({ from: [e[12], e[13], e[14]], at: [e[12] - e[8] * 9, e[13] - e[9] * 9, e[14] - e[10] * 9], fov: c.fov });
    });
    await hold();
  };
  /** A camera `up` metres over the snow at a spot, tipped towards a direction on the level. @param {number[]} at @param {number[]} from @param {number} [fov] */
  const look = (at, from, fov = 40) => page.evaluate((a, f, v) => {
    const w = /** @type {any} */ (window), y = w.__probeGround(a[0], a[1]);
    w.__probeView({ from: [a[0] + f[0], y + f[1], a[1] + f[2]], at: [a[0], y, a[1]], fov: v });
  }, at, from, fov);
  return { page, errors, pixels, during, stand, look, close: () => own.close() };
}

const grey = (/** @type {Uint8Array} */ d, /** @type {number} */ i) => 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];

/** One time of day: sun and shade on each kind of snow. @param {string} sky */
async function colours(sky) {
  const p = await open({ skyPreset: sky }), group = SKIES[/** @type {keyof typeof SKIES} */ (sky)];
  /** @type {Record<string, { n: number, sum: number[], white: number, dark: number }>} */ const got = {};
  for (const [spot, at] of Object.entries(SPOTS)) {
    await p.stand(at);
    const lit = await p.pixels(`${sky}-${spot}`);
    // The same moment without the sun, with black snow, and with black groomed and icy snow, tells them apart.
    const dark = await p.during(`${group}.sun`, 0, () => p.pixels()), none = await p.during('lookSnow.color', 0, () => p.pixels());
    const run = await p.during('snowlook.groomedColor', 0, () => p.pixels()), ice = await p.during('snowlook.iceColor', 0, () => p.pixels());
    for (let i = 0; i < lit.length; i += 4) {
      const a = grey(lit, i), sun = a - grey(dark, i);
      if (a - grey(none, i) < a * 0.35 || a - grey(ice, i) > 8) continue; // not snow, or icy
      const kind = sun > a * 0.22 ? (a - grey(run, i) > a * 0.3 ? 'sunny groomed' : 'sunny powder') : sun < a * 0.05 ? 'shade' : '';
      if (!kind) continue;
      const g = got[kind] ||= { n: 0, sum: [0, 0, 0], white: 0, dark: 255 };
      g.n++;
      for (let c = 0; c < 3; c++) g.sum[c] += lit[i + c];
      if (Math.min(lit[i], lit[i + 1], lit[i + 2]) >= 250) g.white++;
      g.dark = Math.min(g.dark, a);
    }
  }
  /** @type {Record<string, number[]>} */ const mean = {};
  for (const [kind, g] of Object.entries(got)) {
    const c = mean[kind] = g.sum.map((v) => v / g.n), aim = kind === 'shade' ? GMA.shade : GMA.sun, off = deltaE(c, aim);
    if (sky === 'morning') want(off < 3, `${sky}: ${kind} ${hex(c)}, GMA ${hex(aim)}: ΔE ${off.toFixed(1)}`);
    else console.log('       ', `${sky}: ${kind} ${hex(c)} (GMA's morning: ΔE ${off.toFixed(1)})`);
    want(g.white === 0, `${sky}: ${kind}: no pure white`);
  }
  const s = mean.shade, l = mean['sunny powder'];
  want(s[2] - s[0] > 35 && s[2] / s[0] > 1.25 * (l[2] / l[0]) && got.shade.dark > 45, `${sky}: shade is blue (blue ${(s[2] / s[0]).toFixed(2)} × red, ${(l[2] / l[0]).toFixed(2)} in the sun), and its darkest spot (${got.shade.dark.toFixed(0)}) is far from black`);
  want(deltaE(s, l) > 10, `${sky}: sun and shade are clearly apart (ΔE ${deltaE(s, l).toFixed(0)})`);
  want(!p.errors.length, `${sky}: no errors ${p.errors.join('; ').slice(0, 600)}`);
  await p.close();
}

/** Glints: only near you, and only towards the sun (it stands to the right, +x, in the morning). */
async function glints() {
  const p = await open({ skyPreset: 'morning' }, { 'snowlook.glintShare': 0.5 });
  const spot = [-66, -262];
  await p.stand(spot);
  const count = async (/** @type {number[]} */ from, /** @type {string} */ name) => {
    await p.look(spot, from);
    // Without glints just before and just after: where those two differ, a gondola cabin's shadow went by.
    const plain = () => p.during('powder.sparkle', 0, () => p.pixels()), before = await plain(), on = await p.pixels(name), after = await plain();
    let n = 0;
    for (let i = 0; i < on.length; i += 4) if (Math.abs(grey(before, i) - grey(after, i)) < 4 && grey(on, i) - Math.max(grey(before, i), grey(after, i)) > 12) n++;
    return n;
  };
  const near = await count([-7, 3.5, 0], 'glints-towards'), away = await count([7, 3.5, 0], 'glints-away'), far = await count([-70, 35, 0], 'glints-far');
  want(near > 40, `glints: ${near} pixels towards the sun`);
  want(away < near * 0.03, `glints: ${away} with the sun behind you`);
  want(far === 0, `glints: ${far} far off`);
  await p.close();
}

/** What flickered: the plain snow's, then the powder's. @type {Record<string, number[]>} */
const jumps = {};
/**
 * Glides the camera down the hill and measures how much each picture jumps away from the average of its neighbours:
 * from the game's two cameras a few centimetres and a skier's 13 cm (8 m/s at 60 fps) at a time, and from low down and far off.
 * @param {string} place @param {number[]} at @param {boolean} on with the deep powder snow, or plain
 */
async function glides(place, at, on) {
  const p = await open(on ? {} : { powder: false, carve: false });
  const glide = async (/** @type {string} */ name, /** @type {number} */ step, /** @type {(i: number) => Promise<unknown>} */ move) => {
    const three = [];
    for (let i = 0; i < 3; i++) { await move(-i * step); three.push(await p.pixels(i || !on ? '' : `glide-${name.replace(/\W+/g, '-')}`)); }
    let s = 0;
    for (let i = 0; i < three[0].length; i++) if (i % 4 < 3) s += Math.abs(three[1][i] - (three[0][i] + three[2][i]) / 2);
    (jumps[name] ||= [])[on ? 1 : 0] = s / (three[0].length * 0.75);
  };
  for (const view of ['behind', 'front']) {
    await p.stand(at, view);
    const slide = (/** @type {number} */ z) => p.page.evaluate((d) => {
      const w = /** @type {any} */ (window), c = w.__probeCam(), e = c.matrixWorld.elements, v = w.__held ||= [e[12], e[13], e[14], e[8], e[9], e[10], c.fov];
      // Down the slope with the ground, as the game's camera goes.
      const from = [v[0], v[1] + w.__probeGround(v[0], v[2] + d) - w.__probeGround(v[0], v[2]), v[2] + d];
      w.__probeView({ from, at: [from[0] - v[3] * 9, from[1] - v[4] * 9, from[2] - v[5] * 9], fov: v[6] });
    }, z);
    await p.page.evaluate(() => { /** @type {any} */ (window).__held = null; });
    for (const step of [0.03, 0.13]) await glide(`${place}, ${view}, ${step * 100} cm`, step, slide);
  }
  for (const [name, from] of Object.entries({ low: [-10, 5, 12], far: [-60, 45, 90] })) await glide(`${place}, ${name}, 3 cm`, 0.03, (z) => p.look([at[0], at[1] + z], from));
  await p.close();
}
/** Plain snow first, then powder. @param {string} place @param {number[]} at */
async function shimmer(place, at) {
  await glides(place, at, false);
  await glides(place, at, true);
  for (const [name, [was, now]] of Object.entries(jumps)) if (name.startsWith(place)) want(now < was * 1.35 + 0.25, `flicker while gliding, ${name}: ${now.toFixed(2)} of 255 (plain snow ${was.toFixed(2)})`);
}

/**
 * Puts made-up ski tracks into the snow-depth map: a straight one down the
 * hill through `at`, or S-turns. A groove 40 cm wide with a 30 cm berm on each side.
 * @param {import('puppeteer-core').Page} page @param {number[]} at @param {boolean} turns
 */
const press = (page, at, turns) => page.evaluate(async (x0, z0, s) => {
  const w = /** @type {any} */ (window), three = 'three', THREE = await import(three), path = './src/fx/carve/press.js', P = await import(path);
  const n = P.PRESS_SIZE, cx = P.pressCorner(x0), cz = P.pressCorner(z0), data = new Uint16Array(n * n * 2), half = THREE.DataUtils.toHalfFloat;
  const line = (/** @type {number} */ z) => (s ? x0 + 4 * Math.sin((z - z0) / 4.2) : x0), smooth = THREE.MathUtils.smoothstep;
  for (let j = 0; j < n; j++) {
    const z = cz + (j + 0.5) * P.PRESS_TEXEL, bend = s ? Math.hypot(1, (4 / 4.2) * Math.cos((z - z0) / 4.2)) : 1;
    for (let i = 0; i < n; i++) {
      const d = Math.abs(cx + (i + 0.5) * P.PRESS_TEXEL - line(z)) / bend;
      if (d > 0.6) continue;
      data[(j * n + i) * 2] = half(1 - smooth(d, 0.06, 0.24));
      data[(j * n + i) * 2 + 1] = half(smooth(d, 0.16, 0.32) * (1 - smooth(d, 0.32, 0.55)));
    }
  }
  const map = new THREE.DataTexture(data, n, n, THREE.RGFormat, THREE.HalfFloatType);
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  /** @type {Set<any>} */ const seen = new Set();
  w.__probeScene.traverse((/** @type {any} */ o) => {
    const u = o.material && !Array.isArray(o.material) && w.__probeRenderer.properties.get(o.material).uniforms;
    if (u?.uPressMap) seen.add(u);
  });
  for (const u of seen) {
    // The game writes these every frame: hold them.
    Object.defineProperty(u.uPress, 'value', { configurable: true, get: () => map, set() {} });
    const v = new THREE.Vector4();
    for (const [k, n] of Object.entries({ x: cx, y: cz, z: 1 / P.PRESS_SPAN, w: 1 })) Object.defineProperty(v, k, { get: () => n, set() {} });
    Object.defineProperty(u.uPressMap, 'value', { configurable: true, get: () => v, set() {} });
  }
  return seen.size;
}, at[0], at[1], turns);

/** Average brightness across a straight track that runs down the picture: the snow beside it, and its brightest and darkest lines. @param {Uint8Array} d */
function across(d) {
  const n = Math.sqrt(d.length / 4), cols = new Array(n).fill(0);
  for (let j = n * 0.3; j < n * 0.7; j++) for (let i = 0; i < n; i++) cols[i] += grey(d, (Math.floor(j) * n + i) * 4) / (n * 0.4);
  const side = [...cols.slice(n * 0.1, n * 0.3), ...cols.slice(n * 0.7, n * 0.9)], flat = side.reduce((a, v) => a + v, 0) / side.length;
  const mid = cols.slice(n * 0.35, n * 0.65), hi = Math.max(...mid), lo = Math.min(...mid);
  return { flat, hi, lo, sunFirst: mid.indexOf(hi) < mid.indexOf(lo) };
}

/** Tracks: a bright wall and a dark one in the sun, faint in the shade, less on groomed snow, and none with the switch off. */
async function tracks() {
  const p = await open({ skyPreset: 'morning' });
  const say = (/** @type {ReturnType<typeof across>} */ a) => `snow ${a.flat.toFixed(0)}, bright wall ${a.hi.toFixed(0)}, dark wall ${a.lo.toFixed(0)}`;
  /** @type {Record<string, ReturnType<typeof across>>} */ const got = {};
  for (const [name, at] of Object.entries({ powder: [40, -255], groomed: [228, -182] })) {
    await p.stand(at);
    await p.look(at, [0, 14, 0.01], 30);
    const before = across(await p.pixels()), sets = await press(p.page, at, false);
    want(sets > 0, `${name}: the snow reads the snow-depth map`);
    got[name] = across(await p.pixels(`track-${name}`));
    got[`${name}, shade`] = across(await p.during('iblMorning.sun', 0, () => p.pixels(`track-${name}-shade`)));
    console.log('       ', `${name}: without a track: ${say(before)}`);
    for (const k of [name, `${name}, shade`]) console.log('       ', `${k}: ${say(got[k])}`);
  }
  const { powder, groomed } = got, shade = got['powder, shade'];
  want(powder.hi - powder.flat > 14 && powder.flat - powder.lo > 14, 'powder: one wall is clearly brighter than the snow, the other darker (GMA: 125, 150 and 100)');
  // The sun is on the right, so it lights the wall on the left, which faces it.
  want(powder.sunFirst, 'powder: the bright wall is the one facing the sun');
  want(shade.hi - shade.lo > 5 && shade.hi - shade.lo < powder.hi - powder.lo, 'powder: a track still shows in the shade, more faintly');
  want(groomed.hi - groomed.lo < powder.hi - powder.lo, 'groomed: shallower than in powder');
  if (out) {
    for (const [name, at] of Object.entries({ powder: [40, -255], groomed: [228, -182] })) {
      await p.stand(at);
      await press(p.page, at, true);
      await p.pixels(`turns-${name}`);
      await p.look(at, [-3, 9, 9], 50);
      await p.pixels(`turns-${name}-low`);
      await p.during('iblMorning.sun', 0, () => p.pixels(`turns-${name}-shade`));
    }
  }
  want(!p.errors.length, `tracks: no errors ${p.errors.join('; ').slice(0, 600)}`);
  await p.close();
}

/** The switches, live: each changes the picture, makes no new shader, and leaves nothing behind. @param {Record<string, boolean>} more switches to set besides */
async function live(more) {
  const { page, errors, pixels, stand, close } = await open({ powder: false, gma: false, carve: false, ...more }, {}, [382, 678]);
  const what = Object.keys(more)[0] ? ` (with ${Object.keys(more)[0]} off)` : '';
  await stand(SPOTS.trees);
  const flip = (/** @type {string} */ id) => page.evaluate((t) => /** @type {HTMLElement} */ (document.querySelector(`[data-tech="${t}"]`)).click(), id);
  const shaders = () => page.evaluate(() => /** @type {any} */ (window).__probeRenderer.info.programs.length);
  const apart = (/** @type {Uint8Array} */ x, /** @type {Uint8Array} */ y) => { let s = 0; for (let i = 0; i < x.length; i++) if (i % 4 < 3) s += Math.abs(x[i] - y[i]); return s / (x.length * 0.75); };
  await pixels();
  const off = await pixels(), still = [await pixels(), await pixels(), await pixels()], had = await shaders();
  // The skier breathes and cabins glide by: the 16-pixel squares that change by themselves, and those next to them, don't count.
  const wide = 382 * Number(opts.dsf || 1), across16 = Math.ceil(wide / 16);
  const squares = (/** @type {Uint8Array} */ x) => { const at = new Set(); for (let i = 0; i < x.length; i++) if (x[i] !== off[i]) at.add(Math.floor(((i >> 2) % wide) / 16) + Math.floor((i >> 2) / wide / 16) * across16); return at; };
  const moving = new Set(still.flatMap((x) => [...squares(x)]).flatMap((k) => [-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => k + dx + dy * across16))));
  for (const id of ['powder', 'gma']) {
    await flip(id);
    const on = await pixels(id === 'powder' || !what ? '' : `without-${Object.keys(more)[0]}`);
    await flip(id);
    const again = await pixels();
    if (!(id === 'gma' && 'sky' in more)) want(apart(off, on) > 0.5, `${id}${what}: changes the picture (by ${apart(off, on).toFixed(1)} of 255)`);
    const left = [...squares(again)].filter((k) => !moving.has(k)).length;
    want(left === 0 && apart(off, again) < 0.05, `${id}${what}: off again gives exactly the old picture (${left} squares differ; ${moving.size} move by themselves)`);
  }
  want(await shaders() === had, `switching${what} made no new shader (${had})`);
  want(!errors.length, `switching${what}: no errors ${errors.join('; ').slice(0, 600)}`);
  await close();
}

/** @type {[string, () => Promise<void>][]} */
const all = [['morning', () => colours('morning')], ['midday', () => colours('midday')], ['golden', () => colours('golden')], ['glints', glints], ['shimmer-powder', () => shimmer('powder', [40, -255])], ['shimmer-run', () => shimmer('run', [228, -182])], ['tracks', tracks],
  ['live-all', () => live({})], ...['splat', 'clipmap', 'ibl', 'sky'].map((k) => /** @type {[string, () => Promise<void>]} */ ([`live-${k}`, () => live({ [k]: false })]))];
const jobs = all.filter(([k]) => !only || only.some((/** @type {string} */ o) => k.startsWith(o)));
if (!jobs.length) { console.error(`--only: one or more of ${all.map(([k]) => k).join(', ')}`); failed = true; }
try {
  // Three at a time: more only wait for each other.
  await Promise.all([0, 1, 2].map(async () => { while (jobs.length) await /** @type {typeof all[number]} */ (jobs.shift())[1](); }));
} catch (err) { failed = true; console.error(err); } finally { await browser.close(); server.close(); }
process.exit(failed ? 1 : 0);

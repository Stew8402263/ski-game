// Checks the pressed-in ski tracks in Chrome by reading the snow-depth map
// back: two grooves where the skis went, berms outside them, nothing in the
// air, after a Rewind or back at the top, no streak after a teleport, nothing
// swimming as the map moves, and the same every time. About a minute.
//   node scripts/graphics/carve.mjs [picture folder]   (the folder gets the map drawn as lit snow)
import fs from 'node:fs';
import { serveRepo, launch, openPage, waitFor, advance } from '../look/browser.mjs';
import { PRESS_SIZE, PRESS_SPAN, PRESS_TEXEL } from '../../src/fx/carve/press.js';
import { carvePicture } from './carve-picture.mjs';

const out = process.argv[2];
if (out) fs.mkdirSync(out, { recursive: true });
const server = await serveRepo(), browser = await launch();
/** @type {string[]} */ const problems = [];
const want = (/** @type {boolean} */ ok, /** @type {string} */ what) => { console.log(ok ? 'ok     ' : 'PROBLEM', what); if (!ok) problems.push(what); };
/** @typedef {import('puppeteer-core').Page} Page */
/** @typedef {{ x: number, z: number, w: number, tex: Float32Array, version: number, s: any, cost: any, time: number }} Map64 */

const [WIDTH, HEIGHT] = [867, 669], FRAME = 1000 / 60;

/** Opens the game with every draw to the screen left out, so only the map is drawn. @param {string} [query] @param {Record<string, unknown>} [graphics] @param {Record<string, number>} [tuning] */
async function open(query = '', graphics = {}, tuning = {}) {
  const own = await browser.createBrowserContext();
  const { page, errors } = await openPage(/** @type {any} */ (own), `${server.url}index.html?probe${query}`, { width: WIDTH, height: HEIGHT, graphics, tuning });
  await waitFor(page, 'window.__probe && window.__probeCarve');
  await page.evaluate(() => {
    const w = /** @type {any} */ (window), r = w.__probeRenderer;
    // Only the map itself is drawn (and the little picture that makes its shader ready).
    const real = r.render.bind(r);
    r.render = (/** @type {any} */ scene, /** @type {any} */ camera) => { if (!w.__onlyMap || r.getRenderTarget() === w.__probeCarve.target) real(scene, camera); };
    const b = /** @type {HTMLElement} */ (document.querySelector('#start-screen .menu-btn.primary'));
    b.click();
  });
  await advance(page, 50, 25);
  await page.evaluate(() => { /** @type {any} */ (window).__onlyMap = true; });
  return { page, errors };
}

/** The map as it is now. @param {Page} page @returns {Promise<Map64>} */
async function read(page) {
  const r = await page.evaluate((size) => {
    const w = /** @type {any} */ (window), c = w.__probeCarve, t = c.target;
    const p = c.press.uPressMap.value;
    let s = '';
    if (t) {
      const px = new Uint16Array(size * size * 2);
      w.__probeRenderer.readRenderTargetPixels(t, 0, 0, size, size, px);
      const bytes = new Uint8Array(px.buffer);
      for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
    }
    return { x: p.x, z: p.y, w: p.w, tex: btoa(s), version: c.strips.version, s: { ...w.__probe() }, cost: { ...c.cost }, time: w.__probeFeel.tracks.time };
  }, PRESS_SIZE);
  const raw = /** @type {any} */ (globalThis).Buffer.from(r.tex, 'base64'), tex = new Float32Array(PRESS_SIZE * PRESS_SIZE * 2);
  for (let i = 0; i < raw.length / 2; i++) tex[i] = half(raw.readUInt16LE(i * 2));
  return { ...r, tex };
}
/** A 16-bit float. @param {number} h */
function half(h) {
  const e = (h >> 10) & 31, f = h & 1023, v = e === 0 ? f / 16777216 : e === 31 ? Infinity : (1 + f / 1024) * 2 ** (e - 15);
  return h & 0x8000 ? -v : v;
}
/** Groove and berm at a place, read smoothly like the snow's shader. @param {Map64} m @param {number} x @param {number} z */
function at(m, x, z) {
  const u = (x - m.x) / PRESS_TEXEL - 0.5, v = (z - m.z) / PRESS_TEXEL - 0.5, i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j;
  if (!m.w || i < 0 || j < 0 || i >= PRESS_SIZE - 1 || j >= PRESS_SIZE - 1) return [0, 0];
  return [0, 1].map((c) => {
    const t = (/** @type {number} */ a, /** @type {number} */ b) => m.tex[((j + b) * PRESS_SIZE + i + a) * 2 + c];
    return (t(0, 0) * (1 - fu) + t(1, 0) * fu) * (1 - fv) + (t(0, 1) * (1 - fu) + t(1, 1) * fu) * fv;
  });
}
const sum = (/** @type {Map64} */ m) => { let n = 0; if (m.w) for (const v of m.tex) n += v; return n; };

/** Skis `ms`, writing down the way as drawn. @param {Page} page @param {number} ms @returns {Promise<{ x: number, z: number, vx: number, vz: number, airborne: boolean, turn: number, speed: number }[]>} */
const ski = (page, ms) => page.evaluate((total, step) => {
  const w = /** @type {any} */ (window), path = [];
  for (let t = 0; t < total; t += step) {
    w.__advance(step, step);
    const s = w.__probe(), c = w.__probeCarve.at;
    path.push({ x: c.x, z: c.z, vx: s.vx, vz: s.vz, airborne: s.airborne, turn: s.turnRate, speed: s.speed });
  }
  return path;
}, ms, FRAME);
/** Holds one or both sides, by touch, while something happens. @param {Page} page @param {number[]} sides @param {() => Promise<any>} during */
async function hold(page, sides, during) {
  const touch = (/** @type {string} */ type) => page.evaluate((t, xs, y) => {
    xs.forEach((x, i) => (t === 'pointerdown' ? /** @type {HTMLElement} */ (document.getElementById('game')) : window)
      .dispatchEvent(new PointerEvent(t, { pointerId: 7 + i, clientX: x, clientY: y, bubbles: true, pointerType: 'touch' })));
  }, type, sides.map((v) => v * WIDTH), HEIGHT * 0.8);
  await touch('pointerdown');
  const r = await during();
  await touch('pointerup');
  return r;
}
const goTo = (/** @type {Page} */ page, /** @type {number} */ across, /** @type {number} */ down) => page.evaluate((x, z) => /** @type {any} */ (window).__probePlay.goTo(x, z), -across, -down);
const picture = async (/** @type {Page} */ page, /** @type {Map64} */ m, /** @type {string} */ name, /** @type {number} */ metres = 24) => { if (out) await carvePicture(page, m, `${out}/${name}.png`, metres); };

/** @typedef {Awaited<ReturnType<typeof open>>} Opened */

/** Grooves, berms, turns. @param {Opened} o */
async function checkSkiing({ page, errors }) {
  await goTo(page, -60, 230);
  let path = await ski(page, 1600);
  let m = await read(page);
  await picture(page, m, 'straight', 16);
  want(m.w === 1 && m.cost.draws === 1, `skiing: one draw, ${m.cost.tris} triangles, ${m.s.speed.toFixed(1)} m/s, powder ${m.s.powder.toFixed(2)}`);

  // Straight on: the two skis, and the snow beside and between them.
  const gap = 0.2, seen = path.slice(20, -8);
  const across = (/** @type {typeof path[number]} */ p, /** @type {number} */ side) => { const v = Math.hypot(p.vx, p.vz); return at(m, p.x - (p.vz / v) * side, p.z + (p.vx / v) * side); };
  const mean = (/** @type {number} */ side, /** @type {number} */ c) => seen.reduce((a, p) => a + across(p, side)[c], 0) / seen.length;
  const least = (/** @type {number} */ side, /** @type {number} */ c) => Math.min(...seen.map((p) => across(p, side)[c]));
  want(least(-gap, 0) > 0.4 && least(gap, 0) > 0.4, `a groove under each ski all the way: at least ${least(-gap, 0).toFixed(2)} and ${least(gap, 0).toFixed(2)}`);
  want(mean(0, 0) < (0.35 + 0.35 * m.s.powder) * mean(gap, 0) && mean(0, 1) > 0.1, `a ridge between them: groove ${mean(0, 0).toFixed(2)}, pushed up ${mean(0, 1).toFixed(2)}`);
  want(mean(-0.45, 1) > 0.25 && mean(0.45, 1) > 0.25 && mean(0.45, 0) < 0.02, `berms outside them: ${mean(-0.45, 1).toFixed(2)} and ${mean(0.45, 1).toFixed(2)}`);
  want(mean(-0.85, 0) + mean(-0.85, 1) + mean(0.85, 0) + mean(0.85, 1) < 0.01, 'untouched snow further out');

  // Turns.
  for (const [name, side] of /** @type {[string, number][]} */ ([['left', 0.15], ['right', 0.85]])) {
    const bend = await hold(page, [side], () => ski(page, 1000));
    m = await read(page);
    await picture(page, m, `turn-${name}`);
    // From when the skis have tipped over: just after the turn before, they're still on the other edges.
    const hard = bend.slice(36, -8), out2 = name === 'left' ? 1 : -1; // the outside of the turn: + is the skier's right
    const avg = (/** @type {number} */ d, /** @type {number} */ c) => hard.reduce((a, p) => a + across(p, d * out2)[c], 0) / hard.length;
    want(avg(gap, 0) > 0.75, `turn to the ${name} at ${m.s.speed.toFixed(1)} m/s: outside groove ${avg(gap, 0).toFixed(2)}, inside ${avg(-gap, 0).toFixed(2)}`);
    // The highest of the berm on each side: where it is depends on how wide the groove got.
    const berm = (/** @type {number} */ d) => hard.reduce((a, p) => a + Math.max(...[0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8].map((k) => across(p, k * d)[1])), 0) / hard.length;
    want(berm(out2) > 1.5 * berm(-out2), `more snow outside the turn: ${berm(out2).toFixed(2)} against ${berm(-out2).toFixed(2)}`);
  }
  path = await hold(page, [0.15, 0.85], () => ski(page, 700));
  await picture(page, await read(page), 'after-both-held');

  // The same place keeps its value wherever the map is: move only its middle.
  const still = await read(page);
  const shifted = await page.evaluate(() => {
    const w = /** @type {any} */ (window), c = w.__probeCarve, p = w.__probe();
    c.update({ x: p.x + 3.21, y: p.y, z: p.z - 5.43 }, true);
    return true;
  }) && await read(page);
  let worst = 0, n = 0;
  const di = Math.round((shifted.x - still.x) / PRESS_TEXEL), dj = Math.round((shifted.z - still.z) / PRESS_TEXEL);
  for (let j = 100; j < 900; j++) for (let i = 100; i < 900; i++) for (let c = 0; c < 2; c++) {
    const a = still.tex[(j * PRESS_SIZE + i) * 2 + c], b = shifted.tex[((j - dj) * PRESS_SIZE + i - di) * 2 + c];
    if (a || b) { n++; worst = Math.max(worst, Math.abs(a - b)); }
  }
  want(di !== 0 && dj !== 0 && n > 5000 && worst < 0.01, `nothing swims: the map moved ${di} × ${dj} points, and ${n} values changed by ${worst.toFixed(4)} at most`);
  want(!errors.length, `no errors ${errors.join('; ').slice(0, 400)}`);
}

/** Rewind, teleports, the top, the switch, age. @param {Opened} o */
async function checkComings({ page, errors }) {
  await page.evaluate(() => /** @type {any} */ (window).__probeFeel.tracks.clear());
  await goTo(page, -60, 120);
  const began = await page.evaluate(() => /** @type {any} */ (window).__probeFeel.tracks.time);
  const first = await ski(page, 2700);
  const later = await hold(page, [0.15], () => ski(page, 500)).then(async (a) => a.concat(await ski(page, 1700)));
  const full = await read(page), way = [...first, ...later];
  await picture(page, full, 'rewind-before', 60);
  await page.evaluate(() => /** @type {HTMLElement} */ (document.getElementById('rewind-btn')).dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })));
  await ski(page, 180);
  await picture(page, await read(page), 'rewind-during', 60);
  // On until the playback is over and they ski again (the playback jumps back metres at a time).
  let last = await ski(page, 1000 / 60), before = last;
  for (let i = 0; i < 40; i++) {
    before = last;
    last = await ski(page, 1000 / 60);
    if ((last[0].x - before[0].x) * last[0].vx + (last[0].z - before[0].z) * last[0].vz > 0) break;
  }
  const back = await read(page);
  await picture(page, back, 'rewind-after', 60);
  // Which place on the way they're back at, and what's beside each place before and after it.
  let here = 0;
  way.forEach((p, i) => { if (Math.hypot(p.x - last[0].x, p.z - last[0].z) < Math.hypot(way[here].x - last[0].x, way[here].z - last[0].z)) here = i; });
  const beside = (/** @type {Map64} */ m, /** @type {typeof way[number]} */ p) => { const v = Math.hypot(p.vx, p.vz) || 1; return at(m, p.x - (p.vz / v) * 0.2, p.z + (p.vx / v) * 0.2)[0]; };
  const gone = way.slice(here).filter((p) => Math.hypot(p.x - way[here].x, p.z - way[here].z) > 2);
  want(gone.length > 60 && Math.max(...gone.map((p) => beside(full, p))) > 0.5 && Math.max(...gone.map((p) => beside(back, p))) === 0,
    `Rewind takes back the track ahead: ${gone.length} places, over ${Math.hypot(way[here].x - full.s.x, way[here].z - full.s.z).toFixed(0)} m, most left ${Math.max(...gone.map((p) => beside(back, p))).toFixed(2)}`);
  const kept = way.slice(60, here - 1).filter((p) => !p.airborne).map((p) => beside(back, p));
  want(Math.min(...kept) > 0.5, `and keeps the track behind, ${kept.length} places (at least ${Math.min(...kept).toFixed(2)})`);
  const again = await ski(page, 500), joined = await read(page);
  await picture(page, joined, 'rewind-on', 60);
  const line = [...way.slice(here - 20, here), ...again.slice(0, -3)].map((p) => beside(joined, p));
  want(Math.min(...line) > 0.5, `and goes on from there without a break (at least ${Math.min(...line).toFixed(2)})`);

  // A teleport 40 m along: nothing in between.
  const a = joined.s;
  await page.evaluate((x, z) => /** @type {any} */ (window).__probePlay.goTo(x, z), a.x + 14, a.z - 12);
  await ski(page, 300);
  const far = await read(page), b = far.s, across = [];
  for (let k = 0.15; k < 0.85; k += 0.01) across.push(at(far, a.x + 14 * k, a.z - 12 * k)[0]);
  await picture(page, far, 'teleport', 40);
  want(Math.hypot(b.x - a.x, b.z - a.z) > 8 && across.filter((g) => g > 0).length < 5, `a teleport leaves no streak (${across.filter((g) => g > 0).length} of ${across.length} places crossed old track)`);

  // The switch.
  const flip = (/** @type {boolean} */ on) => page.evaluate((v2) => { const w = /** @type {any} */ (window); w.__probeCarve.update(w.__probeCarve.at, v2); }, on);
  await flip(false);
  const off = await read(page);
  want(off.w === 0 && off.cost.draws === 0 && !(await page.evaluate(() => !!/** @type {any} */ (window).__probeCarve.target)), 'switched off: nothing drawn, no memory used');
  await flip(true);
  const on = await read(page);
  let same = true;
  for (let i = 0; i < on.tex.length; i++) if (on.tex[i] !== far.tex[i]) { same = false; break; }
  want(on.w === 1 && same, 'switched on again: the very same map');

  // Losing the graphics for a moment.
  await page.evaluate(() => /** @type {any} */ (window).__probeRenderer.forceContextLoss());
  await new Promise((go) => setTimeout(go, 300));
  await page.evaluate(() => /** @type {any} */ (window).__probeRenderer.forceContextRestore());
  await new Promise((go) => setTimeout(go, 500));
  await flip(true);
  const returned = await read(page);
  want(returned.w === 1 && returned.tex.every((v, i) => v === on.tex[i]), 'the graphics lost and back again: the very same map');

  // Growing old, against the sums on paper: the track's life is set so that one place has reached each age.
  const spot = first[90], young = beside(on, spot), ages = [];
  for (const share of [0.2, 0.5, 0.7, 0.9, 1.05]) {
    const left = await page.evaluate(async (k, laid) => {
      const w = /** @type {any} */ (window), { tuning } = await import(/** @type {any} */ ('./src/config/tuning.js')), was = tuning.tracks.fadeTime, c = w.__probeCarve;
      tuning.tracks.fadeTime = (w.__probeFeel.tracks.time - laid) / k;
      c.update(c.at, false); c.update(c.at, true);
      tuning.tracks.fadeTime = was;
      return c.left(k);
    }, share, began + 90 / 60);
    ages.push({ share, got: beside(await read(page), spot) / young, left: left[0] });
  }
  want(ages.every((g) => Math.abs(g.got - g.left) < 0.05) && ages[4].got === 0, `fades with age: ${ages.map((g) => `${g.got.toFixed(2)} at ${g.share}`).join(', ')} of its life`);

  // Back to the top.
  await page.evaluate(() => { /** @type {any} */ (window).__probeCarve.strips.lift(); });
  await page.evaluate(() => /** @type {HTMLElement} */ (document.getElementById('pause-btn')).click());
  await page.evaluate(() => /** @type {HTMLElement} */ (document.querySelector('[data-act="restart"]')).click());
  await advance(page, 40, 20);
  const top = await read(page);
  let most = 0;
  for (let j = 0; j < PRESS_SIZE; j++) for (let i = 0; i < PRESS_SIZE; i++) {
    const x = top.x + (i + 0.5) * PRESS_TEXEL - top.s.x, z = top.z + (j + 0.5) * PRESS_TEXEL - top.s.z;
    if (Math.hypot(x, z) > 3) most = Math.max(most, top.w * top.tex[(j * PRESS_SIZE + i) * 2]);
  }
  want(most === 0 && Math.hypot(top.s.x - first[0].x, top.s.z - first[0].z) > 20, `back at the top: a clean map (only the skis' own mark), most elsewhere ${most.toFixed(2)}`);
  want(!errors.length, `no errors ${errors.join('; ').slice(0, 400)}`);
}

/** A jump on the test slope. @param {Opened} o @param {boolean} look check it too @returns {Promise<Float32Array>} the map afterwards */
async function jump({ page, errors }, look) {
  let path = await ski(page, 5000);
  path = path.concat(await hold(page, [0.2, 0.8], () => ski(page, 200)));
  for (let i = 0; i < 40 && !path.some((p) => p.airborne); i++) path = path.concat(await ski(page, 200));
  for (let i = 0; i < 30 && path[path.length - 1].airborne; i++) path = path.concat(await ski(page, 100));
  path = path.concat(await ski(page, 500));
  const m = await read(page);
  if (look) {
    await picture(page, m, 'jump', 40);
    const start = path.findIndex((p) => p.airborne), end = path.findIndex((p, i) => i > start && !p.airborne);
    const flying = path.slice(start, end).filter((p) => [path[start], path[end]].every((e) => Math.hypot(p.x - e.x, p.z - e.z) > 1.2));
    const mark = (/** @type {{ x: number, z: number }} */ p) => Math.max(...[-0.4, -0.2, 0, 0.2, 0.4].map((d) => at(m, p.x + d, p.z)[0] + at(m, p.x + d, p.z)[1]));
    want(flying.length > 4 && Math.max(...flying.map(mark)) === 0, `test slope: nothing under the jump (${flying.length} frames well clear of the snow's edge)`);
    want(mark(path[end + 6]) > 0.6 && mark(path[start - 12]) > 0.4, `and track before it (${mark(path[start - 12]).toFixed(2)}) and after it (${mark(path[end + 6]).toFixed(2)})`);
  }
  want(!errors.length, `test slope: no errors ${errors.join('; ').slice(0, 400)}`);
  return m.tex;
}

/** The rarer kinds, laid with made-up moves side by side: a sideways skid, braking, a hard landing, a fall, a crossing. And the cost of a long, fast run. @param {Opened} o */
async function checkKinds({ page, errors }) {
  const m = await page.evaluate(() => {
    const w = /** @type {any} */ (window), tracks = w.__probeFeel.tracks, idle = { ...w.__probe(), airborne: false, crashed: false, rail: -1, fallTimer: 0, turnRate: 0, edge: 0, slip: 0, skid: 0, sideSpeed: 0, brake: 0, powder: 0 };
    tracks.clear();
    /** @param {number} x @param {number} z @param {number} way @param {number} frames @param {(i: number) => any} moves */
    const line = (x, z, way, frames, moves) => {
      tracks.lift();
      for (let i = 0; i < frames; i++) {
        const { across = 0, dent = 0, ...o } = moves(i), s = { ...idle, vx: Math.sin(way) * 10, vz: -Math.cos(way) * 10, heading: way + across, slip: -across, ...o };
        if (dent) tracks.stamp(dent);
        x += s.vx / 60; z += s.vz / 60;
        s.x = x; s.z = z;
        tracks.update({ x, y: w.__probeGround(x, z), z }, s, 1 / 60, true);
      }
    };
    line(-7, 5, 0, 60, () => ({}));
    line(-3, 5, 0, 60, () => ({ across: 1.2 }));
    line(1, 5, 0, 60, () => ({ brake: 1 }));
    line(4, 5, 0, 60, (i) => ({ airborne: i > 15 && i < 35, dent: i === 35 ? 0.55 : 0 }));
    line(7, 5, 0, 60, (i) => ({ fallTimer: i > 10 ? 1 : 0, crashed: i > 10, airborne: i > 45 }));
    line(10, 5, 0, 60, () => ({ powder: 1 }));
    line(-9, 2, Math.PI / 2, 60, () => ({}));
    w.__probeCarve.update({ x: 0, z: 0 }, true);
  }).then(() => read(page));
  m.s.x = m.s.z = 0;
  await picture(page, m, 'kinds', 18);
  /** Deepest groove, highest berm on each side, and width, across a track at x. @param {number} x @param {number} z */
  const cut = (x, z) => {
    const rows = [z - 0.2, z - 0.1, z, z + 0.1, z + 0.2], over = (/** @type {number} */ d, /** @type {number} */ c) => rows.reduce((a, q) => a + at(m, x + d, q)[c], 0) / rows.length;
    const ds = Array.from({ length: 61 }, (_, i) => (i - 30) / 25), deep = Math.max(...ds.map((d) => over(d, 0)));
    const side = (/** @type {number} */ k) => Math.max(...ds.filter((d) => d * k > 0.35).map((d) => over(d, 1)));
    return { deep, middle: over(0, 0), wide: ds.filter((d) => over(d, 0) > deep / 2 || over(d, 0) > 0.2).length / 25, left: side(-1), right: side(1) };
  };
  const plain = cut(-7, 0), skid = cut(-3, 0), brake = cut(1, 0), land = cut(4, -1.6), fall = cut(7, 0);
  want(skid.wide > 1.4 * plain.wide && skid.deep < plain.deep && skid.middle > 0.15 && skid.left > 1.5 * skid.right, `sideways skid: ${skid.wide.toFixed(2)} m wide (straight ${plain.wide.toFixed(2)}), ${skid.deep.toFixed(2)} deep (${plain.deep.toFixed(2)}), snow ${skid.left.toFixed(2)} on the side it's pushed to, ${skid.right.toFixed(2)} on the other`);
  want(brake.wide > 1.4 * plain.wide && brake.middle > 0.15 && brake.deep < plain.deep, `braking: ${brake.wide.toFixed(2)} m wide, ${brake.deep.toFixed(2)} deep, no ridge`);
  want(land.deep > 1.2 * plain.deep && at(m, 4, 1)[0] + at(m, 4.2, 1)[0] === 0, `a hard landing presses deeper: ${land.deep.toFixed(2)}`);
  want(fall.wide > 1.4 * plain.wide && at(m, 7, -3.6)[0] + at(m, 7.3, -3.6)[0] === 0, 'a fall scrapes one wide mark, which stops where the tumbling starts');
  want(at(m, -6.8, 2)[0] > 0.5 && at(m, -7, 1.8)[0] > 0.5, 'where tracks cross, both are still there');
  const powder = cut(10, 0);
  want(plain.middle < 0.2 * plain.deep, `groomed snow: ${plain.middle.toFixed(2)} deep between the skis, against ${plain.deep.toFixed(2)} under them`);
  want(powder.wide > 1.25 * plain.wide && powder.middle > plain.middle && powder.middle < 0.7 * powder.deep, `powder: ${powder.wide.toFixed(2)} m wide, and ${powder.middle.toFixed(2)} deep between the skis: slumped, still two grooves`);

  // What a frame costs once the track reaches right across the map.
  const long = await page.evaluate(() => {
    const w = /** @type {any} */ (window), tracks = w.__probeFeel.tracks, c = w.__probeCarve, s = { ...w.__probe(), airborne: false, crashed: false, rail: -1, vx: 0, vz: -15, heading: 0 };
    tracks.clear();
    for (let i = 0; i < 360; i++) {
      s.z -= 0.25; s.x = Math.sin(i / 25) * 6;
      tracks.update({ x: s.x, y: 0, z: s.z }, s, 1 / 60, true);
    }
    c.update({ x: s.x, z: s.z }, true);
    const drawn = { ...c.cost };
    c.update({ x: s.x, z: s.z }, true); // the same moment again
    return { drawn, again: { ...c.cost } };
  });
  const full = await read(page);
  let points = 0;
  for (let i = 0; i < full.tex.length; i += 2) if (full.tex[i] || full.tex[i + 1]) points++;
  want(long.drawn.draws === 1 && long.drawn.tris < 600 && long.again.draws === 0, `a long run costs 1 draw, ${long.drawn.tris} triangles and about ${(points / 1000).toFixed(0)} thousand points; nothing when nothing changed`);
  want(!errors.length, `kinds: no errors ${errors.join('; ').slice(0, 400)}`);
}

try {
  // Loading the page takes the longest, so the checks share three of them.
  const mountain = await open();
  await checkSkiing(mountain);
  await checkComings(mountain);
  await mountain.page.browserContext().close();
  const first = await open('&testslope'), map = await jump(first, true);
  await checkKinds(first);
  await first.page.browserContext().close();
  const second = await open('&testslope'), again = await jump(second, false);
  await second.page.browserContext().close();
  want(map.every((v, k) => v === again[k]), 'the same run gives exactly the same map');
} catch (err) { problems.push(String(err)); console.error(err); } finally { await browser.close(); server.close(); }
console.log(problems.length ? `${problems.length} problems` : `all good (${PRESS_SPAN} m map)`);
process.exit(problems.length ? 1 : 0);

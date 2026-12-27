// Checks contact shadows, puffy spray and the haze at the horizon in Chrome:
// every tree and stone near the camera has its soft shadow lying on the snow,
// spray flies to the outside of turns and never starts in the air, the
// switches leave nothing behind, and far snow can melt into exactly the sky
// behind it. About a minute.
//   node scripts/graphics/grounding.mjs [picture folder]
import fs from 'node:fs';
import { serveRepo, launch, openPage, waitFor, advance } from '../look/browser.mjs';

const out = process.argv[2], SIZE = 600;
if (out) fs.mkdirSync(out, { recursive: true });
const server = await serveRepo(), browser = await launch();
/** @type {string[]} */ const problems = [];
const want = (/** @type {boolean} */ ok, /** @type {string} */ what) => { console.log(ok ? 'ok     ' : 'PROBLEM', what); if (!ok) problems.push(what); };
/** @typedef {import('puppeteer-core').Page} Page */
const quiet = { 'lookFlakes.count': 0, 'lookBlur.amount': 0, 'lookGrade.vignette': 0, 'lookGrade.dither': 0 };

/** @param {Record<string, unknown>} graphics @param {number[]} at across, down @param {'behind' | 'front'} view @param {Record<string, number>} [tuning] */
async function open(graphics, at, view, tuning = {}) {
  const own = await browser.createBrowserContext();
  const { page, errors } = await openPage(/** @type {any} */ (own), `${server.url}index.html?probe`, { width: SIZE, height: SIZE, hideVersion: true, graphics: { quality: 'high', ...graphics }, tuning: { ...quiet, ...tuning } });
  await waitFor(page, 'window.__probePlay');
  await page.addStyleTag({ content: 'body > :not(canvas) { visibility: hidden !important; }' });
  await page.evaluate((x, z, v) => {
    const w = /** @type {any} */ (window), gl = /** @type {any} */ (WebGL2RenderingContext.prototype), btn = /** @type {HTMLElement} */ (document.getElementById('cam-btn'));
    for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) { const real = gl[k]; gl[k] = function draw(/** @type {any[]} */ ...a) { if (!w.__skipDraw) real.apply(this, a); }; }
    w.__skipDraw = true;
    /** @type {HTMLElement} */ (document.querySelector('#start-screen .menu-btn.primary')).click();
    if (btn.dataset.view !== v) btn.click();
    w.__probePlay.goTo(x, z);
    w.__probeScene.traverse((/** @type {any} */ o) => {
      if (o.userData.contact) { w.__contact = o.userData.contact; w.__contactMesh = o; }
      if (o.userData.puffs) { w.__puffs = o.userData.puffs; w.__puffMesh = o; }
      if (o.material?.uniforms?.uSunEdge || o.material?.uniforms?.uTop && o.material?.uniforms?.uHorizon) w.__dome = o;
    });
  }, -at[0], -at[1], view);
  return { page, errors };
}

/**
 * Draws one frame and gives its pixels, read from the game's canvas before the
 * browser can clear it. An empty picture stops the check: two of those would
 * look "exactly the same".
 * @param {Page} page @param {string} [name] saves it too
 */
async function pixels(page, name) {
  const url = await page.evaluate(() => {
    const w = /** @type {any} */ (window), canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('game'));
    w.__skipDraw = false;
    w.__advance(40, 40); // long enough for the game's frame cap to let it through
    w.__skipDraw = true;
    const c = document.createElement('canvas');
    c.width = c.height = canvas.clientWidth;
    const g = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'));
    g.drawImage(canvas, 0, 0, c.width, c.height);
    w.__shot = g.getImageData(0, 0, c.width, c.height).data;
    return c.toDataURL('image/png');
  });
  const B = /** @type {any} */ (globalThis).Buffer;
  if (out && name) fs.writeFileSync(`${out}/${name}.png`, B.from(url.split(',')[1], 'base64'));
  const p = /** @type {Uint8Array} */ (B.from(await page.evaluate(() => {
    const d = /** @type {any} */ (window).__shot;
    let s = '';
    for (let i = 0; i < d.length; i += 32768) s += String.fromCharCode(...d.subarray(i, i + 32768));
    return btoa(s);
  }), 'base64'));
  let sum = 0;
  for (let i = 0; i < p.length; i += 4) sum += p[i] + p[i + 1] + p[i + 2];
  if (p.length !== SIZE * SIZE * 4 || sum / (SIZE * SIZE * 3) < 10) throw new Error(`the picture ${name ?? ''} came out empty`);
  return p;
}

/** Contact shadows: under everything, on the snow, and within their budget. */
async function checkContact() {
  const { page, errors } = await open({ contact: true }, [-60, 230], 'behind');
  let trees = 0, stones = 0, worst = 0, tris = 0;
  /** @type {string[]} */ const bare = [];
  for (const [i, at] of [[-60, 230], [150, 205], [-30, 385], [-326, 365], [0, 880], [0, 20]].entries()) {
    // From behind and in front in turn.
    await page.evaluate((x, z, v) => {
      const btn = /** @type {HTMLElement} */ (document.getElementById('cam-btn'));
      if (btn.dataset.view !== v) btn.click();
      /** @type {any} */ (window).__probePlay.goTo(x, z);
    }, -at[0], -at[1], i % 2 ? 'front' : 'behind');
    await advance(page, 600, 100);
    await pixels(page, `contact-${i}`);
    const r = await page.evaluate(() => {
      const w = /** @type {any} */ (window), eye = w.__probeCam().position, C = w.__contact, reach = 40;
      const patches = C.shown.map((/** @type {number} */ id) => ({ id, p: C.patch(id).at }));
      /** The middle of a patch. @param {any} q */
      const middle = (q) => { let x = 0, z = 0; const n = q.id < 0 ? 12 : 1; for (let i = 0; i < n; i++) { x += q.p[i * 3] / n; z += q.p[i * 3 + 2] / n; } return [x, z]; };
      const spots = patches.map((/** @type {any} */ q) => [q.id, ...middle(q)]);
      let off = 0;
      // Everything drawn, buildings included.
      const { index, attributes: { position: p }, drawRange } = w.__contactMesh.geometry;
      for (let i = 0; i < drawRange.count; i++) { const k = index.array[i]; off = Math.max(off, Math.abs(p.getY(k) - w.__probeGround(p.getX(k), p.getZ(k)))); }
      const got = { trees: 0, stones: 0, bare: /** @type {string[]} */ ([]), off, tris: w.__contactMesh.geometry.drawRange.count / 3 };
      w.__probeScene.traverse((/** @type {any} */ o) => {
        const what = o.userData.dressing;
        if (!what || !o.isInstancedMesh) return;
        const m = o.instanceMatrix.array;
        for (let i = 0; i < o.count; i++) {
          const x = m[i * 16 + 12], z = m[i * 16 + 14], size = Math.hypot(m[i * 16], m[i * 16 + 1], m[i * 16 + 2]);
          if (Math.hypot(x - eye.x, z - eye.z) > reach || !size) continue;
          got[/** @type {'trees'} */ (what)]++;
          // A stone's outline needn't be centred on its foot, so it may be some of its size away.
          const near = what === 'trees' ? 0.05 : size * 0.6;
          if (!spots.some((/** @type {number[]} */ s) => (s[0] >= 0) === (what === 'trees') && Math.hypot(s[1] - x, s[2] - z) < near)) got.bare.push(`${what} ${x.toFixed(1)}, ${z.toFixed(1)}`);
        }
      });
      return got;
    });
    trees += r.trees; stones += r.stones; bare.push(...r.bare); worst = Math.max(worst, r.off); tris = Math.max(tris, r.tris);
  }
  want(trees > 50 && stones > 10 && !bare.length, `${trees} trees and ${stones} stones within 40 m of the camera at 6 spots, ${bare.length} without a contact shadow ${bare.slice(0, 4).join('; ')}`);
  want(worst < 0.01, `every corner of every shadow lies on the snow (${(worst * 100).toFixed(2)} cm off at most)`);
  want(tris > 0 && tris <= 12000, `${tris} triangles at most`);
  want(!errors.length, `contact: no errors ${errors.join('; ').slice(0, 400)}`);
  await page.browserContext().close();
}

/** Switching live: each switch changes the picture, and off again is exactly the picture before. */
async function checkSwitches() {
  const { page, errors } = await open({ contact: false, puffs: false, carve: false }, [-60, 230], 'behind');
  await advance(page, 1500, 1000 / 30);
  // The panel holds the skier still.
  await page.evaluate(() => { const b = /** @type {HTMLElement} */ (document.getElementById('pause-btn')); b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1 })); });
  await new Promise((r) => setTimeout(r, 800));
  await page.evaluate(() => { const b = /** @type {HTMLElement} */ (document.getElementById('pause-btn')); b.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 1 })); });
  await advance(page, 3000, 100);
  const differ = (/** @type {Uint8Array} */ a, /** @type {Uint8Array} */ b) => { let n = 0; for (let i = 0; i < a.length; i++) n += Math.abs(a[i] - b[i]); return n / (a.length * 0.75); };
  const press = (/** @type {string} */ id) => page.evaluate((s) => /** @type {HTMLElement} */ (document.querySelector(s)).click(), `[data-tech="${id}"]`);
  const calls = () => page.evaluate(() => /** @type {any} */ (window).__probeDraws().calls);
  // Held still, camera included: nothing may move but what the switches change. The ski tracks fade with time, so they're hidden (and the pressed-in ones, which fade too, are off).
  await page.evaluate(() => {
    const w = /** @type {any} */ (window), c = w.__probeCam(), to = c.getWorldDirection(c.position.clone()).add(c.position);
    w.__probeView({ from: c.position.toArray(), at: to.toArray(), fov: c.fov });
    w.__probeScene.traverse((/** @type {any} */ o) => { if (o.isMesh && [o.material].flat().some((m) => m?.customProgramCacheKey?.().includes('look-grooves'))) o.layers.disableAll(); });
  });
  await pixels(page);
  const shaders = () => page.evaluate(() => /** @type {any} */ (window).__probeRenderer.info.programs.length), had = await shaders();
  const off = await pixels(page, 'contact-off'), before = await calls(), still = differ(off, await pixels(page, 'still'));
  await press('contact');
  const on = await pixels(page, 'contact-on'), during = await calls();
  await press('contact');
  const again = await pixels(page);
  want(still === 0 && differ(off, on) > 0.05 && during - before === 1, `contact shadows change the picture by ${differ(off, on).toFixed(2)} of 255, with ${during - before} draw call`);
  want(differ(off, again) === 0 && await calls() === before, 'switched off: exactly the picture before');
  await press('puffs');
  await page.evaluate(() => { const w = /** @type {any} */ (window), s = w.__probe(); w.__puffs.burst(s.x, s.y, s.z, 90, 3, 1); for (let i = 6; i < w.__puffs.data.length; i += w.__puffs.F) w.__puffs.data[i] = 0.5; }); // the skier waits, so something has to be there to draw: a burst, half a second old
  const puffy = differ(off, await pixels(page, 'puffs-on'));
  want(puffy > 0.05, `puffy spray changes the picture by ${puffy.toFixed(2)} of 255`);
  await press('puffs');
  want(differ(off, await pixels(page)) === 0 && await calls() === before, 'puffy spray on and off again: exactly the picture before');
  want(await shaders() === had, `switching made no new shader (${had})`);
  want(!errors.length, `switches: no errors ${errors.join('; ').slice(0, 400)}`);
  await page.browserContext().close();
}

/** Spray: the outside of the turn, a wall in a drift, dust from a fall but nothing new in the air, gone after a jump cut. */
async function checkSpray() {
  const { page, errors } = await open({ puffs: true }, [-310, 70], 'behind');
  await advance(page, 2500, 1000 / 30);
  let plain = 0;
  /** Pulled inward the thumb drifts; that's the last turn. */
  for (const [side, name, pull] of /** @type {[number, string, number][]} */ ([[0.15, 'left', 0], [0.85, 'right', 0], [0.15, 'left in a drift', 90]])) {
    const hold = (/** @type {string} */ type, across = 0) => page.evaluate((t, x, y) => {
      /** @type {HTMLElement} */ (document.getElementById('game')).dispatchEvent(new PointerEvent(t, { pointerId: 7, clientX: x, clientY: y, bubbles: true, pointerType: 'touch' }));
    }, type, SIZE * side + across, SIZE * 0.7);
    /** @type {number[][]} */ const path = [];
    await hold('pointerdown');
    if (pull) { await advance(page, 1000 / 30, 1000 / 30); await hold('pointermove', pull); }
    for (let i = 0; i < 27; i++) { await advance(page, 1000 / 30, 1000 / 30); path.push(await page.evaluate(() => { const s = /** @type {any} */ (window).__probe(); return [s.x, s.z]; })); }
    await pixels(page, `turn-${name.replaceAll(' ', '-')}`);
    const r = await page.evaluate((p) => {
      const { data, live, F } = /** @type {any} */ (window).__puffs, s = /** @type {any} */ (window).__probe();
      const got = { out: 0, all: 0, kind: s.turn, size: 0, covers: 0 };
      // How many times over the squares would cover the screen: what filling them in costs.
      const q = /** @type {any} */ (window).__puffMesh.geometry, cam = /** @type {any} */ (window).__probeCam(), pos = q.attributes.aPos;
      for (let i = 0; i < q.instanceCount; i++) {
        const tall = pos.getW(i) / (2 * Math.tan((cam.fov * Math.PI) / 360) * Math.hypot(pos.getX(i) - cam.position.x, pos.getY(i) - cam.position.y, pos.getZ(i) - cam.position.z));
        got.covers += (tall * tall) / cam.aspect;
      }
      for (let i = 0; i < live.length; i++) {
        const d = i * F, age = data[d + 6];
        if (!live[i] || data[d + 13] !== 0 || age < 0.1 || age > 0.5) continue; // puffs from this turn that have flown a little
        const k = (1 - Math.exp(-3.4 * age)) / 3.4, x = data[d] + data[d + 3] * k, z = data[d + 2] + data[d + 5] * k;
        let best = 1, near = Infinity;
        for (let j = 1; j < p.length; j++) { const q = Math.hypot(p[j][0] - x, p[j][1] - z); if (q < near) { near = q; best = j; } }
        const ax = p[best][0] - p[best - 1][0], az = p[best][1] - p[best - 1][1], right = (x - p[best][0]) * -az + (z - p[best][1]) * ax;
        got.all++;
        got.size += data[d + 8];
        if (Math.sign(right) === -Math.sign(s.turnRate)) got.out++;
      }
      return got;
    }, path);
    const size = r.size / r.all;
    want(r.all > 12 && r.out / r.all > 0.95 && r.covers < 1, `turning ${name}: ${r.out} of ${r.all} puffs on the outside of the track, ${size.toFixed(2)} m wide, ${r.covers.toFixed(2)} of a screen to fill`);
    if (pull) want(r.kind === 'drift' && size > plain * 1.15, `a drift (${r.kind}) throws bigger ones than a turn (${plain.toFixed(2)} m)`);
    else plain = size;
    await hold('pointerup');
  }
  // Thrown into the air: what's there fades, nothing new is born.
  await page.evaluate(() => { const s = /** @type {any} */ (window).__probe(); s.y += 4; s.vy = 6; s.airborne = true; });
  await advance(page, 400, 1000 / 30);
  const air = await page.evaluate(() => { const { data, live, F } = /** @type {any} */ (window).__puffs; let n = 0; for (let i = 0; i < live.length; i++) if (live[i] && data[i * F + 6] < 0.33) n++; return { n, up: /** @type {any} */ (window).__probe().airborne }; });
  want(air.up && air.n === 0, `in the air: ${air.n} new puffs`);
  const most = await page.evaluate(() => { const w = /** @type {any} */ (window), s = w.__probe(); for (let i = 0; i < 9; i++) w.__puffs.burst(s.x, s.y, s.z, 90, 3, 1); return null; }).then(() => advance(page, 40, 20)).then(() => page.evaluate(() => /** @type {any} */ (window).__puffMesh.geometry.instanceCount));
  want(most > 100 && most <= 520, `nine crashes at once: ${most} squares, shadows included (520 is the most there can be)`);
  await page.evaluate(() => /** @type {any} */ (window).__probePlay.goTo(230, -170));
  await advance(page, 40, 20);
  want(await page.evaluate(() => !(/** @type {any} */ (window).__puffs.live.some((/** @type {number} */ v) => v))), 'after a jump to another place: none left');
  // Into the gondola, and up.
  await page.evaluate(() => { const w = /** @type {any} */ (window), b = [w.__lifts].flat()[0].bottom; w.__probePlay.goTo(b.x, b.z); });
  let rides = 0, some = 0;
  for (let i = 0; i < 40; i++) {
    await advance(page, 250, 125);
    const r = await page.evaluate(() => { const w = /** @type {any} */ (window); return { on: !!w.__probePlay.riding.lift, n: w.__puffs.live.reduce((/** @type {number} */ a, /** @type {number} */ v) => a + v, 0) }; });
    // What the skier threw up on the way in may take two seconds to settle.
    if (r.on && ++rides > 8) some = Math.max(some, r.n);
  }
  want(rides > 12 && some === 0, `riding the gondola for ${(rides / 4).toFixed(0)} s: ${some} puffs`);
  want(!errors.length, `spray: no errors ${errors.join('; ').slice(0, 400)}`);
  await page.browserContext().close();
}

/**
 * How far the snow just under every ridge on the screen is from the sky that would be there without it (0 to 255).
 * @param {Uint8Array} p the picture @param {Uint8Array} bare the same without the sky @param {Uint8Array} sky the same with only the sky
 */
function ridge(p, bare, sky) {
  const steps = [];
  // With the sky hidden, its place is one flat colour (whatever the grade makes of black): the one in the middle of the top row.
  const none = (SIZE / 2) * 4;
  for (let x = 2; x < SIZE - 2; x += 3) {
    let y = 0;
    const open = (/** @type {number} */ q) => { const i = (q * SIZE + x) * 4; return [0, 1, 2].every((k) => Math.abs(bare[i + k] - bare[none + k]) < 4); };
    while (y < SIZE && open(y)) y++;
    if (y < 12 || y > SIZE - 12) continue;
    let most = 0;
    for (let k = 0; k < 3; k++) {
      let d = 0;
      for (let q = 2; q < 6; q++) d += (p[((y + q) * SIZE + x) * 4 + k] - sky[((y + q) * SIZE + x) * 4 + k]) / 4;
      most = Math.max(most, Math.abs(d));
    }
    steps.push(most);
  }
  steps.sort((a, b) => a - b);
  return { n: steps.length, half: steps[Math.floor(steps.length / 2)] ?? 0, most: steps[Math.floor(steps.length * 0.95)] ?? 0 };
}

/** The horizon in every direction. @param {string} preset */
async function checkHorizon(preset) {
  const { page, errors } = await open({ skyPreset: preset, rays: false, contact: false, puffs: false }, [0, 460], 'behind', { 'powder.haze': 1 });
  await advance(page, 300, 100);
  const G = (/** @type {Record<string, number>} */ v) => page.evaluate(async (q) => { const path = './src/config/tuning.js', { tuning } = await import(path); Object.assign(tuning.grounding, q); if ('airMelt' in (tuning.gma ?? {})) tuning.gma.airMelt = q.airMelt; }, v); // GMA colours may have a setting of their own
  /** Draws all of it, all but the sky, or only the sky. */
  const only = (/** @type {'all' | 'ground' | 'sky'} */ v) => page.evaluate((s) => {
    const w = /** @type {any} */ (window);
    w.__masks ??= new Map();
    w.__probeScene.traverse((/** @type {any} */ o) => {
      if (!o.isMesh && !o.isPoints && !o.isLine) return;
      if (!w.__masks.has(o)) w.__masks.set(o, o.layers.mask);
      if (s === 'all' || (s === 'sky') === (o === w.__dome)) o.layers.mask = w.__masks.get(o); else o.layers.disableAll();
    });
  }, v);
  /** @type {Record<string, ReturnType<typeof ridge>[]>} */ const got = { now: [], melted: [] };
  for (const turn of [0, 90, 180, 270]) {
    const a = (turn * Math.PI) / 180;
    await page.evaluate((x, z) => /** @type {any} */ (window).__probeView({ from: [0, 330, -400], at: [x * 100, 330, -400 + z * 100], fov: 60 }), Math.sin(a), -Math.cos(a));
    await only('ground');
    const bare = await pixels(page);
    await only('sky');
    const sky = await pixels(page);
    await only('all');
    for (const [name, set] of /** @type {[string, Record<string, number>][]} */ ([['now', { airMelt: 0 }], ['melted', { airMelt: 1, airMeltFrom: 0, airMeltTo: 50 }]])) {
      await G(set);
      got[name].push(ridge(await pixels(page, `horizon-${preset}-${turn}-${name}`), bare, sky));
    }
  }
  const say = (/** @type {ReturnType<typeof ridge>[]} */ l) => l.map((r) => `${r.half.toFixed(0)} (${r.most.toFixed(0)})`).join(', ');
  const n = got.melted.reduce((s, r) => s + r.n, 0);
  want(n > 100 && got.melted.every((r) => r.most <= 2), `${preset}: with the distance melted, snow at the ridges is this far from the sky behind it: ${say(got.melted)} of 255 in the four directions, typical (nearly the most)`);
  console.log(`        ${preset}: with no melting it is ${say(got.now)}`);
  want(!errors.length, `${preset}: no errors ${errors.join('; ').slice(0, 400)}`);
  await page.browserContext().close();
}

try {
  await Promise.all([checkContact(), checkSwitches(), checkSpray()]);
  await Promise.all(['morning', 'midday', 'golden'].map(checkHorizon));
} catch (err) { problems.push(String(err)); console.error(err); } finally { await browser.close(); server.close(); }
console.log(problems.length ? `${problems.length} problems` : 'all good');
process.exit(problems.length ? 1 : 0);

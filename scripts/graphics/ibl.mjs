// Checks the light from the sky in Chrome, for every sky: no errors, nothing
// lit twice, captured only when the sky changes, sunlit snow keeps its texture
// and isn't clipped, shade is bluer than sunlit snow, reflections show the
// right way round, and the switch leaves nothing behind. About a minute.
//   node scripts/graphics/ibl.mjs [picture folder]
import fs from 'node:fs';
import { serveRepo, launch, openPage, waitFor, advance, holdStill } from '../look/browser.mjs';
import { TECHNIQUES } from '../../src/core/graphics.js';

if (!TECHNIQUES.find((t) => t.id === 'ibl')?.ready) {
  console.error('The "Light from the sky" switch is not marked ready in src/core/graphics.js, so the game cannot turn it on: nothing to check.');
  process.exit(1);
}
const out = process.argv[2];
if (out) fs.mkdirSync(out, { recursive: true });
/** The settings group of each sky (IBL_GROUPS); `plain` is the sliders' sky, with "Real sky" off. */
const SKIES = { morning: 'iblMorning', midday: 'iblMidday', golden: 'iblGolden', plain: 'iblPlain' };
const quiet = { 'lookFlakes.count': 0, 'lookBlur.amount': 0, 'mountain.cabinSpeed': 0 };
const server = await serveRepo(), browser = await launch();
/** @type {string[]} */ const problems = [];
const want = (/** @type {boolean} */ ok, /** @type {string} */ what) => { console.log(ok ? 'ok     ' : 'PROBLEM', what); if (!ok) problems.push(what); };

/** Opens the game past its start screen. @param {Record<string, unknown>} graphics */
async function open(graphics) {
  const own = await browser.createBrowserContext();
  const got = await openPage(/** @type {any} */ (own), `${server.url}index.html?probe`, { width: 669, height: 669, hideVersion: true, graphics: { gma: false, powder: false, ...graphics }, tuning: quiet }); // the sky's own colours; snowlook.mjs checks GMA's
  await waitFor(got.page, 'window.__probePlay');
  await got.page.evaluate(() => /** @type {HTMLElement} */ (document.querySelector('#start-screen .menu-btn.primary')).click());
  return got;
}

/** The game's picture, without buttons, as red, green, blue, alpha. @param {import('puppeteer-core').Page} page @param {string} [name] saves it too */
async function pixels(page, name) {
  await page.addStyleTag({ content: 'body > :not(canvas) { visibility: hidden !important; }' });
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

/** Share of pixels that differ, percent. @param {Uint8Array} a @param {Uint8Array} b */
function differ(a, b) {
  let n = 0;
  for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) n++;
  return (n / (a.length / 4)) * 100;
}
const bright = (/** @type {Uint8Array} */ d, /** @type {number} */ i) => 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];

/** What's lighting the scene, and how often the sky has been captured. @param {import('puppeteer-core').Page} page */
const lights = (page) => page.evaluate(() => {
  /** @type {string[]} */ const on = [];
  let ibl = /** @type {any} */ (null);
  /** @type {any} */ (window).__probeScene.traverse((/** @type {any} */ o) => { if (o.isLight && o.visible) on.push(o.type); if (o.isLightProbe) ibl = o.userData.ibl; });
  return { on: on.sort().join(' + '), version: ibl.version, ms: ibl.ms };
});

/** One sky: lights, captures, and the snow's colours in sun and shade. @param {string} sky @param {string} group */
async function checkSky(sky, group) {
  const { page, errors } = await open({ sky: sky !== 'plain', ibl: true, ...(sky === 'plain' ? { hills: false } : { skyPreset: sky }) }); // plain = the look from before the upgrades, on the ground from then
  // Among the trees, from the high camera: snow in sun and in shade, and no sky in view.
  await page.evaluate(() => {
    const w = /** @type {any} */ (window);
    if (/** @type {HTMLElement} */ (document.getElementById('cam-btn')).dataset.view !== 'behind') document.getElementById('cam-btn')?.click();
    w.__probePlay.goTo(60, -230);
  });
  await advance(page, 1000, 100);
  const l = await lights(page);
  want(l.on === 'DirectionalLight + LightProbe', `${sky}: lit by ${l.on} and nothing else`);
  want(l.version === 1, `${sky}: captured ${l.version} time in 10 frames of skiing`);
  // The same moment with the sun put out tells sun and shade apart (the picture is held).
  await page.evaluate(() => { const c = /** @type {any} */ (window).__probeCam(), e = c.matrixWorld.elements; /** @type {any} */ (window).__probeView({ from: [e[12], e[13], e[14]], at: [e[12] - e[8] * 9, e[13] - e[9] * 9, e[14] - e[10] * 9], fov: c.fov }); });
  await advance(page, 34, 17);
  const lit = await pixels(page, `snow-${sky}`);
  await page.evaluate(async (g) => {
    const path = './src/config/tuning.js', { tuning } = await import(path);
    tuning[g].sun = 0;
  }, group);
  await advance(page, 34, 17);
  const unlit = await pixels(page);
  const sun = { n: 0, sum: [0, 0, 0], clip: 0, y: 0, yy: 0 }, shade = { n: 0, sum: [0, 0, 0] };
  for (let i = 0; i < lit.length; i += 4) {
    const a = bright(lit, i), b = bright(unlit, i);
    if (b < 70) continue; // trees and the skier
    if (a - b > 45) {
      sun.n++; sun.y += a; sun.yy += a * a;
      if (Math.max(lit[i], lit[i + 1], lit[i + 2]) >= 254) sun.clip++;
      for (let c = 0; c < 3; c++) sun.sum[c] += lit[i + c];
    } else if (a - b < 12) { shade.n++; for (let c = 0; c < 3; c++) shade.sum[c] += lit[i + c]; }
  }
  const s = sun.sum.map((v) => v / sun.n), d = shade.sum.map((v) => v / shade.n), mean = sun.y / sun.n;
  const relief = Math.sqrt(sun.yy / sun.n - mean * mean), clip = (sun.clip / sun.n) * 100;
  const say = (/** @type {number[]} */ v) => `(${v.map((x) => x.toFixed(0)).join(', ')})`;
  want(sun.n > 20000 && clip < 1 && (sky === 'plain' || mean > 200) && mean < 238 && relief > 3,
    `${sky}: sunlit snow ${say(s)}, ${clip.toFixed(2)}% clipped, brightness varies by ±${relief.toFixed(1)}`);
  want(shade.n > 1000 && d[2] / d[0] > 1.25 * (s[2] / s[0]) && d[2] - d[0] > 35, `${sky}: shaded snow ${say(d)}: blue is ${(d[2] / d[0]).toFixed(2)} × red, against ${(s[2] / s[0]).toFixed(2)} in the sun`);
  want(!errors.length, `${sky}: no errors ${errors.join('; ').slice(0, 600)}`);
  await page.browserContext().close();
}

/** The switch and the presets, live in one page. */
async function checkLive() {
  const { page, errors } = await open({ ibl: false });
  const q = (/** @type {string} */ js) => page.evaluate(js);
  // Down among the trees, away from the moving gondola; the skier waits while the panel is up.
  await q('window.__probePlay.goTo(60, -230)');
  await advance(page, 400, 16);
  await q('(() => { const s = window.__probe(); window.__probeView({ from: [s.x + 6, s.y + 24, s.z + 20], at: [s.x, s.y, s.z], fov: 45 }); })()');
  const b = /** @type {any} */ (await (await page.$('#pause-btn'))?.boundingBox());
  await page.mouse.move(b.x + 20, b.y + 20);
  await page.mouse.down();
  await new Promise((r) => setTimeout(r, 800));
  await page.mouse.up();
  await holdStill(page, { skier: false });
  const press = async (/** @type {string} */ sel) => { await q(`document.querySelector('${sel}').click()`); await advance(page, 40, 16); return pixels(page); };
  const off = await pixels(page), before = await lights(page);
  want(before.on === 'DirectionalLight + HemisphereLight' && before.version === 0, `switched off: lit by ${before.on}, never captured`);
  const on = await press('[data-tech="ibl"]');
  want(differ(off, on) > 50, `switching on changes the picture (${differ(off, on).toFixed(0)}% of pixels)`);
  const times = [(await lights(page)).ms];
  for (const p of ['midday', 'golden', 'morning']) {
    const now = await press(`[data-sky="${p}"]`);
    times.push((await lights(page)).ms);
    if (p === 'morning') want(differ(on, now) === 0, `back to morning gives the same picture (${differ(on, now).toFixed(2)}% differ)`);
  }
  await advance(page, 480, 16);
  want((await lights(page)).version === 4, `captured once per change: ${(await lights(page)).version} times for 4 changes`);
  const again = await press('[data-tech="ibl"]');
  want(differ(off, again) === 0, `switching off gives exactly the old picture back (${differ(off, again).toFixed(2)}% differ)`);
  want((await lights(page)).on === before.on, 'and the old lights');
  // The reflections: the graphics chip's answer for a direction against the sky itself, and the time a capture takes by the real clock.
  const test = /** @type {any} */ (await q(`(async () => {
    const THREE = await import('three'), { createIbl } = await import('./src/look/ibl/index.js'), { createAtmosphere } = await import('./src/look/atmosphere/index.js');
    const { tuning } = await import('./src/config/tuning.js');
    delete performance.now;
    const g = { ibl: true, sky: true, skyPreset: 'golden' }, scene = new THREE.Scene(), ibl = createIbl(scene, tuning, g), air = createAtmosphere(tuning), ms = [];
    const sun = new THREE.DirectionalLight(), hemi = new THREE.HemisphereLight();
    for (const p of ['morning', 'midday', 'golden', 'morning', 'golden']) {
      g.skyPreset = p; air.update(p); sun.color.copy(air.sunColor); sun.intensity = air.sunIntensity;
      ibl.update(sun, hemi, air.sunDir, air); ms.push(ibl.ms);
    }
    const renderer = new THREE.WebGLRenderer(), rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.FloatType });
    const mat = new THREE.ShaderMaterial({ uniforms: { ...ibl.uniforms, d: { value: new THREE.Vector3() } }, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: 'uniform vec3 d;' + ibl.glsl + 'void main() { gl_FragColor = vec4(iblReflect(d, 0.0), 1.0) + 0.0 * vec4(iblIce(d, 0.5, d, d), 0.0); }' });
    const s2 = new THREE.Scene().add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat)), got = new Float32Array(4), c = new THREE.Color();
    const read = () => { renderer.setRenderTarget(rt); renderer.render(s2, new THREE.Camera()); renderer.readRenderTargetPixels(rt, 0, 0, 1, 1, got); return [...got].slice(0, 3); };
    let worst = 0;
    for (const v of [[0.9, 0.5, 0.2], [-0.8, 0.5, 0.3], [0.3, 0.6, 0.9], [0.2, 0.5, -0.9], [0.5, 0.9, 0.3], [-0.4, 0.9, -0.5]]) {
      const d = mat.uniforms.d.value.set(...v).normalize(), k = tuning.iblGolden.sky, want = air.skyRadiance(d, c).toArray().map((x) => x * k);
      read().forEach((x, i) => { worst = Math.max(worst, Math.abs(x / want[i] - 1)); });
    }
    mat.uniforms.d.value.set(0.1, -1, 0.1).normalize();
    const snow = read();
    ibl.uniforms.uIblOn.value = 0;
    const gone = Math.max(...read());
    return { ms, worst, snow, gone };
  })()`));
  want(test.worst < 0.05 && test.snow[0] > 0.2, `reflections match the sky within ${(test.worst * 100).toFixed(1)}% in six directions, and show snow below (${test.snow.map((/** @type {number} */ v) => v.toFixed(2)).join(', ')})`);
  want(test.gone === 0, 'reflections are 0 with the switch off');
  want(Math.min(...test.ms.slice(1)) < 40, `a capture takes ${test.ms.map((/** @type {number} */ v) => v.toFixed(1)).join(', ')} ms on this computer, first time first`);
  want(!errors.length, `live switching: no errors ${errors.join('; ').slice(0, 600)}`);
}

try {
  await Promise.all([...Object.entries(SKIES).map(([s, g]) => checkSky(s, g)), checkLive()]);
} catch (err) { problems.push(String(err)); console.error(err); } finally { await browser.close(); server.close(); }
console.log(problems.length ? `${problems.length} problems` : 'all good');
process.exit(problems.length ? 1 : 0);

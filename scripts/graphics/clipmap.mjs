// Checks the clipmap ground (src/world/clipmap/) in Chrome, on the graphics
// side, not just the maths in tests/clipmap.test.js. About a minute.
//   node scripts/graphics/clipmap.mjs [--pictures=folder]
// 1. In the game, in all three layouts and both cameras, skiing: no errors,
//    and the drawn snow round the skis is within 2 cm of the physics.
// 2. On its own: the drawn heights are what drawnHeightAt says, on every ring.
// 3. Cracks: magenta behind the ground, looking down while moving. No magenta may show.
// 4. Popping: a step of 1 mm that makes a ring jump along must change the
//    picture no more than a step of 1 mm that doesn't.
import fs from 'node:fs';
import { LAYOUTS, serveRepo, launch, openPage, waitFor, advance, flags } from '../look/browser.mjs';

const { opts } = flags(process.argv.slice(2));
if (opts.pictures) fs.mkdirSync(opts.pictures, { recursive: true });
const server = await serveRepo(), browser = await launch();
let failed = false;
/** @param {boolean} ok @param {string} what */
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'}  ${what}`); if (!ok) failed = true; };

/**
 * Runs in the page: `window.__heights(scene, x, z, half, size)` draws the
 * ground from straight above into 32-bit floats and gives x, y, z (and 1) for every pixel.
 */
async function setupHeights() {
  const THREE = await import(/** @type {any} */ ('three')), w = /** @type {any} */ (window);
  const renderer = new THREE.WebGLRenderer({ canvas: document.createElement('canvas') });
  renderer.debug.onShaderError = (/** @type {any} */ gl, /** @type {any} */ p, /** @type {any} */ vs, /** @type {any} */ fs) => {
    throw new Error(`shader: ${gl.getShaderInfoLog(vs)} ${gl.getShaderInfoLog(fs)}`);
  };
  renderer.setClearColor(0, 0); // so a pixel with nothing drawn has 0 in its 4th number
  const cache = new Map();
  /** The same material, writing where each pixel is instead of its colour. @param {any} m */
  const measuring = (m) => {
    if (!cache.has(m)) {
      const c = new THREE.MeshLambertMaterial({ vertexColors: m.vertexColors });
      c.onBeforeCompile = (/** @type {any} */ s, /** @type {any} */ r) => {
        m.onBeforeCompile(s, r);
        s.fragmentShader = s.fragmentShader.replace('#include <dithering_fragment>', 'gl_FragColor = vec4(vSnowPos, 1.0);');
      };
      c.customProgramCacheKey = () => `measure ${m.customProgramCacheKey()}`;
      cache.set(m, c);
    }
    return cache.get(m);
  };
  w.__heights = (/** @type {any} */ scene, /** @type {number} */ x, /** @type {number} */ z, /** @type {number} */ half, /** @type {number} */ size) => {
    const target = new THREE.WebGLRenderTarget(size, size, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
      depthTexture: new THREE.DepthTexture(size, size, THREE.FloatType) }); // exact depths, or two surfaces a few mm apart get mixed up
    const cam = new THREE.OrthographicCamera(-half, half, half, -half, 1, 3 * half + 100);
    cam.up.set(0, 0, -1);
    const level = w.__probeGround(x, z);
    cam.position.set(x, level + 1.5 * half + 50, z); // close, so the depth is exact
    cam.lookAt(x, level, z);
    const only = new THREE.Scene();
    /** @type {any[]} */ const was = [];
    scene.traverse((/** @type {any} */ o) => { if (o.name === 'clipmap' || o.name === 'jumps-fine') was.push([o, o.parent, o.material]); });
    for (const [o, , m] of was) { only.add(o); o.material = measuring(m); }
    renderer.setRenderTarget(target);
    renderer.render(only, cam);
    const out = new Float32Array(size * size * 4);
    renderer.readRenderTargetPixels(target, 0, 0, size, size, out);
    for (const [o, parent, m] of was) { parent.add(o); o.material = m; }
    target.depthTexture.dispose();
    target.dispose();
    return out;
  };
}

/** 1. In the game. @param {keyof typeof LAYOUTS} name */
async function inGame(name) {
  const [width, height] = LAYOUTS[name], own = await browser.createBrowserContext();
  const { page, errors } = await openPage(/** @type {any} */ (own), server.url + 'index.html?probe', { width, height, graphics: { clipmap: true } });
  await waitFor(page, 'window.__probe && window.__probePlay');
  await page.evaluate(() => {
    const gl = /** @type {any} */ (WebGL2RenderingContext.prototype), w = /** @type {any} */ (window);
    for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
      const real = gl[k];
      gl[k] = function draw(/** @type {any[]} */ ...a) { if (!w.__skipDraw) real.apply(this, a); };
    }
  });
  await page.evaluate(setupHeights);
  await page.evaluate(() => /** @type {HTMLElement} */ (document.querySelector('#start-screen .menu-btn.primary')).click());
  let worst = 0, seen = 0, where = '', most = 0;
  // Across and down: the summit, the cliff, a jump, the park, the lower runs.
  for (const view of ['chase', 'mountain']) for (const [across, down] of [[0, 10], [150, 205], [102, 646], [-90, 545]]) {
    await page.evaluate((v, x, z) => {
      const w = /** @type {any} */ (window), btn = /** @type {HTMLElement} */ (document.getElementById('cam-btn'));
      w.__skipDraw = true;
      if (btn.dataset.view !== v) btn.click();
      w.__probePlay.goTo(x, z);
    }, view, -across, -down);
    await advance(page, 1000, 100);
    for (let k = 0; k < 3; k++) {
      await advance(page, 400, 1000 / 30);
      await page.evaluate(() => { /** @type {any} */ (window).__skipDraw = false; });
      if (k === 2) await advance(page, 1000 / 60 + 0.01);
      const r = await page.evaluate(() => {
        const w = /** @type {any} */ (window), s = w.__probe(), px = w.__heights(w.__probeScene, s.x, s.z, 2, 81);
        let bad = 0, n = 0;
        for (let i = 0; i < px.length; i += 4) {
          if (px[i + 3] !== 1) continue;
          n++;
          bad = Math.max(bad, Math.abs(px[i + 1] - w.__probeGround(px[i], px[i + 2])));
        }
        w.__skipDraw = true;
        return { bad, n, at: `${(-s.x).toFixed(0)}, ${(-s.z).toFixed(0)}`, calls: w.__probeDraws().calls };
      });
      if (r.bad > worst) { worst = r.bad; where = `${view} at ${r.at}`; }
      seen += r.n; most = Math.max(most, r.calls);
    }
  }
  check(errors.length === 0, `${name}: no errors ${errors.join('\n')}`);
  check(seen === 2 * 4 * 3 * 81 * 81, `${name}: snow drawn all round the skis (${seen} points; 0 means the switch isn't marked ready in src/core/graphics.js)`);
  check(worst < 0.02, `${name}: drawn snow within 2 m of the skier strays at most ${(worst * 100).toFixed(2)} cm from the physics (${where}); up to ${most} draw calls`);
  await own.close();
}

/** Runs in the page: just the ground, on its own, with a sun and some shadows. */
async function setupGround() {
  const w = /** @type {any} */ (window), load = (/** @type {string} */ p) => import(new URL(p, location.href).href);
  const THREE = await import(/** @type {any} */ ('three'));
  const [{ buildMountain }, { createClipmap }, { createSnowSurface }, { jumpMesh }, { tuningDefaults }] = await Promise.all(
    ['src/world/mountain/mountain-build.js', 'src/world/clipmap/clipmap.js', 'src/look/snow.js', 'src/world/mountain/jumps-mesh.js', 'src/config/tuning.js'].map(load));
  const M = buildMountain(tuningDefaults), scene = new THREE.Scene(), group = new THREE.Group(), snow = createSnowSurface(tuningDefaults);
  scene.add(group);
  const surfaceAt = (/** @type {number} */ i, /** @type {number} */ j, /** @type {any} */ c) => { c.setRGB(1, 1, 1); return { groom: Math.sin(i * 0.3 + j * 0.2), dirX: 0, dirZ: -1 }; };
  const clipmap = createClipmap({ group, hf: M.hf, heightAt: M.shape.heightAt, surfaceAt, snow, tuning: tuningDefaults });
  if (!clipmap) throw new Error('createClipmap gave up: this browser should be able to draw it');
  const jumps = jumpMesh(M.jumps, M.shape.heightAt, () => ({ groom: 0, dirX: 0, dirZ: -1 }), new THREE.Color(1, 1, 1), snow.terrain);
  group.add(jumps);
  const from = Date.now();
  clipmap.setVisible(true);
  const took = Date.now() - from;
  const canvas = document.createElement('canvas'), renderer = new THREE.WebGLRenderer({ canvas, preserveDrawingBuffer: true });
  renderer.setSize(600, 600, false);
  renderer.shadowMap.enabled = true;
  renderer.setClearColor(0xff00ff, 1);
  const sun = new THREE.DirectionalLight(0xffe8d0, 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 1, far: 400 });
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target, new THREE.HemisphereLight(0x8090ff, 0x9090a0, 1));
  const posts = Array.from({ length: 30 }, () => new THREE.Mesh(new THREE.ConeGeometry(1.5, 9, 7), new THREE.MeshLambertMaterial({ color: 0x336644 })));
  for (const p of posts) { p.castShadow = true; p.layers.set(1); scene.add(p); } // shadows only
  sun.shadow.camera.layers.set(1);
  const cam = new THREE.PerspectiveCamera(50, 1, 0.1, 8000);
  const y = M.shape.heightAt;
  w.__G = {
    took, M, clipmap, scene, cam, jumps,
    /** A camera `up` m above and `back` m behind a spot, looking at it (straight down if back is 0). */
    aim(/** @type {number} */ x, /** @type {number} */ z, /** @type {number} */ up, /** @type {number} */ back, /** @type {number} */ level) {
      cam.up.set(0, back ? 1 : 0, back ? 0 : -1);
      cam.position.set(x, level + up, z + back);
      cam.lookAt(x, level, z);
      cam.updateMatrixWorld();
      clipmap.update(cam);
    },
    light(/** @type {number} */ x, /** @type {number} */ z) {
      sun.target.position.set(x, y(x, z), z);
      sun.position.set(x + 120, y(x, z) + 70, z - 60);
      sun.target.updateMatrixWorld();
      posts.forEach((p, i) => { const px = x + 40 * Math.sin(i * 2.4) * Math.sqrt(i / 30), pz = z + 40 * Math.cos(i * 2.4) * Math.sqrt(i / 30); p.position.set(px, y(px, pz) + 4, pz); });
    },
    draw() {
      renderer.render(scene, cam);
      const gl = renderer.getContext(), px = new Uint8Array(600 * 600 * 4);
      gl.readPixels(0, 0, 600, 600, gl.RGBA, gl.UNSIGNED_BYTE, px);
      return px;
    },
    picture() { return canvas.toDataURL('image/jpeg', 0.9); },
    /** Which cells the rings start at, to tell when one has stepped along. */
    rings() {
      const at = scene.getObjectByName('clipmap').geometry, a = at.attributes.aRing.array;
      const s = new Set();
      for (let i = 0; i < at.instanceCount; i++) s.add(`${a[i * 4]}:${a[i * 4 + 1]},${a[i * 4 + 2]}`);
      return [...s].join(' ');
    },
  };
}

async function alone() {
  const own = await browser.createBrowserContext();
  const { page, errors } = await openPage(/** @type {any} */ (own), server.url + 'index.html?probe', { width: 382, height: 678 });
  await waitFor(page, 'window.__probe && window.__probePlay');
  await page.evaluate(setupHeights);
  await page.evaluate(setupGround);

  // 2. What's drawn is what drawnHeightAt says, near and far.
  const twin = /** @type {any} */ (await page.evaluate(() => {
    const w = /** @type {any} */ (window), G = w.__G, y = G.M.shape.heightAt;
    let n = 0, over = 0;
    /** @type {Record<number, number>} */ const bad = {};
    /** @type {Record<number, number>} */ const physics = {};
    for (const [x, z] of [[14, -140], [-150, -232], [-102, -740], [63, -321], [100, -400], [-300, -90]]) for (const half of [10, 40, 160]) {
      G.aim(x + 0.37, z + 0.21, half < 100 ? 90 : 420, 0, y(x, z));
      const px = w.__heights(G.scene, x, z, half, 160);
      for (let i = 0; i < px.length; i += 4) {
        if (px[i + 3] !== 1) continue;
        const d = Math.abs(px[i + 1] - G.clipmap.drawnHeightAt(px[i], px[i + 2]));
        n++;
        bad[half] = Math.max(bad[half] || 0, d);
        if (d > 0.002) over++;
        const p = Math.abs(px[i + 1] - y(px[i], px[i + 2]));
        physics[half] = Math.max(physics[half] || 0, p);
      }
    }
    return { bad, n, over, physics, took: G.took };
  }));
  // A pixel exactly on the rim of a far jump's coarse mesh can land on either surface, about a centimetre apart: a handful in half a million.
  check(Math.max(...Object.values(twin.bad)) < 0.015 && twin.over < twin.n / 10000 && twin.n > 300000,
    `drawn heights match drawnHeightAt: ${twin.over} of ${twin.n} points differ by over 2 mm; most in 10 m / 40 m / 160 m views: ${Object.values(twin.bad).map((v) => `${(v * 1000).toFixed(1)} mm`).join(' / ')}`);
  console.log(`      furthest from the physics in a square 10 m / 40 m / 160 m either side of the middle: ${Object.values(twin.physics).map((v) => `${(v * 100).toFixed(1)} cm`).join(' / ')}`);
  console.log(`      filling the textures in took ${twin.took} ms here`);

  // 3. Cracks.
  const cracks = /** @type {any} */ (await page.evaluate(() => {
    const w = /** @type {any} */ (window), G = w.__G, y = G.M.shape.heightAt;
    let holes = 0, pictures = 0;
    G.jumps.visible = false; // they could cover a crack
    const count = () => { const px = G.draw(); let n = 0; for (let i = 0; i < px.length; i += 4) if (px[i] > 200 && px[i + 1] < 60 && px[i + 2] > 200) n++; return n; };
    for (const [x, z] of [[14, -140], [-150, -232], [-102, -740], [100, -400], [-200, -170]]) for (const up of [24, 60, 200]) for (let k = 0; k < 4; k++) {
      G.aim(x + k * 0.73, z - k * 1.31, up, k % 2 ? up * 0.4 : 0, y(x, z));
      holes += count(); pictures++;
    }
    // To be sure a gap would be noticed: leave out one block.
    const geo = G.scene.getObjectByName('clipmap').geometry;
    G.aim(14, -140, 60, 0, y(14, -140));
    geo.instanceCount -= 1;
    const control = count();
    G.jumps.visible = true;
    return { holes, pictures, control };
  }));
  check(cracks.holes === 0 && cracks.control > 0, `cracks: ${cracks.holes} background pixels in ${cracks.pictures} pictures of 600 × 600 (with one block left out on purpose: ${cracks.control})`);

  // 4. Popping.
  const pop = /** @type {any} */ (await page.evaluate(() => {
    const w = /** @type {any} */ (window), G = w.__G, y = G.M.shape.heightAt;
    /** @type {{ snap: any[], none: any[] }} */ const out = { snap: [], none: [] };
    const compare = (/** @type {Uint8Array} */ a, /** @type {Uint8Array} */ b) => {
      let max = 0, sum = 0, over = 0;
      for (let i = 0; i < a.length; i++) { const d = Math.abs(a[i] - b[i]); sum += d; if (d > max) max = d; if (d > 8) over++; }
      return { max, mean: sum / a.length, over };
    };
    /** @type {any[]} */ const scale = [];
    for (const [x, z, up, back] of [[-230, -170, 21, 12], [-150, -215, 5, 14], [14, -130, 5, 14], [100, -400, 60, 40]]) {
      const level = y(x, z), at = (/** @type {number} */ d) => G.aim(x + d * 0.6, z - d * 0.8, up, back, level);
      G.light(x, z);
      const ringsAt = (/** @type {number} */ d) => { at(d); return G.rings(); };
      let from = 0;
      for (let found = 0; found < 5; found++) {
        // Walk on until a ring steps, then close in on the exact spot.
        let lo = from, before = ringsAt(lo), hi = lo;
        do { lo = hi; hi += 0.05; } while (ringsAt(hi) === before && hi < from + 6);
        for (let k = 0; k < 20; k++) { const mid = (lo + hi) / 2; if (ringsAt(mid) === before) lo = mid; else hi = mid; }
        from = hi + 0.3;
        at(hi - 0.0005); const a = G.draw(); at(hi + 0.0005); const b = G.draw();
        out.snap.push(compare(a, b));
        // A plain step close by, with no ring moving.
        at(hi + 0.0205); const c = G.draw(); at(hi + 0.0215); const d = G.draw();
        out.none.push(compare(c, d));
      }
      // For scale: a normal frame at 20 m/s and 60 fps moves 33 cm.
      at(1); const a = G.draw(); at(1.33); scale.push(compare(a, G.draw()));
    }
    const sum = (/** @type {any[]} */ l) => ({ n: l.length, max: Math.max(...l.map((v) => v.max)), mean: Math.max(...l.map((v) => v.mean)), over: Math.max(...l.map((v) => v.over)) });
    return { snap: sum(out.snap), none: sum(out.none), frame: sum(scale), picture: G.picture() };
  }));
  const say = (/** @type {any} */ v) => `average ${v.mean.toFixed(4)}, biggest ${v.max} of 255, ${v.over} values over 8`;
  check(pop.snap.mean <= pop.none.mean * 1.5 + 0.01 && pop.snap.over <= pop.none.over * 1.5 + 60, `popping: 1 mm steps where a ring moves along (${pop.snap.n}): ${say(pop.snap)}`);
  console.log(`      1 mm steps where none does: ${say(pop.none)}`);
  console.log(`      one ordinary frame at 20 m/s: ${say(pop.frame)}`);
  if (opts.pictures) fs.writeFileSync(`${opts.pictures}/ground.jpg`, Buffer.from(pop.picture.split(',')[1], 'base64'));
  check(errors.length === 0, `on its own: no errors ${errors.join('\n')}`);
  await own.close();
}

try {
  await Promise.all([alone(), .../** @type {(keyof typeof LAYOUTS)[]} */ (Object.keys(LAYOUTS)).map(inGame)]);
} catch (err) { failed = true; console.error(err); }
await browser.close();
server.close();
process.exit(failed ? 1 : 0);

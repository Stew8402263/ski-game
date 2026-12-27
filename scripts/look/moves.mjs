// Plays the big moments with real touch events in Chrome and checks them: a
// switch landing, a crash and its one-tap Rewind, and folding the phone in
// mid-air (checks only):  node scripts/look/moves.mjs <outdir>
import fs from 'node:fs';
import path from 'node:path';
import { LAYOUTS, serveRepo, launch, openPage, waitFor, advance } from './browser.mjs';

const out = process.argv[2] || 'out';
fs.mkdirSync(out, { recursive: true });
const server = await serveRepo(), browser = await launch();
let bad = 0;
const FRAME = 1000 / 30;
const check = (/** @type {string} */ what, /** @type {boolean} */ ok, /** @type {unknown} */ seen = '') => {
  if (!ok) bad++;
  console.log(ok ? 'ok  ' : 'BAD ', what, ok ? '' : seen);
};

/** Opens the park, a run-up from the medium jump. @param {keyof typeof LAYOUTS} layout */
async function park(layout) {
  const ctx = await browser.createBrowserContext(), [width, height] = LAYOUTS[layout];
  const { page, errors } = await openPage(/** @type {any} */ (ctx), server.url + 'index.html?probe', { width, height, hideVersion: true });
  await waitFor(page, 'window.__probe');
  await page.evaluate(() => {
    const w = /** @type {any} */ (window), c = /** @type {HTMLElement} */ (document.getElementById('game'));
    // Drawing in software is slow, so only the frames that are pictured get drawn.
    for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
      const gl = /** @type {any} */ (WebGL2RenderingContext.prototype), real = gl[k];
      gl[k] = function (/** @type {any[]} */ ...a) { if (w.__draw) real.apply(this, a); };
    }
    w.__touch = (/** @type {string} */ type, /** @type {number} */ side, dx = 0, dy = 0) => c.dispatchEvent(new PointerEvent(type, {
      pointerId: side < 0 ? 11 : 12, pointerType: 'touch', isPrimary: side < 0, bubbles: true, cancelable: true,
      clientX: innerWidth * (side < 0 ? 0.2 : 0.8) + dx, clientY: innerHeight * 0.7 + dy }));
    /** @type {HTMLElement} */ (document.querySelector('#start-screen .menu-btn.primary')).click();
    w.__probePlay.goTo(-102, -640);
    const s = w.__probe(), G = w.__probeGround;
    s.heading = 0; s.vx = 0; s.vz = -14; s.speed = 14;
    s.vy = (G(s.x, s.z - 1) - G(s.x, s.z + 1)) * 7;
  });
  const touch = (/** @type {string} */ type, /** @type {number} */ side, dx = 0, dy = 0) => page.evaluate((a, b, x, y) => /** @type {any} */ (window).__touch(a, b, x, y), type, side, dx, dy);
  const state = () => page.evaluate(() => { const s = /** @type {any} */ (window).__probe(); return { ...s, landed: null }; });
  const shot = async (/** @type {string} */ name) => {
    await page.evaluate(() => { /** @type {any} */ (window).__draw = true; });
    await advance(page, 34, 17);
    await page.screenshot({ path: path.join(out, `${name}.png`) });
    await page.evaluate(() => { /** @type {any} */ (window).__draw = false; });
  };
  const jump = async () => {
    // Press just before the lip, wherever the run-up has got to.
    for (let i = 0; i < 90 && (await state()).z > -664.8; i++) await advance(page, 25, 25);
    await touch('pointerdown', -1); await touch('pointerdown', 1);
    await advance(page, 66, 33);
    await touch('pointerup', -1); await touch('pointerup', 1);
    await advance(page, 66, 33);
  };
  return { page, errors, touch, state, shot, jump, go: (/** @type {number} */ ms) => advance(page, ms, FRAME) };
}

try {
  await Promise.all([
    (async () => {
      const p = await park('inner-sideways');
      await p.jump();
      check('jump from the lip', (await p.state()).airborne);
      await p.touch('pointerdown', 1); await p.touch('pointermove', 1, 80, 0);
      for (let i = 0, last = 0, turned = 0; i < 40 && turned < 2.5; i++) { await advance(p.page, 33, 33); const s = await p.state(); if (i) turned += Math.abs(Math.atan2(Math.sin(s.heading - last), Math.cos(s.heading - last))); last = s.heading; }
      await p.touch('pointerup', 1, 80, 0);
      await p.go(1700);
      const s = await p.state();
      check('a 180 lands in switch and rides on', s.switch && !s.crashed && !s.airborne && s.speed > 8, s);
      await p.touch('pointerdown', -1); await p.go(500);
      const t = await p.state();
      check('in switch, left still goes left', Math.atan2(t.vx, -t.vz) < Math.atan2(s.vx, -s.vz) - 0.1, [s, t]);
      await p.shot('switch');
      await p.touch('pointerup', -1); await p.go(200);
      await p.touch('pointerdown', -1); await p.touch('pointermove', -1, 0, 110); await p.go(300); await p.touch('pointerup', -1, 0, 110);
      const u = await p.state();
      check('pulling down turns you forwards', !u.switch && u.speed > 5, u);
      check('no errors', !p.errors.length, p.errors);
    })(),
    (async () => {
      const p = await park('outer-upright');
      await p.jump();
      for (const side of [-1, 1]) { await p.touch('pointerdown', side); await p.touch('pointermove', side, 0, -100); }
      await p.go(3000); // never lets go: lands over-rotated sooner or later
      for (let i = 0; i < 30 && !(await p.state()).crashed; i++) await p.go(100);
      const s = await p.state();
      for (const side of [-1, 1]) await p.touch('pointerup', side, 0, -100);
      if (s.crashed) {
        await p.go(600); await p.shot('crash');
        await p.page.click('#crash-rewind');
        await p.go(1200); await p.shot('rewound');
        const t = await p.state();
        check('one tap goes back to before the jump', !t.crashed && t.z > -672, t);
      } else console.log('     (that flip landed: no crash to rewind)', s.z);
      check('no errors', !p.errors.length, p.errors);
    })(),
    (async () => {
      const p = await park('outer-upright');
      await p.jump();
      await p.touch('pointerdown', -1);
      await p.go(200);
      const before = await p.state();
      await p.shot('fold-1');
      const [width, height] = LAYOUTS['inner-upright'];
      await p.page.setViewport({ width, height });
      await p.go(100); await p.shot('fold-2');
      const mid = await p.state();
      check('unfolding in mid-air keeps the flight going', mid.airborne && mid.z < before.z && Math.abs(mid.x - before.x) < 3, [before, mid]);
      await p.go(300);
      const later = await p.state();
      check('and lets go of the held thumb: the spin dies away', Math.abs(later.wy) < Math.abs(mid.wy) / 2, [mid.wy, later.wy]);
      const [w2, h2] = LAYOUTS['inner-sideways'];
      await p.page.setViewport({ width: w2, height: h2 });
      await p.go(100); await p.shot('fold-3');
      await p.go(1800);
      const s = await p.state();
      check('and the run carries on after landing', !s.airborne && s.z < mid.z, s);
      check('no errors', !p.errors.length, p.errors);
    })(),
  ]);
} finally { await browser.close(); server.close(); }
console.log(bad ? `${bad} problems` : 'All moves fine.');
process.exit(bad ? 1 : 0);

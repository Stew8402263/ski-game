// Records our game at 30 fps with a fake clock while pressing linked turns.
// usage: H0=72 node record-game.cjs outdir presses.json seconds [savedTuningJSON]
// Needs a local server on port 8123 serving the repo. H0 = starting angle to the fall line (degrees).
const { chromium } = require('playwright');
const fs = require('fs');
const [out, schedFile, secs, tuneJson] = process.argv.slice(2);
const sched = JSON.parse(fs.readFileSync(schedFile, 'utf8')); // [{t, side:'L'|'R', dur, kind:'hold'|'sharp'|'tap'}]
fs.mkdirSync(out, { recursive: true });
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await browser.newContext({ viewport: { width: 669, height: 869 }, hasTouch: false });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await page.addInitScript(() => {
    let vt = 0; let q = []; let id = 1;
    performance.now = () => vt;
    window.requestAnimationFrame = (cb) => { q.push({ id, cb }); return id++; };
    window.cancelAnimationFrame = (i) => { q = q.filter((e) => e.id !== i); };
    window.__advance = (ms, frameMs) => {
      const end = vt + ms;
      while (vt + frameMs <= end + 1e-9) { vt += frameMs; const run = q; q = []; for (const e of run) e.cb(vt); }
      vt = end;
    };
  });
  if (tuneJson) await page.addInitScript((v) => localStorage.setItem('ski-game-tuning', v), tuneJson);
  else await page.addInitScript(() => localStorage.removeItem('ski-game-tuning'));
  await page.goto('http://127.0.0.1:8123/index.html?probe');
  await page.waitForTimeout(2000); await page.evaluate(() => window.__advance(1500, 1000/60));
  const h0 = +(process.env.H0 || 0) * Math.PI / 180;
  if (h0) await page.evaluate((h) => { const s = window.__probe(); const v = s.speed; s.heading = h; s.vx = Math.sin(h) * v; s.vz = -Math.cos(h) * v; }, h0);
  const fpsDt = 1000 / 30, W = 669, H = 869;
  let down = null; const rows = [];
  const N = Math.round(+secs * 30);
  for (let i = 0; i < N; i++) {
    const t = i / 30;
    const ev = sched.find((e) => Math.abs(e.t - t) < 1e-6 || (e.t > t - 1/60 && e.t <= t + 1/60));
    if (down && t >= down.end - 1e-6) { await page.mouse.up(); down = null; }
    if (ev && !down) {
      const x = ev.side === 'L' ? W * 0.25 : W * 0.75, y = H * 0.75;
      await page.mouse.move(x, y); await page.mouse.down();
      if (ev.kind === 'sharp') await page.mouse.move(x + (ev.side === 'L' ? -80 : 80), y, { steps: 3 });
      down = { end: ev.t + ev.dur, side: ev.side };
    }
    await page.evaluate((d) => window.__advance(d, d / 2), fpsDt);
    const s = await page.evaluate(() => ({ ...window.__probe() }));
    rows.push({ t, ...s, pressL: down && down.side === 'L' ? 1 : 0, pressR: down && down.side === 'R' ? 1 : 0 });
    await page.screenshot({ path: `${out}/f_${String(i).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 85 });
  }
  fs.writeFileSync(`${out}/state.json`, JSON.stringify(rows));
  await browser.close();
})();

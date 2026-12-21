// Builds a Before | After | GMA picture for the look work and measures the
// colour patches in scripts/look/patches.json (checks only; runs in the
// preinstalled Chrome, no extra libraries).
//
//   node scripts/look/compare.mjs --before=a.png --after=b.png --out=reference/look/01-color-light.jpg
//     [--title="Layer a: colour and light"] [--before-set=lab-old] [--after-set=lab]
//     [--labels=Before,After,GMA] [--json=out.json]
//
// Leave out --after for a two-picture comparison (lab | GMA).
//
// The GMA shot is cropped from the middle to the lab's shape (the GMA
// screenshots are a little wider than our inner screen sideways). Colour
// differences are CIE76 ΔE: about 2 is barely visible, 10 is clearly different.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, launch, flags } from './browser.mjs';

const { opts } = flags(process.argv.slice(2));
const ref = opts.ref || path.join(ROOT, 'reference/gma/play-trees-rail-score.png');
const patches = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/look/patches.json'), 'utf8')).sets;
const shots = opts.after ? [opts.before, opts.after] : [opts.before];
const labels = (opts.labels || (opts.after ? 'Before,After,GMA' : 'Look lab,GMA')).split(',');
const sets = opts.after
  ? [patches[opts['before-set'] || 'lab-old'], patches[opts['after-set'] || 'lab'] || patches.ref]
  : [patches[opts['before-set'] || 'lab-old']];
const dataUrl = (/** @type {string} */ f) => `data:image/${f.endsWith('.jpg') || f.endsWith('.jpeg') ? 'jpeg' : 'png'};base64,${fs.readFileSync(f).toString('base64')}`;

const browser = await launch();
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.error('page error', e));
  const result = await page.evaluate(build, {
    images: [...shots, ref].map(dataUrl),
    sets: [...sets, patches.ref],
    labels, title: opts.title || '',
  });
  if (opts.out) {
    fs.mkdirSync(path.dirname(opts.out), { recursive: true });
    fs.writeFileSync(opts.out, Buffer.from(result.jpeg.split(',')[1], 'base64'));
    console.log('wrote', opts.out);
  }
  if (opts.json) fs.writeFileSync(opts.json, JSON.stringify(result.rows, null, 2));
  // A table to paste into LOOK.md.
  const lab = labels.slice(0, -1);
  console.log(`| Patch | ${labels.join(' | ')} | ${lab.map((l) => `ΔE ${l.toLowerCase()}`).join(' | ')} |`);
  console.log(`|---|${labels.map(() => '---|').join('')}${lab.map(() => '---|').join('')}`);
  for (const r of result.rows) {
    const cells = [...r.hex.map((h) => (h ? `\`${h}\`` : '–')), ...r.de.map((d) => d ?? '–')];
    console.log(`| ${r.name} | ${cells.join(' | ')} |`);
  }
} finally {
  await browser.close();
}

/**
 * Runs inside Chrome: draws the three pictures side by side with a patch table under them.
 * @param {{ images: string[], sets: Record<string, number[] | null>[], labels: string[], title: string }} o
 */
async function build(o) {
  const PW = 867, PH = 669, GAP = 16, HEAD = 46, ROW = 30, TOP = o.title ? 44 : 0;
  const load = (/** @type {string} */ src) => new Promise((resolve, reject) => {
    const im = new Image();
    im.onload = () => resolve(im);
    im.onerror = reject;
    im.src = src;
  });
  const imgs = /** @type {HTMLImageElement[]} */ (await Promise.all(o.images.map(load)));
  // Each picture at measuring size (2x the panel), the GMA shot cropped from the middle.
  const full = imgs.map((im) => {
    const c = document.createElement('canvas');
    c.width = PW * 2; c.height = PH * 2;
    const g = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'));
    const want = PW / PH, have = im.width / im.height;
    const sw = have > want ? im.height * want : im.width, sh = have > want ? im.height : im.width / want;
    g.imageSmoothingQuality = 'high';
    g.drawImage(im, (im.width - sw) / 2, (im.height - sh) / 2, sw, sh, 0, 0, c.width, c.height);
    return c;
  });
  /** sRGB 0..255 to CIELAB (D65). @param {number[]} c */
  const lab = (c) => {
    const lin = c.map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    const X = (0.4124 * lin[0] + 0.3576 * lin[1] + 0.1805 * lin[2]) / 0.95047;
    const Y = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
    const Z = (0.0193 * lin[0] + 0.1192 * lin[1] + 0.9505 * lin[2]) / 1.08883;
    const f = (/** @type {number} */ t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
    return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
  };
  /** Mean colour of a patch. @param {HTMLCanvasElement} c @param {number[] | null | undefined} r */
  const mean = (c, r) => {
    if (!r) return null;
    const g = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'));
    const d = g.getImageData(r[0] * 2, r[1] * 2, (r[2] - r[0]) * 2, (r[3] - r[1]) * 2).data;
    const s = [0, 0, 0];
    for (let i = 0; i < d.length; i += 4) { s[0] += d[i]; s[1] += d[i + 1]; s[2] += d[i + 2]; }
    const count = d.length / 4;
    return s.map((v) => Math.round(v / count));
  };
  const hex = (/** @type {number[] | null} */ c) => (c ? '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('') : '');
  const n = o.images.length, last = n - 1;
  const names = Object.keys(o.sets[last]);
  const rows = names.map((name) => {
    const cols = o.sets.map((set, i) => mean(full[i], set ? set[name] : null));
    const de = cols.slice(0, last).map((a) => {
      const b = cols[last];
      if (!a || !b) return null;
      const p = lab(a), q = lab(b);
      return Math.round(Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) * 10) / 10;
    });
    return { name, rgb: cols, hex: cols.map(hex), de };
  });

  // The picture: title, three labelled panels, then one row per patch.
  const out = document.createElement('canvas');
  out.width = PW * n + GAP * (n + 1);
  out.height = TOP + HEAD + PH + GAP + ROW * (rows.length + 1) + GAP;
  const g = /** @type {CanvasRenderingContext2D} */ (out.getContext('2d'));
  g.fillStyle = '#20232e';
  g.fillRect(0, 0, out.width, out.height);
  g.fillStyle = '#ffd94a';
  g.font = 'italic 700 28px Georgia, serif';
  if (o.title) g.fillText(o.title, GAP, 32);
  full.forEach((c, i) => {
    const x = GAP + i * (PW + GAP);
    g.fillStyle = '#fff';
    g.font = '600 22px system-ui, sans-serif';
    g.fillText(o.labels[i], x, TOP + 30);
    g.imageSmoothingQuality = 'high';
    g.drawImage(c, x, TOP + HEAD, PW, PH);
    // Outline the measured patches.
    g.strokeStyle = 'rgba(255, 217, 74, 0.9)';
    g.lineWidth = 2;
    for (const r of Object.values(o.sets[i] || {})) if (r) g.strokeRect(x + r[0], TOP + HEAD + r[1], r[2] - r[0], r[3] - r[1]);
  });
  let y = TOP + HEAD + PH + GAP;
  g.font = '600 18px system-ui, sans-serif';
  g.fillStyle = 'rgba(255,255,255,0.7)';
  g.fillText('Colour patch', GAP, y + 20);
  const COL = Math.min(330, (out.width - GAP - 260) / n);
  for (let i = 0; i < n; i++) g.fillText(o.labels[i] + (i < last ? '   (ΔE to GMA)' : ''), GAP + 260 + i * COL, y + 20);
  for (const r of rows) {
    y += ROW;
    g.fillStyle = '#fff';
    g.fillText(r.name, GAP, y + 20);
    r.rgb.forEach((c, i) => {
      const x = GAP + 260 + i * COL;
      if (!c) { g.fillStyle = 'rgba(255,255,255,0.4)'; g.fillText('not shown', x, y + 20); return; }
      g.fillStyle = r.hex[i];
      g.fillRect(x, y + 3, 60, ROW - 6);
      g.fillStyle = '#fff';
      g.fillText(r.hex[i] + (i < last && r.de[i] !== null ? `   ΔE ${r.de[i]}` : ''), x + 72, y + 20);
    });
  }
  return { jpeg: out.toDataURL('image/jpeg', 0.88), rows };
}

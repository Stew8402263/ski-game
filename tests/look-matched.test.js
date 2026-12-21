import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { sunDirection } from '../src/look/light.js';
import { srgbToLinear, hexToLinear, hexToSrgb, tintFactor } from '../src/look/composite.js';
import { lightBasis, fitShadowBox, groundCorners } from '../src/look/shadow-fit.js';
import { tileNoise, reliefHeights, packSlopes, grooveNormals } from '../src/look/snow-maps.js';
import { blurTaps, tiltMask, MAX_TAPS } from '../src/look/blur.js';
import { pineGeometry, pineCoreGeometry, PINE_KEYS } from '../src/look/pine.js';
import { rockGeometry, twigGeometry, ROCK_KEYS } from '../src/look/rocks.js';
import { figureGeometry, FIGURE_KEYS } from '../src/look/skier-figure.js';
import { createPlume, sprayAmount } from '../src/look/plume.js';
import { tuning } from '../src/config/tuning.js';
import { lookTuning } from '../src/config/tuning-look.js';

describe('the matched look: sun', () => {
  it('points the way the azimuth and height say', () => {
    const d = { x: 0, y: 0, z: 0 };
    sunDirection(90, 0, d);
    expect(d.x).toBeCloseTo(1, 6); // from the right
    expect(d.z).toBeCloseTo(0, 6);
    sunDirection(0, 0, d);
    expect(d.z).toBeCloseTo(-1, 6); // from downhill
    sunDirection(123, 90, d);
    expect(d.y).toBeCloseTo(1, 6); // straight overhead
  });

  it('is always one unit long, and higher suns point more upwards', () => {
    const d = { x: 0, y: 0, z: 0 };
    let lastY = -1;
    for (const el of [5, 18, 40, 70]) {
      sunDirection(65, el, d);
      expect(Math.hypot(d.x, d.y, d.z)).toBeCloseTo(1, 9);
      expect(d.y).toBeGreaterThan(lastY);
      lastY = d.y;
    }
  });
});

describe('the matched look: colour grade', () => {
  it('converts sRGB colours to linear light like the graphics chip does', () => {
    expect(srgbToLinear(0)).toBe(0);
    expect(srgbToLinear(1)).toBeCloseTo(1, 9);
    expect(srgbToLinear(0.5)).toBeCloseTo(0.214, 3);
    expect(hexToLinear(0xffffff)).toEqual([1, 1, 1].map((v) => expect.closeTo(v, 9)));
    expect(hexToSrgb(0xff8000)).toEqual([1, 128 / 255, 0]);
  });

  it('tints change colour but not brightness, and strength 0 changes nothing', () => {
    expect(tintFactor(0x3a6a9a, 0)).toEqual([1, 1, 1]);
    for (const hex of [0x3a6a9a, 0xffd8c8, 0x00ff00]) {
      const t = tintFactor(hex, 1);
      expect(0.2126 * t[0] + 0.7152 * t[1] + 0.0722 * t[2]).toBeCloseTo(1, 6);
      const half = tintFactor(hex, 0.5);
      half.forEach((v, i) => expect(v).toBeCloseTo((1 + t[i]) / 2, 9));
    }
  });
});

describe('the matched look: shadow box', () => {
  const sun = sunDirection(88, 26, { x: 0, y: 0, z: 0 });

  it('uses the same axes as three.js aims the shadow camera', () => {
    const { r, u, f } = lightBasis(sun);
    const cam = new THREE.OrthographicCamera();
    cam.position.set(sun.x * 10, sun.y * 10, sun.z * 10);
    cam.lookAt(0, 0, 0);
    cam.updateMatrixWorld();
    const e = cam.matrixWorld.elements;
    [r.x, r.y, r.z].forEach((v, i) => expect(v).toBeCloseTo(e[i], 9));
    [u.x, u.y, u.z].forEach((v, i) => expect(v).toBeCloseTo(e[4 + i], 9));
    [f.x, f.y, f.z].forEach((v, i) => expect(v).toBeCloseTo(-e[8 + i], 9));
  });

  it('covers every point with the margin, in whole steps, sliding in whole shadow pixels', () => {
    const pts = [{ x: -20, y: 8, z: -30 }, { x: 25, y: -5, z: 10 }, { x: 3, y: 0, z: 40 }, { x: -7, y: 2, z: 0 }];
    const o = { margin: 3, step: 2, mapSize: 2048 };
    const box = fitShadowBox(pts, sun, o);
    const { r, u } = box.basis;
    for (const p of pts) {
      const x = p.x * r.x + p.y * r.y + p.z * r.z, y = p.x * u.x + p.y * u.y + p.z * u.z;
      expect(Math.abs(x - box.cx)).toBeLessThanOrEqual(box.hw - o.margin + 1e-6 + (2 * box.hw) / o.mapSize);
      expect(Math.abs(y - box.cy)).toBeLessThanOrEqual(box.hh - o.margin + 1e-6 + (2 * box.hh) / o.mapSize);
    }
    expect(box.hw / o.step).toBeCloseTo(Math.round(box.hw / o.step), 9);
    expect(box.hh / o.step).toBeCloseTo(Math.round(box.hh / o.step), 9);
    const tx = (2 * box.hw) / o.mapSize;
    expect(box.cx / tx).toBeCloseTo(Math.round(box.cx / tx), 6);
  });

  it('finds where the camera sees the ground, and stops at the far limit when it misses', () => {
    const flat = () => 0;
    const cam = new THREE.PerspectiveCamera(40, 1.3, 0.1, 1000);
    cam.position.set(0, 30, 10);
    cam.lookAt(0, 0, 0);
    cam.updateMatrixWorld();
    const out = Array.from({ length: 5 }, () => ({ x: 0, y: 0, z: 0 }));
    groundCorners(cam, flat, 150, out);
    for (const p of out) expect(p.y).toBeCloseTo(0, 1); // to within a few centimetres
    expect(out[4].x).toBeCloseTo(0, 1); // the middle of the screen is where it looks
    expect(out[4].z).toBeCloseTo(0, 1);
    cam.lookAt(0, 30, -100); // level: the top corners never reach the ground
    cam.updateMatrixWorld();
    groundCorners(cam, flat, 150, out);
    // so the top-right one is the ground straight below the point 150 m along its ray
    const ray = new THREE.Vector3(1, 1, 0.5).unproject(cam).sub(cam.position).normalize();
    expect(out[2].x).toBeCloseTo(cam.position.x + ray.x * 150, 6);
    expect(out[2].z).toBeCloseTo(cam.position.z + ray.z * 150, 6);
    expect(out[2].y).toBe(0);
  });
});

describe('the matched look: snow relief', () => {
  it('noise repeats seamlessly across the tile', () => {
    const n = tileNoise(8, 3);
    for (const [x, y] of [[0.1, 0.2], [0.55, 0.9], [0.99, 0.01]]) {
      expect(n(x + 1, y)).toBeCloseTo(n(x, y), 9);
      expect(n(x, y + 1)).toBeCloseTo(n(x, y), 9);
      expect(n(x, y)).toBeGreaterThanOrEqual(0);
      expect(n(x, y)).toBeLessThanOrEqual(1);
    }
  });

  it('ripples and streaks wrap at the tile edges, so the snow shows no seams', () => {
    const size = 64;
    const { ripple, streak } = reliefHeights(size);
    // The step across the wrap is no bigger than the biggest step inside the tile.
    for (const g of [ripple, streak]) {
      let inside = 0, wrap = 0;
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size - 1; x++) inside = Math.max(inside, Math.abs(g[y * size + x + 1] - g[y * size + x]));
        wrap = Math.max(wrap, Math.abs(g[y * size] - g[y * size + size - 1]));
      }
      expect(wrap).toBeLessThanOrEqual(inside + 1e-9);
    }
  });

  it('packs slopes into bytes centred on flat, with the steepest slope filling the byte', () => {
    const size = 32;
    const { data, rippleMax, streakMax } = packSlopes(reliefHeights(size), size);
    expect(data.length).toBe(size * size * 4);
    expect(rippleMax).toBeGreaterThan(0);
    expect(streakMax).toBeGreaterThan(0);
    for (const pair of [[0, 1], [2, 3]]) {
      let lo = 255, hi = 0, sum = 0;
      for (let i = 0; i < data.length; i += 4) {
        for (const c of pair) { lo = Math.min(lo, data[i + c]); hi = Math.max(hi, data[i + c]); sum += data[i + c]; }
      }
      expect(lo === 0 || hi === 255).toBe(true);
      expect(sum / (size * size * 2)).toBeCloseTo(127.5, -1); // slopes over a whole tile average out to flat
    }
  });

  it('a ski groove dips in the middle and is flat at both edges', () => {
    const n = 64;
    const px = grooveNormals(n);
    const tilt = (/** @type {number} */ i) => (px[i * 4] - 127.5) / 127.5; // + = normal leans right
    expect(Math.abs(tilt(0))).toBeLessThan(0.02); // flat edges melt into the snow
    expect(Math.abs(tilt(n - 1))).toBeLessThan(0.02);
    expect(tilt(n / 4)).toBeGreaterThan(0.5); // left wall faces right, into the groove
    expect(tilt((3 * n) / 4)).toBeLessThan(-0.5); // right wall faces left
    for (let i = 0; i < n; i++) {
      expect(px[i * 4 + 2]).toBeGreaterThan(127); // always facing up
      expect(tilt(i)).toBeCloseTo(-tilt(n - 1 - i), 1); // the same both sides
    }
  });
});

describe('the matched look: tilt-shift blur', () => {
  it('blur weights add up to 1, so the picture keeps its brightness', () => {
    for (const sigma of [0.3, 1, 2.5, 5, 20]) {
      const { offsets, weights } = blurTaps(sigma);
      expect(offsets.length).toBe(MAX_TAPS + 1);
      // The middle read counts once, every other read twice (both sides).
      const total = weights[0] + 2 * weights.slice(1).reduce((a, b) => a + b, 0);
      expect(total).toBeCloseTo(1, 9);
      expect(offsets[0]).toBe(0);
      for (let i = 2; i < offsets.length; i++) if (weights[i] > 0) expect(offsets[i]).toBeGreaterThan(offsets[i - 1]);
    }
  });

  it('is sharp across the skier band and grows towards the top, bottom and sides', () => {
    const o = { focusY: 0.55, clear: 0.3, ramp: 0.35, edge: 0.2 };
    expect(tiltMask(0.5, 0.55, o)).toBe(0);
    expect(tiltMask(0.5, 0.3, o)).toBe(0);
    let last = -1;
    for (const y of [0.25, 0.2, 0.1, 0]) {
      const m = tiltMask(0.5, y, o);
      expect(m).toBeGreaterThan(last);
      last = m;
    }
    expect(tiltMask(0.5, -1, o)).toBe(1);
    expect(tiltMask(0, 0.55, o)).toBeCloseTo(0.2, 9); // the side edge only
    expect(tiltMask(0.5, 0.55, { ...o, edge: 1 })).toBe(0);
  });
});

describe('the matched look: pines, rocks and scrub', () => {
  const T = lookTuning.lookTrees;
  /** @param {THREE.BufferGeometry} g */
  const box = (g) => { g.computeBoundingBox(); return /** @type {THREE.Box3} */ (g.boundingBox); };
  /** @param {THREE.BufferGeometry} g */
  const allFinite = (g) => ['position', 'normal'].every((k) => g.getAttribute(k).array.every(Number.isFinite));

  it('a pine is 1 m tall, slender, stands on the ground and is the same every time', () => {
    const g = pineGeometry(T), b = box(g);
    expect(allFinite(g)).toBe(true);
    expect(b.min.y).toBeGreaterThan(-0.01);
    expect(b.max.y).toBeCloseTo(1, 1);
    expect(Math.max(b.max.x, -b.min.x, b.max.z, -b.min.z)).toBeLessThan(T.crown * 1.4);
    expect(Array.from(pineGeometry(T).getAttribute('position').array)).toEqual(Array.from(g.getAttribute('position').array));
  });

  it('a pine costs 6 triangles a blade plus its trunk', () => {
    const tris = pineGeometry(T).getAttribute('position').count / 3;
    expect(tris).toBe(T.tiers * T.blades * 6 + 10);
    expect(tris).toBeLessThan(500);
  });

  it('the shadow-only core fills the crown and leaves the trunk bare', () => {
    const b = box(pineCoreGeometry(T));
    expect(b.min.y).toBeCloseTo(T.bareTrunk, 5);
    expect(b.max.y).toBeCloseTo(1, 5);
  });

  it('snow lies only on rock facets that face up', () => {
    const snow = new THREE.Color(T.rockSnow);
    /** Snowy facets. @param {number} snowCap */
    const snowy = (snowCap) => {
      const g = rockGeometry({ ...T, snowCap }), c = g.getAttribute('color'), n = g.getAttribute('normal');
      expect(allFinite(g)).toBe(true);
      let count = 0;
      for (let i = 0; i < c.count; i += 3) {
        if (Math.abs(c.getX(i) - snow.r) > 1e-4) continue;
        count++;
        expect(n.getY(i)).toBeGreaterThan(snowCap - 1e-4);
      }
      return count;
    };
    expect(snowy(1)).toBe(0);
    expect(snowy(0.3)).toBeGreaterThan(snowy(0.8));
  });

  it('twigs grow up out of the snow, and every shape setting is one the sliders change', () => {
    const g = twigGeometry(T);
    expect(allFinite(g)).toBe(true);
    expect(box(g).max.y).toBeGreaterThan(0.4);
    expect([...PINE_KEYS, ...ROCK_KEYS].sort()).toEqual(Object.keys(T).sort());
  });
});

describe('the matched look: skier and spray', () => {
  const riding = { airborne: false, rail: -1, turnRate: 0.9, speed: 12, skid: 0, brake: 0 };

  it('the skier stands on the snow, crouched, at a person\'s size', () => {
    const F = lookTuning.lookSkier, g = figureGeometry(F);
    for (const k of /** @type {const} */ (['body', 'head', 'skis'])) expect(g[k].getAttribute('position').array.every(Number.isFinite)).toBe(true);
    g.body.computeBoundingBox();
    g.skis.computeBoundingBox();
    expect(/** @type {THREE.Box3} */ (g.skis.boundingBox).min.y).toBeCloseTo(0, 1);
    expect(/** @type {THREE.Box3} */ (g.body.boundingBox).min.y).toBeGreaterThan(0);
    expect(g.headAt.y).toBeGreaterThan(1);
    expect(figureGeometry({ ...F, crouchDeg: 0 }).headAt.y).toBeGreaterThan(g.headAt.y);
    for (const k of FIGURE_KEYS) expect(F[k]).toBeTypeOf('number');
  });

  it('spray needs a turn, speed and snow under the skis', () => {
    const P = lookTuning.lookSpray;
    expect(sprayAmount(riding, P)).toBeCloseTo(1, 6);
    expect(sprayAmount({ ...riding, turnRate: 0 }, P)).toBe(0);
    expect(sprayAmount({ ...riding, turnRate: -0.45 }, P)).toBeCloseTo(0.5, 6);
    expect(sprayAmount({ ...riding, speed: 0 }, P)).toBe(0);
    expect(sprayAmount({ ...riding, airborne: true }, P)).toBe(0);
    expect(sprayAmount({ ...riding, rail: 0 }, P)).toBe(0);
  });

  it('the tail appears while carving, dies away, and clears', () => {
    const scene = new THREE.Scene();
    const plume = createPlume(scene, tuning, () => 0);
    const mesh = /** @type {THREE.Mesh} */ (scene.children[0]);
    const info = mesh.geometry.getAttribute('aInfo');
    const alive = () => { let n = 0; for (let i = 0; i < info.count; i++) if (info.getX(i) >= 0) n++; return n; };
    const at = new THREE.Vector3();
    const ski = (/** @type {number} */ frames, /** @type {any} */ s) => {
      for (let i = 0; i < frames; i++) { at.z -= 0.2; plume.update(at, s, 1 / 60); }
    };
    ski(60, riding);
    expect(alive()).toBeGreaterThan(20);
    expect(alive()).toBeLessThan(info.count); // the pool never runs dry at the default settings
    ski(120, { ...riding, turnRate: 0 });
    expect(alive()).toBe(0);
    ski(30, riding);
    plume.clear();
    expect(alive()).toBe(0);
  });
});

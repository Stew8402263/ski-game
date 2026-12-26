// The clipmap ground (src/world/clipmap/): how the rings fit together, and
// that the snow they draw is where the skis are, within 2 cm.
import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { tuningDefaults as t } from '../src/config/tuning.js';
import { buildMountain } from '../src/world/mountain/mountain-build.js';
import { createClipmap } from '../src/world/clipmap/clipmap.js';
import { createSnowSurface } from '../src/look/snow.js';
import { jumpMesh } from '../src/world/mountain/jumps-mesh.js';
import { createCameraRig } from '../src/camera/camera-rig.js';
import { toWorld } from '../src/world/mountain/layout.js';
import { ROUTES, routeLine } from '../scripts/mountain/lines.mjs';
import {
  BLOCK, CELL0, N, cellOf, edgePoint, morphAt, morphStart, placeRings, ringAt, ringBlocks, ringCount, surfaceHeight, vertexHeight,
} from '../src/world/clipmap/rings.js';
import { createHeights, toHalf } from '../src/world/clipmap/heights.js';

const START = morphStart(t.clipmap.blend);
/** A repeatable random number. @param {number} seed */
const random = (seed) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
/** @param {number} cx @param {number} cz @param {number} [n] */
const ringsAt = (cx, cz, n = 8) => {
  const rings = Array.from({ length: n }, () => ({ lx: 0, lz: 0 }));
  placeRings(cx, cz, rings);
  return rings;
};
const bumpy = (/** @type {number} */ x, /** @type {number} */ z) => 6 * Math.sin(x * 0.13) * Math.cos(z * 0.17) + Math.sin(x * 0.9 + z * 0.7);
/** @type {import('../src/world/clipmap/rings.js').HeightOf} */
const bumps = (level, gx, gz) => bumpy(gx * cellOf(level), gz * cellOf(level));

describe('clipmap rings', () => {
  it('uses as many rings as the map needs', () => {
    expect(ringCount(760, 1120, t.clipmap.beyond)).toBe(8);
    expect(ringCount(200, 200, 0)).toBe(6);
    expect(ringCount(5, 5, 0)).toBe(1);
  });

  it('snaps each ring to its own grid and fits each inside the next', () => {
    const r = random(7);
    for (let k = 0; k < 500; k++) {
      const cx = r() * 760, cz = r() * 1120, rings = ringsAt(cx, cz);
      rings.forEach((ring, level) => {
        expect(Math.abs(ring.lx % 2)).toBe(0);
        expect(Math.abs((ring.lx + N / 2) * cellOf(level) - cx)).toBeLessThanOrEqual(cellOf(level) + 1e-9);
        let cells = 0;
        const seen = new Set();
        ringBlocks(rings, level, (gx, gz, w, d) => {
          expect(w > 0 && d > 0 && w <= BLOCK && d <= BLOCK).toBe(true);
          expect(gx >= ring.lx && gz >= ring.lz && gx + w <= ring.lx + N && gz + d <= ring.lz + N).toBe(true);
          cells += w * d;
          if (k < 5) for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) seen.add(`${gx + i},${gz + j}`);
        });
        // No cell drawn twice, and just the hole left out.
        expect(cells).toBe(level === 0 ? N * N : (N * N * 3) / 4);
        if (k < 5) expect(seen.size).toBe(cells);
      });
    }
  });

  it('is fully blended at the edge, however the ring is snapped, and not at all by the skier', () => {
    const r = random(11);
    for (let k = 0; k < 200; k++) {
      const cx = r() * 760, cz = r() * 1120;
      ringsAt(cx, cz).forEach((ring, level) => {
        for (const g of [0, 1, N / 2, N - 1, N]) {
          for (const [gx, gz] of [[0, g], [N, g], [g, 0], [g, N]]) expect(morphAt(ring.lx + gx, ring.lz + gz, level, cx, cz, START)).toBe(1);
        }
        expect(morphAt(Math.round(cx / cellOf(level)), Math.round(cz / cellOf(level)), level, cx, cz, START)).toBe(0);
        // Where the hole for the ring inside begins, this ring isn't blending yet.
        expect(morphAt(ring.lx + N / 4 - 1, ring.lz + N / 4 - 1, level, cx, cz, START)).toBe(0);
      });
    }
  });

  it('has exactly the same points on both sides of a shared edge', () => {
    const r = random(5), at = { x: 0, z: 0 };
    for (let k = 0; k < 40; k++) {
      const cx = r() * 760, cz = r() * 1120, rings = ringsAt(cx, cz);
      for (let level = 0; level < 7; level++) {
        const ring = rings[level], s = cellOf(level);
        for (let g = 0; g <= N; g++) {
          for (const [gx, gz] of [[0, g], [N, g], [g, 0], [g, N]]) {
            const p = edgePoint(ring.lx + gx, ring.lz + gz, ring, at);
            const y = vertexHeight(bumps, level, p.x, p.z, morphAt(p.x, p.z, level, cx, cz, START));
            // Every one lands on a point of the next ring, at the same height to the last digit.
            expect(p.x % 2 === 0 && p.z % 2 === 0).toBe(true);
            const m = morphAt(p.x / 2, p.z / 2, level + 1, cx, cz, START);
            expect(m).toBe(0);
            expect(y).toBe(vertexHeight(bumps, level + 1, p.x / 2, p.z / 2, m));
            expect(p.x * s).toBe((p.x / 2) * cellOf(level + 1));
          }
        }
      }
    }
  });

  it('draws the same surface before and after a ring steps along', () => {
    // Just either side of a step of ring 0 (and of every other ring, now and then).
    const e = 1e-7, r = random(3);
    for (let k = 1; k < 60; k++) {
      const cx = 100 + (2 * k + 1) * CELL0, cz = 200 + r() * 50;
      const a = ringsAt(cx - e, cz), b = ringsAt(cx + e, cz);
      expect(a[0].lx).not.toBe(b[0].lx);
      for (let i = 0; i < 200; i++) {
        const x = cx + (r() - 0.5) * 60, z = cz + (r() - 0.5) * 60;
        expect(Math.abs(surfaceHeight(bumps, a, x, z, cx - e, cz, START) - surfaceHeight(bumps, b, x, z, cx + e, cz, START))).toBeLessThan(1e-5);
      }
    }
  });

  it('has no gaps or steps between neighbouring triangles', () => {
    const cx = 300.3, cz = 400.7, rings = ringsAt(cx, cz), r = random(9);
    for (let level = 0; level < 5; level++) {
      const edge = (rings[level].lx + N) * cellOf(level);
      expect(ringAt(rings, edge - 1e-6, cz)).toBe(level);
      expect(ringAt(rings, edge + 1e-6, cz)).toBe(level + 1);
      for (let i = 0; i < 300; i++) {
        const z = cz + (r() - 0.5) * N * cellOf(level) * 0.98;
        expect(Math.abs(surfaceHeight(bumps, rings, edge - 1e-6, z, cx, cz, START) - surfaceHeight(bumps, rings, edge + 1e-6, z, cx, cz, START))).toBeLessThan(1e-4);
      }
    }
  });
});

describe('clipmap ground', () => {
  const M = buildMountain(t), snow = createSnowSurface(t), group = new THREE.Group();
  const surface = { groom: 1, dirX: 0, dirZ: -1 };
  const clipmap = /** @type {import('../src/world/clipmap/clipmap.js').Clipmap} */ (createClipmap({
    group, hf: M.hf, heightAt: M.shape.heightAt, surfaceAt: () => surface, snow, tuning: t,
  }));
  const jumps = jumpMesh(M.jumps, M.shape.heightAt, () => surface, new THREE.Color(1, 1, 1), snow.terrain);
  let buildMs = 0;
  beforeAll(() => { const from = performance.now(); clipmap.setVisible(true); buildMs = performance.now() - from; });

  it('starts quickly', () => { expect(buildMs).toBeLessThan(1000); }); // about 150 ms; the limit leaves room for a busy computer

  it('shows the fine jumps only with the clipmap', () => {
    expect(jumps.children.map((c) => c.visible)).toEqual([false, true]);
    clipmap.setVisible(false);
    expect(jumps.children.map((c) => c.visible)).toEqual([true, false]);
    clipmap.setVisible(true);
  });

  it('draws the jumps facing up', () => {
    const geo = /** @type {THREE.Mesh} */ (jumps.children[1]).geometry, p = geo.attributes.position, i = /** @type {THREE.BufferAttribute} */ (geo.index);
    const [a, b, c] = [0, 1, 2].map(() => new THREE.Vector3());
    const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 8000);
    const j = M.jumps[0];
    camera.position.set(j.x, M.shape.heightAt(j.x, j.z) + 25, j.z);
    camera.lookAt(j.x, 0, j.z);
    clipmap.update(camera);
    expect(geo.drawRange.count).toBeGreaterThan(100);
    for (let k = 0; k < geo.drawRange.count; k += 3) {
      a.fromBufferAttribute(p, i.getX(k)); b.fromBufferAttribute(p, i.getX(k + 1)); c.fromBufferAttribute(p, i.getX(k + 2));
      expect(b.sub(a).cross(c.sub(a)).y).toBeGreaterThan(0);
    }
  });

  it.each(/** @type {const} */ (['chase', 'mountain']))('is within 2 cm of the skis on every route (%s view)', (view) => {
    let worst = 0, where = '';
    for (const zoom of /** @type {const} */ (['near', 'far'])) {
      for (const name of Object.keys(ROUTES)) {
        const rig = createCameraRig({ shape: M.shape }, t, { view, zoom });
        rig.resize(669, 869, 'inner-upright');
        const line = routeLine(name), at = new THREE.Vector3(), speed = 22;
        const s = /** @type {any} */ ({ heading: 0, speed, vx: 0, vz: 0 });
        for (let k = 0; k + 1 < line.length; k++) {
          const a = line[k], b = line[k + 1], len = Math.hypot(b.x - a.x, b.z - a.z) || 1, n = Math.max(1, Math.round(len / (speed / 30)));
          s.vx = ((b.x - a.x) / len) * speed; s.vz = ((b.z - a.z) / len) * speed; s.heading = Math.atan2(s.vx, -s.vz);
          for (let i = 0; i < n; i++) {
            const x = a.x + ((b.x - a.x) * i) / n, z = a.z + ((b.z - a.z) * i) / n, y = M.shape.heightAt(x, z);
            rig.update(at.set(x, y, z), s, 1 / 30);
            clipmap.update(rig.camera);
            // Both skis, front to back.
            for (const [px, pz] of [[0, 0], [0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8]]) {
              const d = Math.abs(clipmap.drawnHeightAt(x + px, z + pz) - M.shape.heightAt(x + px, z + pz));
              if (d > worst || !Number.isFinite(d)) { worst = d; where = `${name} ${zoom} at ${(-x).toFixed(1)}, ${(-z).toFixed(1)}`; }
            }
          }
        }
      }
    }
    expect(worst, where).toBeLessThan(0.02);
  }, 30000);

  /** Looks at a spot from 24 m above and gives the worst error round it. @param {number} x0 @param {number} z0 @param {number} r */
  function worstNear(x0, z0, r) {
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 8000);
    let worst = 0, where = '';
    // A camera per 8 m square, as if skiing there.
    for (let cx = x0 - r; cx <= x0 + r; cx += 8) for (let cz = z0 - r; cz <= z0 + r; cz += 8) {
      camera.position.set(cx + 3, M.shape.heightAt(cx, cz) + 24, cz + 8);
      camera.lookAt(cx, M.shape.heightAt(cx, cz), cz);
      clipmap.update(camera);
      for (let x = cx - 4; x < cx + 4; x += 0.171) for (let z = cz - 4; z < cz + 4; z += 0.173) {
        const d = Math.abs(clipmap.drawnHeightAt(x, z) - M.shape.heightAt(x, z));
        if (d > worst) { worst = d; where = `${(-x).toFixed(1)}, ${(-z).toFixed(1)}`; }
      }
    }
    return { worst, where };
  }

  it('is within 2 cm all over and round every jump', () => {
    for (const j of M.jumps) {
      const w = worstNear(j.x, j.z, j.reach + 2);
      expect(w.worst, `${j.name} at ${w.where}`).toBeLessThan(0.02);
    }
  });

  it('is within 2 cm round the cliff', () => {
    const c = toWorld([150, 232]), w = worstNear(c.x, c.z, 40);
    expect(w.worst, w.where).toBeLessThan(0.02);
  });

  it('moving the fine windows a step at a time gives the same as filling them fresh', () => {
    const a = createHeights(M.hf), b = createHeights(M.hf), r = random(21);
    let cx = 380, cz = 500;
    for (let k = 0; k < 60; k++) {
      cx += (r() - 0.5) * (k % 20 === 19 ? 90 : 3); cz += (r() - 0.5) * 3;
      const rings = ringsAt(cx, cz);
      for (const level of [0, 1]) a.moveWindow(level, rings[level]);
    }
    const rings = ringsAt(cx, cz);
    for (const level of [0, 1]) {
      b.moveWindow(level, rings[level]);
      for (let i = 0; i <= N; i++) for (let k = 0; k <= N; k++) {
        const gx = rings[level].lx + i, gz = rings[level].lz + k;
        expect(a.read(level, gx, gz)).toBe(b.read(level, gx, gz));
        expect(a.read(level, gx, gz)).toBe(Math.fround(M.hf.heightAt(gx * cellOf(level) + M.hf.xMin, gz * cellOf(level) + M.hf.zMin)));
      }
    }
  });

  it('knows the lowest and highest ground in any rectangle', () => {
    const h = createHeights(M.hf), r = random(2), out = { low: 0, high: 0 };
    h.fill([], () => 0);
    for (let k = 0; k < 200; k++) {
      const x0 = r() * 700, z0 = r() * 1000, x1 = x0 + 2 + r() ** 4 * 300, z1 = z0 + 2 + r() ** 4 * 300;
      h.rangeIn(x0, z0, x1, z1, out);
      for (let i = 0; i < 40; i++) {
        const y = h.groundAt(x0 + r() * (x1 - x0), z0 + r() * (z1 - z0));
        expect(y).toBeGreaterThan(out.low); expect(y).toBeLessThan(out.high);
      }
    }
  });

  it('carries the snow on past the map edge without a step or a fold, and knows how high it goes', () => {
    const h = createHeights(M.hf), out = { low: 0, high: 0 }, r = random(5), L = 2, s = cellOf(L);
    h.fill([], () => 0);
    for (let gz = 40; gz < 1100; gz += 7) {
      const [a, b, c] = [-1, 0, 1].map((i) => h.read(L, i, gz));
      // The same slope on both sides (a mirror alone would turn it round).
      expect(Math.abs((c - b) - (b - a)), `at ${gz}`).toBeLessThan(0.05);
    }
    for (let k = 0; k < 200; k++) {
      const x0 = Math.floor(r() * 1400 - 350), z0 = Math.floor(r() * 1700 - 350), w = 2 + Math.floor(r() * 60);
      h.rangeIn(x0 * s, z0 * s, (x0 + w) * s, (z0 + w) * s, out);
      for (let i = 0; i < 40; i++) {
        const y = h.read(L, x0 + Math.floor(r() * w), z0 + Math.floor(r() * w));
        expect(y).toBeGreaterThan(out.low); expect(y).toBeLessThan(out.high);
      }
    }
  });

  it('turns numbers into 16-bit floats like three.js', () => {
    const from = [0, 1, -1, 0.5, 0.1, -3.14159, 280, 65000, -0.001, 1e-9, 1.03], to = new Uint16Array(from.length);
    toHalf(from, to);
    from.forEach((v, i) => expect(Math.abs(THREE.DataUtils.fromHalfFloat(to[i]) - v)).toBeLessThan(Math.max(1e-7, Math.abs(v) * 0.0005)));
  });
});

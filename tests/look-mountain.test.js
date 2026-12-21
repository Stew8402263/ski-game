// The parts of the look that only the mountain needs: far haze, simpler
// distant trees, tree heights, scrub, corduroy directions and snow bursts.
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { lookingOut } from '../src/look/sky.js';
import { pineGeometry } from '../src/look/pine.js';
import { createPlume } from '../src/look/plume.js';
import { asTint, palette } from '../src/world/look/palette.js';
import { mergeParts, box } from '../src/world/look/parts.js';
import { maskAt, treeHeight } from '../src/world/mountain/masks.js';
import { placeScrub } from '../src/world/mountain/props.js';
import { buildMountain } from '../src/world/mountain/mountain-build.js';
import { pointAlong } from '../src/world/mountain/run-path.js';
import { tuning, tuningDefaults } from '../src/config/tuning.js';

const M = buildMountain(tuning);

describe('sky and far haze', () => {
  const S = tuningDefaults.lookSky;
  const down = (/** @type {number} */ deg) => Math.sin((deg * Math.PI) / 180);
  it('the lab haze looking down, the far haze looking out, smoothly between', () => {
    expect(lookingOut(down(66), S)).toBe(0);
    expect(lookingOut(down(S.outDeg), S)).toBeCloseTo(1, 6);
    expect(lookingOut(down(-20), S)).toBe(1);
    const mid = lookingOut(down((S.downDeg + S.outDeg) / 2), S);
    expect(mid).toBeCloseTo(0.5, 6);
  });
});

describe('trees', () => {
  it('distant pines are much cheaper but the same height and about as wide', () => {
    const [near, mid, far] = /** @type {const} */ ([0, 1, 2]).map((d) => {
      const g = pineGeometry(tuningDefaults.lookTrees, 3, d);
      g.computeBoundingBox();
      const b = /** @type {THREE.Box3} */ (g.boundingBox);
      return { tris: g.getAttribute('position').count / 3, top: b.max.y, wide: b.max.x - b.min.x };
    });
    expect(mid.tris).toBeLessThan(near.tris / 4);
    expect(far.tris).toBeLessThan(mid.tris / 2);
    for (const g of [mid, far]) {
      expect(g.top).toBeCloseTo(near.top, 1);
      expect(Math.abs(g.wide / near.wide - 1)).toBeLessThan(0.35);
    }
  });
  it('bigger sizes are taller, and big trees more than their share', () => {
    const T = tuningDefaults.mountain;
    expect(treeHeight(1, T)).toBeCloseTo(T.treeHeight, 6);
    expect(treeHeight(1.4, T) / treeHeight(0.7, T)).toBeGreaterThan(2);
  });
});

describe('scrub', () => {
  it('stands beside the runs, never on them', () => {
    const T = tuning.mountain;
    const s = placeScrub(M.hf, M.ground.runMask, M.ground.edge, { spacing: T.scrubSpacing, chance: T.scrubChance, rockDeg: T.rockDeg });
    expect(s.count).toBeGreaterThan(100);
    let on = 0;
    for (let i = 0; i < s.count; i++) if (maskAt(M.hf, M.ground.runMask, s.data[i * 5], s.data[i * 5 + 1])) on++;
    expect(on / s.count).toBeLessThan(0.05); // the second and third twigs of a clump may touch the edge
  });
});

describe('corduroy', () => {
  it('follows the run downhill', () => {
    for (const p of M.ground.paths.filter((r) => r.def.groomed)) {
      const at = pointAlong(p, p.length * 0.4), { hf } = M;
      const k = Math.round((at.z - hf.zMin) / hf.cell) * hf.nx + Math.round((at.x - hf.xMin) / hf.cell);
      const dir = M.ground.runDir[k];
      expect(Math.cos(dir) * at.dx + Math.sin(dir) * at.dz).toBeGreaterThan(0.95);
    }
  });
});

describe('colours and bursts', () => {
  it('wild snow is no tint at all, and glow makes a part brighter', () => {
    const c = asTint(new THREE.Color(palette.offPiste));
    for (const v of [c.r, c.g, c.b]) expect(v).toBeCloseTo(1, 6);
    const lit = (/** @type {number | undefined} */ glow) => mergeParts([{ geo: box(1, 1, 1), color: palette.window, glow }]).getAttribute('color').getX(0);
    expect(lit(3)).toBeCloseTo(lit(undefined) * 3, 5);
  });
  it('a landing throws up puffs that settle and vanish', () => {
    const scene = new THREE.Scene(), plume = createPlume(scene, tuning, () => 0);
    const info = /** @type {THREE.Mesh} */ (scene.children[0]).geometry.getAttribute('aInfo');
    const alive = () => { let n = 0; for (let i = 0; i < info.count; i++) if (info.getX(i) >= 0) n++; return n; };
    plume.burst(0, 0, 0, 20, 3, 1, 5, 0);
    expect(alive()).toBe(20);
    const still = { airborne: false, rail: -1, turnRate: 0, speed: 0, skid: 0, brake: 0 };
    for (let i = 0; i < 60 * 5; i++) plume.update(new THREE.Vector3(), still, 1 / 60);
    expect(alive()).toBe(0);
  });
});

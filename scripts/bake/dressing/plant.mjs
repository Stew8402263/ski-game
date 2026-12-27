// Fills the tiles with trees, boulders and twigs. The tiles' edges wander and
// their numbers blend into each other, so the grid never shows, and beside
// protected ground everything starts out as thick as what already stands there.
import { distanceTo, ease, randomFrom, roughBumps } from '../grid.mjs';
import { BOULDER, CRAG, PINE, SNAG, SNOWY, STONE, STONES } from '../../../src/world/mountain/dressing/shapes.js';
import { TILES, dressingSettings } from './settings.mjs';
import { outsideLane } from './kickers.mjs';
import { timber } from './tiles.mjs';

/** @typedef {import('../../../src/world/mountain/dressing/codec.js').Planting} Planting */
/** @typedef {import('./survey.mjs').Survey} Survey */

/** Quick "is anything closer than r?" for things being placed. */
export function crowd() {
  const B = 8;
  /** @type {Map<number, number[][]>} */ const cells = new Map();
  const key = (/** @type {number} */ i, /** @type {number} */ j) => i * 65536 + j;
  return {
    /** @param {number} x @param {number} z @param {number} r its own radius @param {number} [group] things of the same group may stand closer */
    add(x, z, r, group = -1) {
      const k = key(Math.floor(x / B), Math.floor(z / B)), l = cells.get(k);
      if (l) l.push([x, z, r, group]); else cells.set(k, [[x, z, r, group]]);
    },
    /** Metres to the nearest edge of anything, up to `most`. @param {number} x @param {number} z @param {number} most @param {number} [group] left out */
    room(x, z, most, group = -2) {
      const reach = most + 3;
      let best = most;
      for (let i = Math.floor((x - reach) / B); i <= Math.floor((x + reach) / B); i++) {
        for (let j = Math.floor((z - reach) / B); j <= Math.floor((z + reach) / B); j++) {
          for (const o of cells.get(key(i, j)) ?? []) if (o[3] !== group) best = Math.min(best, Math.hypot(o[0] - x, o[1] - z) - o[2]);
        }
      }
      return best;
    },
  };
}

/**
 * @param {Survey} S @param {Uint8Array} tiles @param {import('./tiles.mjs').TileGrid} T
 * @param {typeof dressingSettings} o @param {number} seed
 * @param {import('./tiles.mjs').ThemedLine[]} lines @param {import('./kickers.mjs').Kicker[]} kickers
 * @param {(x: number, z: number) => number} protectedAt
 * @returns {Planting}
 */
export function plant(S, tiles, T, o, seed, lines, kickers, protectedAt) {
  const P = o.plant, chance = randomFrom(seed * 7919 + 13), g = S.grid;
  const xMax = g.xMin + (g.nx - 1) * g.cell, zMax = g.zMin + (g.nz - 1) * g.cell;
  const between = (/** @type {number[]} */ r) => r[0] + (r[1] - r[0]) * chance();
  const kindsOf = o.grow, away = distanceTo(g, S.fixed.map((v) => (v > 0 ? 1 : 0)));

  /** Which four tiles a spot takes after, and how much of each. */
  const near = [0, 0, 0, 0], share = [0, 0, 0, 0];
  /** @param {number} x @param {number} z */
  function mix(x, z) {
    // Fade the wander out beside fixed ground, or runs would seem to move.
    const w = P.wander * 2, u = x + w * roughBumps(x / P.wanderSize, z / P.wanderSize, seed + 41, 2), v = z + w * roughBumps(x / P.wanderSize, z / P.wanderSize, seed + 97, 2);
    const fx = (u - T.xMin) / T.size - 0.5, fz = (v - T.zMin) / T.size - 0.5, i = Math.floor(fx), j = Math.floor(fz), a = ease(fx - i), b = ease(fz - j);
    const at = (/** @type {number} */ p, /** @type {number} */ q) => tiles[Math.max(0, Math.min(T.nz - 1, q)) * T.nx + Math.max(0, Math.min(T.nx - 1, p))];
    near[0] = at(i, j); near[1] = at(i + 1, j); near[2] = at(i, j + 1); near[3] = at(i + 1, j + 1);
    share[0] = (1 - a) * (1 - b); share[1] = a * (1 - b); share[2] = (1 - a) * b; share[3] = a * b;
  }
  /** One of the four, by its share. */
  function pickTile() {
    let r = chance();
    for (let k = 0; k < 4; k++) if ((r -= share[k]) <= 0) return near[k];
    return near[3];
  }
  /** Things for each square metre: 1 / the tiles' `what`, blended. @param {'area' | 'stones' | 'crags' | 'twigs'} what */
  function thick(what) {
    let sum = 0;
    for (let k = 0; k < 4; k++) { const v = kindsOf[TILES[near[k]]][what]; if (v) sum += share[k] / v; }
    return sum;
  }

  // Trees already standing: they keep their gaps too.
  const trunks = crowd();
  /** @type {number[][]} */ const standing = [];
  for (let i = 0; i < S.standing.length; i += 3) { trunks.add(S.standing[i], S.standing[i + 1], 0.5); standing.push([S.standing[i], S.standing[i + 1]]); }
  /** Trees for each square metre on the protected ground around a spot, or −1 if there's hardly any near. */
  const reach = 26, inside = crowdCount(standing);
  function besideThick(/** @type {number} */ x, /** @type {number} */ z) {
    let cells = 0;
    for (let b = -6; b <= 6; b++) for (let a = -6; a <= 6; a++) if (Math.hypot(a, b) * 4 < reach && S.fixed[S.at(x + a * 4, z + b * 4)] > 0 && !S.run[S.at(x + a * 4, z + b * 4)]) cells++;
    return cells < 8 ? -1 : inside(x, z, reach) / (cells * 16);
  }
  /** Metres to the nearest off-run line. @param {number} x @param {number} z */
  function toLine(x, z) {
    let d = Infinity;
    for (const l of lines) for (let q = 0; q < l.points.length; q += 2) d = Math.min(d, Math.hypot(l.points[q] - x, l.points[q + 1] - z));
    return d;
  }
  const free = (/** @type {number} */ x, /** @type {number} */ z, /** @type {number} */ extra) =>
    protectedAt(x - 0.1, z - 0.1) <= 0 && protectedAt(x + 0.1, z + 0.1) <= 0 && // saving rounds places a little
    x > g.xMin + 5 && z > g.zMin + 5 && x < xMax - 5 && z < zMax - 5 && protectedAt(x, z) <= 0 &&
    kickers.every((K) => outsideLane(K, o.kickers.clear, x, z) > extra) && toLine(x, z) > P.lane + extra;

  /** @type {Planting} */ const out = { trees: [], rocks: [], scrub: [], dense: new Uint8Array(g.nx * g.nz) };
  const rocks = crowd();
  const area = (xMax - g.xMin) * (zMax - g.zMin);
  // Beside the highest runs trees take after the ones already there, but none stands above this (3 m to spare: heights are read every 4 m).
  const bareAbove = o.land.treeLine + o.land.treeLineFade + o.land.treeLineWander * 2 - 3;

  // Two small trees mark each kicker.
  kickers.forEach((K, i) => {
    for (const side of [-o.kickers.gate, o.kickers.gate]) {
      const x = K.x - K.dz * side - K.dx * 1.5, z = K.z + K.dx * side - K.dz * 1.5;
      if (protectedAt(x, z) > 0 || trunks.room(x, z, 3) < 3) continue;
      const size = 0.62 + 0.12 * chance();
      if (S.slopeAt(x, z) > o.land.treeTooSteep || timber(o.land, seed, x, z, S.high[S.at(x, z)]) <= 0) continue;
      out.trees.push(tree(x, z, size, PINE));
      trunks.add(x, z, 0.4, -100 - i);
    }
  });

  // Boulders first, so trees keep clear of them.
  const boulderTries = Math.round((area / 270) * 2.2);
  for (let q = 0; q < boulderTries; q++) {
    const x = g.xMin + chance() * (xMax - g.xMin), z = g.zMin + chance() * (zMax - g.zMin);
    mix(x, z);
    if (chance() > (thick('stones') * 270) / 2.2 * 1.35) continue;
    const r = P.boulder[0] + (P.boulder[1] - P.boulder[0]) * chance() ** 1.7;
    if (free(x, z, r + P.rockLane) && rocks.room(x, z, P.boulderGap) >= P.boulderGap - r && trunks.room(x, z, 6) > r + 2.6) {
      out.rocks.push({ x, z, size: r, yaw: chance() * Math.PI * 2, kind: BOULDER });
      rocks.add(x, z, r);
    }
    for (let c = Math.floor(chance() * (P.stonesEach + 1)); c > 0; c--) {
      const a = chance() * Math.PI * 2, d = r + 0.6 + chance() ** 1.5 * 6, size = between(P.stone);
      const sx = x + Math.cos(a) * d, sz = z + Math.sin(a) * d;
      if (free(sx, sz, -1.5) && trunks.room(sx, sz, 2) > size) out.rocks.push({ x: sx, z: sz, size, yaw: chance() * Math.PI * 2, kind: STONE });
    }
  }
  // Rows of crags along steep faces, lying across the slope.
  const cragTries = Math.round((area / 210) * 2.2);
  for (let q = 0; q < cragTries; q++) {
    let x = g.xMin + chance() * (xMax - g.xMin), z = g.zMin + chance() * (zMax - g.zMin);
    mix(x, z);
    const m = S.at(x, z);
    if (chance() > (thick('crags') * 210) / 2.2 * 1.5 * ease((S.steep[m] - 34) / 8)) continue;
    const slope = (/** @type {number} */ px, /** @type {number} */ pz) => { const e = S.at(px, pz); return Math.atan2(S.high[e + g.nx] - S.high[e - g.nx], S.high[e + 1] - S.high[e - 1]); };
    const wide = STONES[CRAG].wide;
    let r = between(P.crag);
    for (let c = Math.round(between(P.cragsEach)), big = 0.85; c > 0; c--, big *= 0.85) {
      const a = slope(x, z) + Math.PI / 2 + (chance() - 0.5) * 0.5;
      if (!free(x, z, r * wide + P.rockLane) || rocks.room(x, z, P.cragGap, q + 1000) < P.cragGap - r || trunks.room(x, z, 6) < r * wide + 2.2 || S.steep[S.at(x, z)] < 33) break;
      out.rocks.push({ x, z, size: r, yaw: -a + (chance() - 0.5) * 0.4, kind: CRAG });
      rocks.add(x, z, r * wide, q + 1000);
      // A way through between each two: a notch between touching rocks would trap a skier.
      const next = Math.max(P.crag[0], between(P.crag) * big), on = (r + next) * wide + between(P.cragWay);
      r = next;
      x += Math.cos(a) * on; z += Math.sin(a) * on;
    }
  }

  // Trees, clump by clump.
  const thickest = 1 / 26, tries = Math.round(area * thickest * 2.6);
  for (let q = 0; q < tries; q++) {
    const x = g.xMin + chance() * (xMax - g.xMin), z = g.zMin + chance() * (zMax - g.zMin), m = S.at(x, z);
    if (protectedAt(x, z) > 0) continue;
    mix(x, z);
    const near = 1 - ease(away[m] / P.blend);
    let want = thick('area') * (1 + P.patchy * 2 * roughBumps(x / P.patchSize, z / P.patchSize, seed + 23, 2));
    const wood = timber(o.land, seed, x, z, S.high[m]) * (1 - ease((S.steep[m] - o.land.treeSteep) / (o.land.treeTooSteep + 1 - o.land.treeSteep)));
    want *= wood;
    let like = kindsOf[TILES[pickTile()]];
    if (near > 0) {
      const there = besideThick(x, z);
      if (there >= 0) want += (there * 0.95 - want) * near;
      if (chance() < near) like = kindsOf.bank;
    }
    if (chance() * thickest * 1.35 > want) continue;
    const gap = near > 0.5 ? Math.min(like.gap, 5) : like.gap;
    if (trunks.room(x, z, gap) < gap - 0.5 || rocks.room(x, z, P.boulderToTree) < P.boulderToTree) continue;
    let size = like.size[0] + (like.size[1] - like.size[0]) * chance() ** 0.9;
    size *= 0.72 + 0.28 * wood;
    const many = 1 + Math.floor(chance() * like.clump);
    let cx = x, cz = z;
    for (let c = 0; c < many; c++) {
      if (c) {
        const a = chance() * Math.PI * 2, d = between(P.clumpGap);
        cx = x + Math.cos(a) * d; cz = z + Math.sin(a) * d;
        size *= 0.62 + 0.35 * chance();
      }
      size = Math.max(0.45, size);
      if (!free(cx, cz, size * 0.5) || trunks.room(cx, cz, gap, q) < gap - 1.6 || rocks.room(cx, cz, 3) < 2.5 || trunks.room(cx, cz, 1.7) < 1.2) continue;
      if (S.slopeAt(cx, cz) > o.land.treeTooSteep || S.high[S.at(cx, cz)] > bareAbove) continue;
      const high = S.high[m], laden = P.snowy * ease((high - P.snowyFrom) / (o.land.treeLine - P.snowyFrom)) * (1 + 1.2 * roughBumps(cx / 60, cz / 60, seed + 5, 1));
      const kind = chance() < like.snag * (1 + 2 * (1 - wood)) ? SNAG : chance() < laden ? SNOWY : PINE;
      out.trees.push(tree(cx, cz, size, kind));
      trunks.add(cx, cz, size * 0.5, q);
    }
  }

  // Twigs.
  const twigTries = Math.round(area / 300);
  for (let q = 0; q < twigTries; q++) {
    const x = g.xMin + chance() * (xMax - g.xMin), z = g.zMin + chance() * (zMax - g.zMin);
    mix(x, z);
    if (chance() > thick('twigs') * 300 || !free(x, z, -3) || S.steep[S.at(x, z)] > 38) continue;
    for (let c = 1 + Math.floor(chance() * 3), k = 0; k < c; k++) out.scrub.push({ x: x + k * (chance() - 0.3) * 1.6, z: z + k * (chance() - 0.3) * 1.6, size: 0.7 + 0.8 * chance(), yaw: chance() * Math.PI * 2 });
  }

  // The forest floor: wherever enough trees stand close by.
  const count = crowdCount([...standing, ...out.trees.map((t) => [t.x, t.z])]);
  for (let k = 0; k < out.dense.length; k++) out.dense[k] = S.fixed[k] <= 0 && count(g.xMin + (k % g.nx) * g.cell, g.zMin + Math.floor(k / g.nx) * g.cell, 10) >= 4 ? 1 : 0;
  return out;

  /** @param {number} x @param {number} z @param {number} size @param {number} kind */
  function tree(x, z, size, kind) {
    return { x, z, size, kind, yaw: chance() * Math.PI * 2, lean: chance() ** 2, wide: 0.8 + 0.5 * chance() };
  }
}

/** Counts spots near a place. @param {number[][]} spots */
export function crowdCount(spots) {
  const B = 16;
  /** @type {Map<number, number[][]>} */ const cells = new Map();
  for (const s of spots) {
    const k = Math.floor(s[0] / B) * 65536 + Math.floor(s[1] / B), l = cells.get(k);
    if (l) l.push(s); else cells.set(k, [s]);
  }
  return (/** @type {number} */ x, /** @type {number} */ z, /** @type {number} */ r) => {
    let n = 0;
    for (let i = Math.floor((x - r) / B); i <= Math.floor((x + r) / B); i++) for (let j = Math.floor((z - r) / B); j <= Math.floor((z + r) / B); j++) for (const s of cells.get(i * 65536 + j) ?? []) if (Math.hypot(s[0] - x, s[1] - z) < r) n++;
    return n;
  };
}

/** The solid things of a planting as [x, z, radius], the way the game crashes into them. @param {Planting} p */
export function solids(p) {
  const out = p.trees.map((t) => [t.x, t.z, 0.5 * t.size]);
  for (const r of p.rocks) if (STONES[r.kind].solid) out.push([r.x, r.z, STONES[r.kind].wide * r.size]);
  return out;
}

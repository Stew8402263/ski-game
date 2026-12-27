// Finds natural kickers: places off the runs where the ground already rolls
// over like a lip. A robot skis straight at each likely spot at a few speeds,
// and only the ones that give good air and a smooth landing are kept.
import { drive } from './robot.mjs';

/** @typedef {{ x: number, z: number, dx: number, dz: number, run: number, land: number }} Kicker the lip, which way, and metres of run-in and of flight and landing to keep clear */

/**
 * @param {import('./survey.mjs').Mountain} M @param {{ shape: import('../../../src/world/slope.js').WorldShape }} world with only the trees that stay
 * @param {import('./explore.mjs').Track[]} tracks where skiers go
 * @param {import('./settings.mjs').DressingSettings['kickers']} o
 * @returns {Kicker[]}
 */
export function findKickers(M, world, tracks, o) {
  const h = M.hf.heightAt, n = { x: 0, y: 1, z: 0 }, deg = 180 / Math.PI;
  /** @type {(Kicker & { roll: number, score: number })[]} */ const spots = [];
  const seen = new Set();
  for (const t of tracks) {
    for (let i = 0; i < t.points.length; i += 2) {
      // Look around each spot for the sharpest roll.
      for (let q = 0; q < 5; q++) {
        const x0 = Math.round(t.points[i] + [0, 6, -6, 0, 0][q]), z0 = Math.round(t.points[i + 1] + [0, 0, 0, 6, -6][q]), k = `${x0 >> 1},${z0 >> 1}`;
        if (seen.has(k) || M.protectedAt(x0, z0) > 0) continue;
        seen.add(k);
        M.hf.normalAt(x0, z0, n);
        const l = Math.hypot(n.x, n.z);
        if (l < 0.1) continue;
        const dx = n.x / l, dz = n.z / l, at = (/** @type {number} */ s) => h(x0 + dx * s, z0 + dz * s);
        const before = Math.atan((at(-9) - at(-1)) / 8) * deg, after = Math.atan((at(2) - at(12)) / 10) * deg, far = Math.atan((at(12) - at(30)) / 18) * deg;
        if (after - before < 8 || before > 30 || before < -4 || far > o.landing[1] || far < o.landing[0] - 4) continue;
        spots.push({ x: x0, z: z0, dx, dz, run: o.runIn, land: 0, roll: after - before, score: 0 });
      }
    }
  }
  spots.sort((a, b) => b.roll - a.roll);
  /** @type {typeof spots} */ const good = [];
  for (const s of spots.slice(0, o.tries)) {
    let land = 0, total = 0;
    for (const speed of o.speeds) {
      const from = { x: s.x - s.dx * o.runIn, z: s.z - s.dz * o.runIn, heading: Math.atan2(s.dx, -s.dz), speed };
      let ended = -1, up = false, upAt = 0, sawAir = 0, tookOff = 99;
      const r = drive(world, from, (k, time) => {
        const along = (k.x - s.x) * s.dx + (k.z - s.z) * s.dz;
        if (k.airborne && !up) { up = true; upAt = time; if (Math.abs(along) < 9) tookOff = along; }
        if (!k.airborne && up) { up = false; if (tookOff < 99 && time - upAt > sawAir) { sawAir = time - upAt; ended = along; } }
        return along > 75 ? null : from.heading;
      }, { cap: 30, limit: 14, giveUp: 1, react: 0.05 });
      if (!r.done || r.crashes.length || sawAir > o.mostAir || (sawAir < o.leastAir && speed > o.speeds[0])) { total = -1; break; }
      if (sawAir < o.leastAir) continue; // a slow skier may just roll over it
      const slope = Math.atan((h(s.x + s.dx * (ended - 1), s.z + s.dz * (ended - 1)) - h(s.x + s.dx * (ended + 9), s.z + s.dz * (ended + 9))) / 10) * deg;
      if (slope < o.landing[0] || slope > o.landing[1]) { total = -1; break; }
      land = Math.max(land, ended); total += sawAir;
    }
    if (total <= 0) continue;
    // Everything it needs clear has to be free ground, or clear already.
    s.land = land + o.after; s.score = total;
    let ok = true;
    for (let a = -s.run; a <= s.land && ok; a += 2) {
      for (const side of [-o.clear, 0, o.clear]) {
        const x = s.x + s.dx * a - s.dz * side, z = s.z + s.dz * a + s.dx * side;
        if (world.shape.treesNear?.(x, z, 2.2).length) ok = false;
      }
    }
    if (ok) good.push(s);
  }
  good.sort((a, b) => b.score - a.score);
  /** @type {Kicker[]} */ const out = [];
  for (const { x, z, dx, dz, run, land } of good) {
    if (out.length < o.count && out.every((k) => Math.hypot(k.x - x, k.z - z) > o.apart)) out.push({ x, z, dx: Math.round(dx * 1000) / 1000, dz: Math.round(dz * 1000) / 1000, run, land: Math.round(land) });
  }
  return out;
}

/** Metres outside a kicker's clear lane (0 or less = in it). @param {Kicker} k @param {number} clear @param {number} x @param {number} z */
export function outsideLane(k, clear, x, z) {
  const along = (x - k.x) * k.dx + (z - k.z) * k.dz, side = Math.abs((z - k.z) * k.dx - (x - k.x) * k.dz);
  return Math.max(side - clear, along - k.land, -k.run - along);
}

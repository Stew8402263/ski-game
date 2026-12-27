// Is a planted mountain good to ski? Everything here has to pass, or the
// layout is thrown away and the next seed is tried.
import { clearStep, reachFromRuns, roomAround, STEPS } from './survey.mjs';
import { fly, outsideLane } from './kickers.mjs';
import { solids } from './plant.mjs';
import { tileIndex } from './tiles.mjs';
import { fits } from './wfc.mjs';
import { LINE_CAP, LINE_TRIES, skiLine } from './robot.mjs';
import { dropSkier } from '../../mountain/drops.mjs';

/** @typedef {import('./survey.mjs').Survey} Survey */

/**
 * Every spot a skier can get back to a run from, going downhill (or nearly), through gaps wide enough.
 * @param {Survey} S @param {(from: number, to: number) => boolean} open
 */
export function waysHome(S, open) {
  const { nx, nz, cell } = S.grid, home = new Uint8Array(nx * nz);
  /** @type {number[]} */ const queue = [];
  for (let k = 0; k < home.length; k++) if (S.run[k]) { home[k] = 1; queue.push(k); }
  while (queue.length) {
    const k = /** @type {number} */ (queue.pop()), i = k % nx, j = (k - i) / nx;
    for (const [a, b, far] of STEPS) {
      const ii = i + a, jj = j + b, m = jj * nx + ii;
      if (ii < 0 || jj < 0 || ii >= nx || jj >= nz || home[m] || S.high[m] < S.high[k] - 0.05 * far * cell || !open(k, m)) continue;
      home[m] = 1; queue.push(m);
    }
  }
  return home;
}

/** Joined-up pieces of free ground bigger than `least` points: the forest between two runs, the bowls outside… @param {Survey} S @param {number} least */
export function areas(S, least) {
  const { nx, nz } = S.grid, id = new Int16Array(nx * nz).fill(-1);
  /** @type {number[][]} */ const out = [];
  for (let start = 0; start < id.length; start++) {
    if (S.fixed[start] > 0 || id[start] >= 0) continue;
    const list = [start];
    id[start] = out.length;
    for (let q = 0; q < list.length; q++) {
      const k = list[q], i = k % nx;
      for (const m of [i ? k - 1 : -1, i < nx - 1 ? k + 1 : -1, k - nx, k + nx]) if (m >= 0 && m < id.length && S.fixed[m] <= 0 && id[m] < 0) { id[m] = out.length; list.push(m); }
    }
    out.push(list);
  }
  return out.filter((l) => l.length >= least);
}

/**
 * @param {object} o
 * @param {Survey} o.S @param {import('../../../src/world/mountain/dressing/codec.js').Planting} o.planting
 * @param {Uint8Array} o.tiles @param {import('./tiles.mjs').TileGrid} o.grid @param {number[]} o.beside
 * @param {import('./tiles.mjs').ThemedLine[]} o.lines @param {import('./kickers.mjs').Kicker[]} o.kickers
 * @param {(x: number, z: number) => number} o.protectedAt
 * @param {{ shape: import('../../../src/world/slope.js').WorldShape }} o.world the finished mountain, to ski on
 * @param {import('./settings.mjs').DressingSettings} o.settings
 * @returns {{ problems: string[], notes: string[] }}
 */
export function checkDressing({ S, planting, tiles, grid, beside, lines, kickers, protectedAt, world, settings: o }) {
  /** @type {string[]} */ const problems = [];
  /** @type {string[]} */ const notes = [];
  const pc = (/** @type {number} */ v) => `${(v * 100).toFixed(1)}%`;
  const need = (/** @type {string} */ what, /** @type {number} */ v, /** @type {number} */ least) => { notes.push(`${what}: ${pc(v)}`); if (v < least) problems.push(`${what}: ${pc(v)}, wants ${pc(least)}`); };

  if (!fits(tiles, grid.nx, beside)) problems.push('two tiles sit side by side that may not');
  const things = solids(planting);
  const wrong = things.filter(([x, z]) => protectedAt(x, z) > 0).length;
  if (wrong) problems.push(`${wrong} trees or boulders on protected ground`);
  for (const [i, K] of kickers.entries()) {
    const inWay = things.filter(([x, z, r]) => outsideLane(K, o.kickers.clear - 0.2, x, z) < r && outsideLane({ ...K, run: 1, land: 2 }, o.kickers.gate + 3, x, z) > 0);
    if (inWay.length) problems.push(`${inWay.length} things in the way of kicker ${i + 1}`);
    // With today's movement: when that changes, a lip may no longer throw anyone.
    const flights = o.kickers.speeds.map((speed) => fly(world.shape.heightAt, world, K, speed, o.kickers)), airs = flights.map((f) => f.air.toFixed(2)).join(', ');
    notes.push(`kicker ${i + 1}: ${airs} s of air`);
    if (flights.some((f) => !f.good)) problems.push(`kicker ${i + 1} doesn't throw you well (${airs} s of air at ${o.kickers.speeds.join(', ')} m/s)`);
  }

  // Room between everything solid, old trees included.
  const old = [];
  for (let i = 0; i < S.standing.length; i += 3) old.push([S.standing[i], S.standing[i + 1], 0.5 * S.standing[i + 2]]);
  const before = roomAround(S.grid, old, 6), room = roomAround(S.grid, [...old, ...things], 6), g = S.grid;

  // Glades: wide gaps all through, joined up with each other.
  const glade = new Uint8Array(tiles.length);
  tiles.forEach((t, k) => { glade[k] = t === tileIndex.glade ? 1 : 0; });
  const step = 2, w = grid.nx * grid.size / step, d = grid.nz * grid.size / step, inGlade = (/** @type {number} */ i, /** @type {number} */ j) => glade[Math.floor((j * step) / grid.size) * grid.nx + Math.floor((i * step) / grid.size)] === 1;
  const wide = new Uint8Array(w * d);
  for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) if (room(g.xMin + (i + 0.5) * step, g.zMin + (j + 0.5) * step) >= o.checks.gladeRoom) wide[j * w + i] = 1;
  const seen = new Uint8Array(w * d);
  /** @type {number[]} */ const queue = [];
  let wideGlade = 0, anyGlade = 0, joined = 0;
  for (let j = 0; j < d; j++) {
    for (let i = 0; i < w; i++) {
      if (inGlade(i, j)) { anyGlade++; wideGlade += wide[j * w + i]; } else if (wide[j * w + i]) { seen[j * w + i] = 1; queue.push(j * w + i); }
    }
  }
  while (queue.length) {
    const k = /** @type {number} */ (queue.pop()), i = k % w, j = (k - i) / w;
    if (inGlade(i, j)) joined++;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const m = (j + b) * w + i + a;
      if (i + a >= 0 && j + b >= 0 && i + a < w && j + b < d && !seen[m] && wide[m]) { seen[m] = 1; queue.push(m); }
    }
  }
  need(`glade snow with at least ${2 * o.checks.gladeRoom} m gaps, joined up`, joined / Math.max(1, wideGlade), o.checks.glade);
  notes.push(`${pc(wideGlade / Math.max(1, anyGlade))} of glade snow is that far from any trunk`);

  // In and out of everywhere off the runs, compared with the bare mountain.
  const R = { speed: 16, topSpeed: 18, least: 3.5, friction: 0.05, drag: 0.005, gravity: 9.81 }, r = o.checks.room;
  const could = reachFromRuns(S, R, (k, m) => clearStep(g, before, k, m, r)).energy, can = reachFromRuns(S, R, (k, m) => clearStep(g, room, k, m, r)).energy;
  const home = waysHome(S, (k, m) => clearStep(g, room, k, m, r)), homeBefore = waysHome(S, (k, m) => clearStep(g, before, k, m, r));
  const clear = (/** @type {number} */ k) => room(g.xMin + (k % g.nx) * g.cell, g.zMin + Math.floor(k / g.nx) * g.cell) >= r;
  let into = 0, intoAll = 0, out = 0, outAll = 0;
  for (const area of areas(S, 40)) {
    let a = 0, b = 0, c = 0, e = 0;
    for (const k of area) if (clear(k)) { if (could[k] > 0) { b++; if (can[k] > 0) a++; } if (homeBefore[k]) { e++; if (home[k]) c++; } }
    into += a; intoAll += b; out += c; outAll += e;
    const k = area[area.length >> 1], where = `the ${(area.length * 16 / 1e4).toFixed(1)} hectares round ${Math.round(-(g.xMin + (k % g.nx) * g.cell))}, ${Math.round(-(g.zMin + Math.floor(k / g.nx) * g.cell))}`;
    if (b && a < b * 0.8) problems.push(`no good way into ${where} (${pc(a / b)})`);
    if (c < e * 0.9) problems.push(`no good way out of ${where} (${pc(c / Math.max(1, e))})`);
  }
  need('off-run snow with a way in', into / Math.max(1, intoAll), o.checks.wayIn);
  need('off-run snow with a way out', out / Math.max(1, outAll), o.checks.wayOut);

  // Ski every line.
  let crashes = 0, runs = 0;
  const isNew = (/** @type {import('./robot.mjs').Crash} */ c) => c.kind === 'tree' && things.some(([x, z, r]) => Math.hypot(x - c.x, z - c.z) < r + 1.2);
  for (const l of lines) {
    let bad = 0, done = 0, all = 0;
    for (const [aside, speed] of LINE_TRIES) {
      const s = skiLine(world, l.points, { aside, speed, cap: LINE_CAP });
      bad += s.crashes.filter(isNew).length; all += s.crashes.length; if (s.share > 0.95) done++;
    }
    crashes += bad; runs += LINE_TRIES.length;
    notes.push(`${l.name}: ${done} of ${LINE_TRIES.length} robots got down it, ${bad} crashes into new things (${all} in all)`);
    if (done < LINE_TRIES.length * 0.6) problems.push(`${l.name} can't be followed (${done} of ${LINE_TRIES.length})`);
  }
  const each = crashes / Math.max(1, runs);
  notes.push(`${each.toFixed(2)} crashes into new things for each robot on a line`);
  if (each > o.checks.crashes) problems.push(`${each.toFixed(2)} crashes into new things for each robot on a line`);
  return { problems, notes };
}

/**
 * Drops skiers all over the mountain (the same test as scripts/mountain/drops.mjs), and stops at the first who never gets to the lodge.
 * @param {Parameters<typeof dropSkier>[0]} M the finished mountain @param {import('./settings.mjs').DressingSettings['checks']} o
 * @returns {{ problems: string[], notes: string[] }}
 */
export function checkDrops(M, o) {
  let n = 0, crashes = 0, longest = 0, stuck = 0;
  /** @type {Set<string>} */ const nooks = new Set();
  for (const gap of o.drops) {
    for (let x = M.hf.xMin + 20; x < M.hf.xMax - 10; x += gap) {
      for (let z = M.hf.zMin + 20; z < M.hf.zMax - 10; z += gap) {
        const r = dropSkier(M, x, z, o.dropLimit);
        if (!r.ok && !r.fellThrough && notOurs(M, r.s)) { nooks.add(`${Math.round(-r.s.x)}, ${Math.round(-r.s.z)}`); n++; stuck++; continue; }
        if (!r.ok || r.fellThrough) return { problems: [`a skier dropped at ${Math.round(-x)}, ${Math.round(-z)} is ${r.fellThrough ? 'under the snow' : 'still not down'} after ${r.time.toFixed(0)} s (skier ${n + 1})`], notes: [] };
        n++; crashes += r.crashes; longest = Math.max(longest, r.time);
      }
    }
  }
  return { problems: [], notes: [`${n} skiers dropped all over: ${stuck ? `all but ${stuck}` : 'all'} got down, slowest ${longest.toFixed(0)} s, ${(crashes / n).toFixed(1)} crashes each`, ...[...nooks].map((w) => `WARNING: skiers get stuck at ${w}, between things that stood there before: tell whoever looks after them`)] };
}

/**
 * Stuck on ground this bake may not touch, with nothing it planted close by.
 * No layout can mend that, so it's said out loud and doesn't stop the bake.
 * @param {Parameters<typeof checkDrops>[0]} M @param {{ x: number, z: number }} s where they got stuck
 */
function notOurs(M, s) {
  const fixed = (/** @type {{ x: number, z: number }} */ p) => M.protectedAt(p.x, p.z) === 1;
  return fixed(s) && (M.shape.treesNear?.(s.x, s.z, 3) ?? []).every(fixed);
}

// Finds out where a skier can really go off the runs, by trying: robot skiers
// leave every run at all sorts of angles on the game's real physics, and the
// ones that get furthest into the wild are changed a little and tried again.
// Takes some minutes, so the best tracks are kept in tracks.json and only
// searched for again when the ground has changed.
import { randomFrom } from '../grid.mjs';
import { drive } from './robot.mjs';

/** @typedef {import('./survey.mjs').Mountain} Mountain */
/** @typedef {{ run: string, free: number, drop: number, points: number[] }} Track free = metres of it on free ground, drop = metres down on free ground, points = x, z every 4 m */
/** @typedef {{ aside: number, turn: number, speed: number, hold: number, lean: number[] }} Plan how to leave the run, and how far to either side of straight down to aim, for 4 seconds each */

const LEANS = [-1.7, -1.4, -1, -0.6, -0.25, 0, 0.25, 0.6, 1, 1.4, 1.7], TURNS = 26;

/**
 * The mountain with only the trees that have to stay.
 * @param {Mountain} M @param {number[]} standing x, z, size
 * @returns {{ shape: import('../../../src/world/slope.js').WorldShape }}
 */
export function bareWorld(M, standing) {
  const kept = new Set();
  for (let i = 0; i < standing.length; i += 3) kept.add(`${standing[i]},${standing[i + 1]}`);
  const all = M.shape.treesNear, posts = new Set(M.obstacles);
  return { shape: { ...M.shape, treesNear: (x, z, r) => (all ? all(x, z, r) : []).filter((o) => posts.has(o) || kept.has(`${o.x},${o.z}`)) } };
}

/**
 * @param {Mountain} M @param {number[]} standing the trees that stay
 * @param {import('./settings.mjs').DressingSettings['explore']} o
 * @param {(what: string) => void} say
 * @returns {Track[]} best first
 */
export function exploreMountain(M, standing, o, say) {
  const world = bareWorld(M, standing), chance = randomFrom(o.seed), n = { x: 0, y: 1, z: 0 };
  const any = () => LEANS[Math.floor(chance() * LEANS.length)];
  /** @type {(Track & { score: number })[]} */ const found = [];
  /**
   * @param {{ run: string, x: number, z: number, heading: number }} from @param {Plan} plan
   */
  function attempt(from, plan) {
    let free = 0, drop = 0, left = false;
    /** @type {number[] | null} */ let last = null;
    /** @type {number[]} */ const points = [];
    const r = drive(world, { x: from.x + plan.aside * Math.cos(from.heading), z: from.z + plan.aside * Math.sin(from.heading), heading: from.heading + plan.turn, speed: plan.speed }, (s, time) => {
      const on = M.onRun(s.x, s.z);
      if (!on) left = true;
      if (on ? left && time > 4 : false) return null;
      if (!left && time > 6) return null;
      if (time < plan.hold) return from.heading + plan.turn;
      M.hf.normalAt(s.x, s.z, n);
      return Math.atan2(n.x, -n.z) + plan.lean[Math.min(TURNS - 1, Math.floor((time - plan.hold) / 4))];
    }, {
      cap: 16, limit: 110, giveUp: 1,
      watch(s) {
        const d = last ? Math.hypot(s.x - last[0], s.z - last[1]) : 0;
        if (last && d < 5 && M.protectedAt(s.x, s.z) <= 0) { free += d; drop += Math.max(0, last[2] - s.y); }
        last = [s.x, s.z, s.y];
        const e = points.length;
        if (!e || Math.hypot(s.x - points[e - 2], s.z - points[e - 1]) > 4) points.push(Math.round(s.x * 10) / 10, Math.round(s.z * 10) / 10);
      },
    });
    const good = r.done && !r.crashes.length;
    return { run: from.run, free, drop, points, plan, good, time: r.time, score: (free * 0.25 + drop) * (good ? 1 : 0.2) };
  }
  for (const p of M.ground.paths) {
    const every = Math.max(1, Math.round(o.every / (p.length / (p.count - 1))));
    for (let k = 1; k < p.count - 20; k += every) {
      const from = { run: p.def.name, x: p.x[k], z: p.z[k], heading: Math.atan2(p.dx[k], -p.dz[k]) };
      let tries = Array.from({ length: o.tries }, () => {
        let now = any();
        const lean = Array.from({ length: TURNS }, () => (chance() < 0.25 ? (now = any()) : now));
        return attempt(from, { aside: (chance() - 0.5) * 20, turn: (chance() - 0.5) * 3, speed: 8 + chance() * 8, hold: 1 + chance() * 4, lean });
      });
      for (let round = 0; round < o.rounds; round++) {
        tries.sort((a, b) => b.score - a.score);
        if (tries[0].free < 15) break;
        tries = tries.slice(0, 5);
        for (const parent of tries.slice()) {
          for (let c = 0; c < 4; c++) {
            const lean = parent.plan.lean.slice(), at = Math.floor(chance() * Math.min(TURNS - 1, parent.time / 4 + 1)), much = 1 + Math.floor(chance() * 6), to = any();
            lean.fill(to, at, at + much);
            tries.push(attempt(from, { ...parent.plan, lean, turn: parent.plan.turn + (chance() < 0.2 ? (chance() - 0.5) * 0.6 : 0), hold: parent.plan.hold + (chance() < 0.2 ? chance() - 0.5 : 0) }));
          }
        }
      }
      tries.sort((a, b) => b.score - a.score);
      for (const t of tries.slice(0, 3)) if (t.good && t.free > 25) found.push({ run: t.run, free: Math.round(t.free), drop: Math.round(t.drop), points: t.points, score: t.score });
    }
    say(`explored from ${p.def.name}: ${found.length} tracks so far`);
  }
  return found.sort((a, b) => b.score - a.score).map(({ score, ...t }) => { void score; return t; });
}

/** Share of a track that doubles back over itself. @param {number[]} p x, z pairs */
function loops(p) {
  let n = 0;
  for (let i = 0; i < p.length; i += 2) {
    for (let j = 0; j < i - 24; j += 2) if (Math.hypot(p[j] - p[i], p[j + 1] - p[i + 1]) < 11) { n++; break; }
  }
  return n / (p.length / 2);
}

/** Cuts out circles: wherever a track comes back to where it was, it goes straight on. @param {number[]} p x, z pairs */
function unloop(p) {
  const out = [];
  for (let i = 0; i < p.length; i += 2) {
    out.push(p[i], p[i + 1]);
    for (let j = p.length - 2; j > i + 10; j -= 2) if (Math.hypot(p[j] - p[i], p[j + 1] - p[i + 1]) < 7) { i = j; break; }
  }
  return out;
}

/**
 * The best tracks that go different ways, don't go round in circles, and that anyone could follow.
 * @param {Track[]} tracks best first @param {import('./settings.mjs').DressingSettings['lines']} o
 * @param {(points: number[]) => number} follow share of robots that make it down a track, starting a little to each side
 */
export function pickLines(tracks, o, follow) {
  /** @type {Track[]} */ const out = [];
  const worth = tracks.map((t) => ({ t, v: (t.drop + t.free * 0.12) * (1 - 2 * loops(t.points)) })).sort((a, b) => b.v - a.v);
  for (const { t, v } of worth) {
    if (out.length >= o.count || v <= 0) break;
    if (t.free < o.leastFree) continue;
    let same = 0;
    for (let i = 0; i < t.points.length; i += 2) {
      if (out.some((q) => { for (let j = 0; j < q.points.length; j += 2) if (Math.hypot(q.points[j] - t.points[i], q.points[j + 1] - t.points[i + 1]) < o.apart) return true; return false; })) same++;
    }
    if (same / (t.points.length / 2) >= o.share) continue;
    const points = unloop(t.points);
    if (follow(points) >= o.follow) out.push({ ...t, points });
  }
  return out;
}

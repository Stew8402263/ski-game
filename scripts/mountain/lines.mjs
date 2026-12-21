// Lines for the robot skier: every run, link and hidden spot, joined at the
// places where runs meet, from the summit to the lodge.
import { pointAlong, buildRunPath } from '../../src/world/mountain/run-path.js';
import { layout } from '../../src/world/mountain/layout.js';
import { tuningDefaults } from '../../src/config/tuning.js';

const T = tuningDefaults.mountain;
/** @type {Record<string, import('../../src/world/mountain/run-path.js').RunPath>} */
const paths = Object.fromEntries(layout.runs.map((r) => [r.name, buildRunPath(r, { bankPerCurve: T.bankPerCurve, bankMax: T.bankMax })]));

/**
 * What to ski: which runs in order. Each leaves the run before it where they meet.
 * @type {Record<string, { runs: string[], islandSide?: number }>}
 */
export const ROUTES = {
  Homeward: { runs: ['Homeward'] },
  'Timber Run': { runs: ['Timber Run'], islandSide: 1 },
  'Timber Run (left of the trees)': { runs: ['Timber Run'], islandSide: -1 },
  'The Plunge': { runs: ['The Plunge'] },
  'Cat Track': { runs: ['Timber Run', 'Cat Track', 'The Plunge'], islandSide: -1 },
  'The Hollow': { runs: ['Timber Run', 'The Hollow', 'Homeward'], islandSide: 1 },
  'The Keyhole': { runs: ['The Plunge', 'The Keyhole', 'The Plunge'] },
  'Crossroads switch': { runs: ['Homeward', 'Timber Run'], islandSide: 1 },
};

/**
 * @param {string} name a key of ROUTES
 * @returns {{ x: number, z: number }[]} a spot every 3 m or so
 */
export function routeLine(name) {
  const { runs, islandSide = 1 } = ROUTES[name];
  /** @type {{ x: number, z: number }[]} */
  const out = [];
  let from = 6;
  runs.forEach((run, i) => {
    const p = paths[run], next = runs[i + 1] && paths[runs[i + 1]];
    let to = p.length;
    if (next) {
      // Leave where the next run starts, or for two main runs, where they cross.
      let best = Infinity;
      for (let s = from; s < p.length; s += 2) {
        const a = pointAlong(p, s), start = next.def.points[0];
        const d = next.def.kind === 'link' || next.def.kind === 'hidden'
          ? Math.hypot(a.x + start[0], a.z + start[1])
          : Math.min(...Array.from({ length: next.count }, (_, k) => (next.h[k] > 90 ? 1e9 : Math.hypot(a.x - next.x[k], a.z - next.z[k]))));
        if (d < best - 0.5) { best = d; to = s; }
      }
    }
    for (let s = from; s < to; s += 3) {
      let off = 0;
      for (const o of p.def.islands || []) {
        const near = 1 - Math.max(0, Math.abs(s - o.along) - o.length / 2) / 40;
        if (near > 0) off = islandSide * (o.width / 2 + 5.5) * Math.min(1, near * 1.6) + o.offset * near;
      }
      out.push(pointAlong(p, s, off));
    }
    if (next) {
      // Join the next run a little further down it, so the turn is smooth.
      const end = pointAlong(p, to);
      let best = Infinity;
      for (let s = 0; s < next.length; s += 2) {
        const q = pointAlong(next, s), d = Math.hypot(q.x - end.x, q.z - end.z);
        if (d < best) { best = d; from = s + 12; }
      }
    }
  });
  // Into the gondola station.
  out.push({ x: -layout.gondola.bottom[0], z: -layout.gondola.bottom[1] });
  return out;
}

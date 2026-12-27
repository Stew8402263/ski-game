// Snowfall, as a layer on top of the rock: it slides off steep faces, blows
// off ridges that face the wind, and piles up deep in gullies, bowls and
// behind ridges. Pure maths.
import { blur, ease, steepness } from './grid.mjs';

/**
 * How sheltered each point is from the wind, about −1 (blown bare: the ground
 * upwind falls away) to 1 (deep in the lee of something).
 * @param {import('./grid.mjs').Grid} g @param {Float32Array} h @param {number} fromDeg where the wind blows from: 0 = up the mountain, 90 = the piste map's right @param {number} reach metres
 */
export function shelter(g, h, fromDeg, reach) {
  const { nx, nz, cell } = g, out = new Float32Array(h.length);
  // Three slightly different directions, because the wind is never steady.
  const turns = [-22, 0, 22].map((t) => ((fromDeg + t) * Math.PI) / 180);
  const steps = [0.12, 0.25, 0.45, 0.7, 1].map((s) => (s * reach) / cell);
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const here = h[j * nx + i];
      let sum = 0;
      for (const t of turns) {
        let most = -9;
        for (const s of steps) {
          const a = Math.max(0, Math.min(nx - 1, Math.round(i - Math.sin(t) * s))), b = Math.max(0, Math.min(nz - 1, Math.round(j + Math.cos(t) * s)));
          most = Math.max(most, (h[b * nx + a] - here) / (s * cell));
        }
        sum += most;
      }
      out[j * nx + i] = Math.max(-1, Math.min(1, (sum / 3) * 1.6));
    }
  }
  return out;
}

/**
 * Snow depth in metres at every point.
 * @param {import('./grid.mjs').Grid} g @param {Float32Array} rock @param {Float32Array} fixed protected mask: runs get packed snow of the average depth
 * @param {import('./settings.mjs').BakeSettings['snow']} s
 */
export function settleSnow(g, rock, fixed, s) {
  const n = rock.length, depth = new Float32Array(n);
  const slope = steepness(g, blur(g, rock, 1.5)), near = blur(g, rock, s.hollowSmall), wide = blur(g, rock, s.hollowWide);
  const lee = blur(g, shelter(g, rock, s.windFromDeg, s.windReach), 3);
  for (let k = 0; k < n; k++) {
    const deg = (Math.atan(slope[k]) * 180) / Math.PI;
    const holds = 1 - (1 - s.bareShare) * ease((deg - s.holdDeg) / (s.bareDeg - s.holdDeg));
    // Metres below the surroundings: more than 0 in a hollow, less on a ridge.
    const hollow = Math.max(-1, Math.min(1.4, (near[k] - rock[k]) * 0.9 + (wide[k] - rock[k]) * 0.22));
    const wild = s.average * s.deep * holds * Math.max(0.1, 1 + s.hollowGain * hollow + s.windGain * lee[k] * 0.6);
    const packed = s.average * Math.max(0.35, holds);
    depth[k] = wild + (packed - wild) * fixed[k];
  }
  const soft = blur(g, depth, s.smooth);
  for (let k = 0; k < n; k++) soft[k] = Math.max(0, Math.min(s.most, soft[k]));
  return soft;
}

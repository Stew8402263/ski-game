// A lift as pure maths: stations at the bottom and top, towers along the
// line, and the cable between them. Every lift (the tram too, for now) rides
// like a GMA gondola: ski into the bottom station, ride the cable, get off
// just past the top station. Unit tested.

/** @typedef {{ x: number, y: number, z: number }} Vec */
/** @typedef {Pick<import('./heightfield.js').Heightfield, 'heightAt' | 'normalAt'>} Ground */

/**
 * @typedef {object} LiftLine
 * @property {string} name
 * @property {string} kind OpenStreetMap lift type
 * @property {'front' | 'back'} side
 * @property {Vec} bottom bottom station (on the snow)
 * @property {Vec} top top station
 * @property {Vec[]} cable cable points from bottom to top, metres
 * @property {number[]} along distance along the cable at each point
 * @property {number} length cable length, metres
 * @property {Vec[]} towers tower feet (on the snow), with y = tower height above them in `heights`
 * @property {number[]} heights tower heights
 * @property {Vec} exit where you get off: just past the top, facing downhill
 * @property {number} exitHeading
 */

/**
 * @typedef {object} LiftOptions
 * @property {number} towerSpacing metres between towers
 * @property {number} towerHeight metres
 * @property {number} stationHeight cable height at the stations, metres
 * @property {number} clearance the cable stays at least this high above the snow
 * @property {number} exitDistance metres past the top station where you get off
 */

/**
 * @param {{ name: string, kind: string, side?: string, pts: number[][] }} lift from map.json
 * @param {Ground} ground
 * @param {LiftOptions} o
 * @returns {LiftLine}
 */
export function buildLiftLine(lift, ground, o) {
  let a = lift.pts[0], b = lift.pts[lift.pts.length - 1];
  if (ground.heightAt(a[0], a[1]) > ground.heightAt(b[0], b[1])) [a, b] = [b, a];
  const bottom = { x: a[0], y: ground.heightAt(a[0], a[1]), z: a[1] };
  const top = { x: b[0], y: ground.heightAt(b[0], b[1]), z: b[1] };
  const flat = Math.hypot(top.x - bottom.x, top.z - bottom.z);
  const n = Math.max(1, Math.round(flat / o.towerSpacing));
  /** @type {Vec[]} */
  const towers = [];
  const heights = [];
  /** @type {Vec[]} */
  const cable = [{ x: bottom.x, y: bottom.y + o.stationHeight, z: bottom.z }];
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const x = bottom.x + (top.x - bottom.x) * t, z = bottom.z + (top.z - bottom.z) * t;
    const g = ground.heightAt(x, z);
    towers.push({ x, y: g, z });
    heights.push(o.towerHeight);
    cable.push({ x, y: g + o.towerHeight, z });
  }
  cable.push({ x: top.x, y: top.y + o.stationHeight, z: top.z });
  // Raise towers where the cable between them would dip under the clearance.
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i + 1 < cable.length; i++) {
      const p = cable[i], q = cable[i + 1];
      let need = 0;
      for (let s = 0.1; s < 1; s += 0.1) {
        const x = p.x + (q.x - p.x) * s, z = p.z + (q.z - p.z) * s;
        const y = p.y + (q.y - p.y) * s;
        need = Math.max(need, ground.heightAt(x, z) + o.clearance - y);
      }
      if (need > 0) {
        for (const k of [i, i + 1]) {
          if (k > 0 && k < cable.length - 1) { cable[k].y += need; heights[k - 1] += need; }
        }
      }
    }
  }
  const along = [0];
  for (let i = 1; i < cable.length; i++) {
    const p = cable[i - 1], q = cable[i];
    along.push(along[i - 1] + Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z));
  }
  // Get off just past the top, carrying on the way the lift was going.
  const dx = (top.x - bottom.x) / (flat || 1), dz = (top.z - bottom.z) / (flat || 1);
  const ex = top.x + dx * o.exitDistance, ez = top.z + dz * o.exitDistance;
  const exit = { x: ex, y: ground.heightAt(ex, ez), z: ez };
  const nn = ground.normalAt(ex, ez, { x: 0, y: 1, z: 0 });
  const exitHeading = Math.hypot(nn.x, nn.z) > 0.02 ? Math.atan2(nn.x, -nn.z) : Math.atan2(dx, -dz);
  return {
    name: lift.name, kind: lift.kind, side: lift.side === 'back' ? 'back' : 'front',
    bottom, top, cable, along, length: along[along.length - 1], towers, heights, exit, exitHeading,
  };
}

/**
 * Point on the cable `d` metres from the bottom (clamped to the ends).
 * @param {LiftLine} l @param {number} d @param {Vec} [out]
 * @returns {Vec}
 */
export function cablePoint(l, d, out = { x: 0, y: 0, z: 0 }) {
  const c = l.cable, a = l.along;
  if (d <= 0) { out.x = c[0].x; out.y = c[0].y; out.z = c[0].z; return out; }
  for (let i = 1; i < c.length; i++) {
    if (d <= a[i] || i === c.length - 1) {
      const t = Math.min(1, (d - a[i - 1]) / Math.max(1e-6, a[i] - a[i - 1]));
      out.x = c[i - 1].x + (c[i].x - c[i - 1].x) * t;
      out.y = c[i - 1].y + (c[i].y - c[i - 1].y) * t;
      out.z = c[i - 1].z + (c[i].z - c[i - 1].z) * t;
      return out;
    }
  }
  return out;
}

/**
 * The lift whose bottom station you are in, if any.
 * @param {LiftLine[]} lifts @param {number} x @param {number} z @param {number} radius metres
 * @returns {LiftLine | null}
 */
export function liftAt(lifts, x, z, radius) {
  let best = null, bestD = radius;
  for (const l of lifts) {
    const d = Math.hypot(x - l.bottom.x, z - l.bottom.z);
    if (d < bestD) { best = l; bestD = d; }
  }
  return best;
}

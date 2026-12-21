// Terrain park rails and boxes, as pure maths. Each one is a straight bar
// running down the hill (along -z), held a little above the snow. Rails are
// thin; boxes are wide and flat. Distances are "down the run" (s = -z).

/**
 * @typedef {object} RailFeature
 * @property {'rail' | 'box'} kind
 * @property {string} name e.g. "Rail", "Long box"
 * @property {number} x across the run, metres
 * @property {number} s0 start, metres down the run
 * @property {number} s1 end
 * @property {number} y0 top height at the start
 * @property {number} y1 top height at the end
 * @property {number} halfWidth metres
 */

/** @typedef {typeof import('../config/tuning.js').tuning.park} ParkTuning */

/**
 * Builds the park's rails and boxes from the tuning numbers. Each bar is
 * straight; it is raised so it never dips into the snow over a bump.
 * @param {(x: number, z: number) => number} heightAt
 * @param {ParkTuning} p
 * @returns {RailFeature[]}
 */
export function parkFeatures(heightAt, p) {
  /** @type {RailFeature[]} */
  const list = [];
  /**
   * @param {'rail' | 'box'} kind @param {string} name @param {number} at @param {number} length
   * @param {number} height @param {number} width
   */
  const add = (kind, name, at, length, height, width) => {
    if (at <= 0 || length <= 0) return;
    const x = p.x;
    const s0 = at, s1 = at + length;
    const g0 = heightAt(x, -s0), g1 = heightAt(x, -s1);
    // Lift the straight bar so the snow underneath never pokes through.
    let lift = 0;
    for (let s = s0; s <= s1; s += 0.5) {
      const chord = g0 + (g1 - g0) * ((s - s0) / length);
      lift = Math.max(lift, heightAt(x, -s) - chord);
    }
    list.push({ kind, name, x, s0, s1, y0: g0 + lift + height, y1: g1 + lift + height, halfWidth: width / 2 });
  };
  add('box', 'Box', p.boxAt, p.boxLength, p.boxHeight, p.boxWidth);
  add('rail', 'Rail', p.railAt, p.railLength, p.railHeight, p.railWidth);
  add('box', 'Long box', p.longBoxAt, p.longBoxLength, p.boxHeight, p.boxWidth);
  add('rail', 'Long rail', p.longRailAt, p.longRailLength, p.railHeight, p.railWidth);
  return list;
}

/**
 * Height of a bar's top at distance s down the run.
 * @param {RailFeature} r @param {number} s
 */
export function railTop(r, s) {
  const t = Math.max(0, Math.min(1, (s - r.s0) / (r.s1 - r.s0)));
  return r.y0 + (r.y1 - r.y0) * t;
}

/**
 * Unit vector along a bar, pointing down the run.
 * @param {RailFeature} r
 * @returns {{ x: number, y: number, z: number }}
 */
export function railDir(r) {
  const len = r.s1 - r.s0;
  const dy = r.y1 - r.y0;
  const l = Math.hypot(len, dy);
  return { x: 0, y: dy / l, z: -len / l };
}

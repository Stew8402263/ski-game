// Where water goes: the way down from every point to the lodge, and how much
// water runs over each spot. Pure maths.

/** @typedef {import('./grid.mjs').Grid} Grid */

/** The eight neighbours: steps across, steps down, and how far away they are in cells. */
const AX = [1, 1, 0, -1, -1, -1, 0, 1], BZ = [0, 1, 1, 1, 0, -1, -1, -1];
const FAR = AX.map((a, n) => Math.hypot(a, BZ[n]));

/** The grid point nearest to a world position. @param {Grid} g @param {{ x: number, z: number }} at */
export const pointAt = (g, at) => Math.round((at.z - g.zMin) / g.cell) * g.nx + Math.round((at.x - g.xMin) / g.cell);

/**
 * Floods the mountain upwards from the lodge, lowest ground first. `level` is
 * how high the ground (or the water in a dip) must be for it to run out at
 * `slope` or steeper; `order` lists the points from the lodge up.
 * @param {Grid} g @param {Float32Array} h @param {number} start index of the lodge's gondola station @param {number} slope rise per metre
 * @returns {{ level: Float32Array, order: Int32Array, from: Int32Array }} `from`: the next point on the way down
 */
export function flood(g, h, start, slope) {
  const { nx, nz, cell } = g, n = nx * nz;
  const level = new Float32Array(n), order = new Int32Array(n), from = new Int32Array(n).fill(-1);
  const heap = new Int32Array(n + 1), done = new Uint8Array(n);
  let size = 0, count = 0;
  const push = (/** @type {number} */ k) => {
    let i = size++;
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (level[heap[up]] <= level[k]) break;
      heap[i] = heap[up]; i = up;
    }
    heap[i] = k;
  };
  const pop = () => {
    const top = heap[0], last = heap[--size], v = level[last];
    let i = 0;
    for (;;) {
      let c = i * 2 + 1;
      if (c >= size) break;
      if (c + 1 < size && level[heap[c + 1]] < level[heap[c]]) c++;
      if (level[heap[c]] >= v) break;
      heap[i] = heap[c]; i = c;
    }
    heap[i] = last;
    return top;
  };
  level[start] = h[start]; done[start] = 1; from[start] = start; push(start);
  while (size) {
    const k = pop(), i = k % nx, j = (k - i) / nx;
    order[count++] = k;
    for (let m = 0; m < 8; m++) {
      const a = i + AX[m], b = j + BZ[m];
      if (a < 0 || b < 0 || a >= nx || b >= nz) continue;
      const q = b * nx + a;
      if (done[q]) continue;
      done[q] = 1; from[q] = k;
      level[q] = Math.max(h[q], level[k] + slope * cell * FAR[m]);
      push(q);
    }
  }
  return { level, order, from };
}

/**
 * Fills every dip in the free ground, so nobody gets stuck in one. Protected
 * ground is never touched.
 * @param {Grid} g @param {Float32Array} h changed in place @param {number} start @param {number} slope
 * @param {Float32Array} fixed 1 or more = protected
 * @returns {{ raised: number, most: number }} how many points went up by more than 0.25 m, and the most any did
 */
export function fillDips(g, h, start, slope, fixed) {
  const { level } = flood(g, h, start, slope);
  let raised = 0, most = 0;
  for (let k = 0; k < h.length; k++) {
    const up = level[k] - h[k];
    if (fixed[k] >= 1 || up <= 0) continue;
    if (up > 0.25) raised++;
    most = Math.max(most, up);
    h[k] = level[k];
  }
  return { raised, most };
}

/**
 * Cuts a way out, through the ground that may change, for every dip whose bottom may not.
 * @param {Grid} g @param {Float32Array} h changed in place @param {number} start @param {number} slope
 * @param {Float32Array} fixed 1 or more = protected
 * @returns {number} the deepest cut, metres
 */
export function openDips(g, h, start, slope, fixed) {
  const { level, from } = flood(g, h, start, slope);
  let deepest = 0;
  for (let k = 0; k < h.length; k++) {
    if (fixed[k] < 1 || level[k] - h[k] < 0.01) continue;
    let at = h[k];
    for (let q = from[k], was = k; q >= 0 && q !== was; was = q, q = from[q]) {
      at -= slope * g.cell * (Math.abs(q - was) === 1 || Math.abs(q - was) === g.nx ? 1 : Math.SQRT2);
      if (h[q] <= at || fixed[q] >= 1) break; // out, or at ground that must stay
      deepest = Math.max(deepest, h[q] - at);
      // Three points wide, so it's a way out for skis as well as for water.
      for (let b = -1; b <= 1; b++) for (let i = -1; i <= 1; i++) { const n = q + b * g.nx + i; if (n >= 0 && n < h.length && fixed[n] < 1 && h[n] > at) h[n] = at; }
    }
  }
  return deepest;
}

/**
 * The steepest way down from every point (not only along the grid's lines:
 * ties and near-ties are settled by a little chance, so streams don't all
 * run in straight lines).
 * @param {Grid} g @param {Float32Array} level from flood @param {Int32Array} from
 * @param {() => number} [chance] @returns {Int32Array}
 */
export function wayDown(g, level, from, chance) {
  const { nx, nz } = g, down = Int32Array.from(from);
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i;
      let best = 0;
      for (let m = 0; m < 8; m++) {
        const a = i + AX[m], b = j + BZ[m];
        if (a < 0 || b < 0 || a >= nx || b >= nz) continue;
        const q = b * nx + a, drop = level[k] - level[q];
        if (drop <= 0) continue;
        const s = (drop / FAR[m]) * (chance ? 0.8 + 0.4 * chance() : 1);
        if (s > best) { best = s; down[k] = q; }
      }
    }
  }
  return down;
}

/**
 * How many square metres drain through each point, sharing the water between
 * all the lower neighbours (steeper ones get more), so it spreads naturally
 * on open slopes and gathers in gullies.
 * @param {Grid} g @param {{ level: Float32Array, order: Int32Array, from: Int32Array }} f @param {number} gather higher = keeps more to the steepest way
 */
export function drainage(g, f, gather) {
  const { nx, nz, cell } = g, { level, order, from } = f;
  const area = new Float32Array(nx * nz).fill(cell * cell), share = new Float64Array(8);
  for (let n = order.length - 1; n > 0; n--) {
    const k = order[n], i = k % nx, j = (k - i) / nx;
    let sum = 0;
    for (let m = 0; m < 8; m++) {
      share[m] = 0;
      const a = i + AX[m], b = j + BZ[m];
      if (a < 0 || b < 0 || a >= nx || b >= nz) continue;
      const drop = level[k] - level[b * nx + a];
      if (drop > 0) sum += share[m] = (drop / FAR[m]) ** gather;
    }
    if (sum > 0) { for (let m = 0; m < 8; m++) if (share[m]) area[(j + BZ[m]) * nx + i + AX[m]] += (area[k] * share[m]) / sum; } else area[from[k]] += area[k];
  }
  return area;
}

// Wave function collapse: every tile starts out as "could be anything", and
// they are settled one at a time, the most certain first. Each choice rules
// things out for its neighbours, by the rules for what may sit beside what. A
// dead end is undone and tried another way. Knows nothing about mountains.

/**
 * @typedef {object} Puzzle
 * @property {number} nx @property {number} nz
 * @property {number} kinds how many kinds of tile there are (at most 30)
 * @property {number[]} beside for each kind, a bit for every kind that may sit beside it (or corner to corner)
 * @property {Uint32Array} allowed for each cell, a bit for every kind it may be; one bit = fixed
 * @property {Float32Array} weights for each cell, how much it wants each kind (cell × kinds + kind)
 * @property {(kind: number, neighbour: number) => number} likes how much more likely a kind is next to a settled neighbour (1 = no matter)
 * @property {() => number} chance
 * @property {number} backtracks dead ends allowed before giving up
 */

/** @param {number} m */
function bits(m) {
  let n = 0;
  for (; m; m &= m - 1) n++;
  return n;
}

/**
 * @param {Puzzle} P
 * @returns {{ tiles: Uint8Array, backtracks: number } | null} null = no answer found (try another seed)
 */
export function collapse(P) {
  const { nx, nz, kinds, beside, weights } = P, n = nx * nz;
  /** What each cell may still be. @type {Uint32Array} */
  let open = Uint32Array.from(P.allowed);
  /** Cells whose neighbours may need ruling out. @param {number[]} queue @returns {boolean} false = a cell has nothing left */
  function spread(queue) {
    while (queue.length) {
      const k = /** @type {number} */ (queue.pop()), i = k % nx, j = (k - i) / nx;
      let may = 0;
      for (let a = 0; a < kinds; a++) if (open[k] & (1 << a)) may |= beside[a];
      for (let b = -1; b <= 1; b++) {
        for (let a = -1; a <= 1; a++) {
          if ((!a && !b) || i + a < 0 || j + b < 0 || i + a >= nx || j + b >= nz) continue;
          const m = (j + b) * nx + i + a, left = open[m] & may;
          if (left === open[m]) continue;
          if (!left) return false;
          open[m] = left;
          queue.push(m);
        }
      }
    }
    return true;
  }
  if (!spread(Array.from({ length: n }, (_, k) => k))) return null;

  // A little fixed noise per cell, so ties aren't settled row by row.
  const nudge = Float32Array.from({ length: n }, () => P.chance() * 0.02);
  const want = new Float64Array(kinds);
  /** How much cell k wants each kind now, given its settled neighbours. @param {number} k @returns {number} the total */
  function wants(k) {
    const i = k % nx, j = (k - i) / nx;
    let total = 0;
    for (let a = 0; a < kinds; a++) {
      want[a] = open[k] & (1 << a) ? weights[k * kinds + a] : 0;
      if (!want[a]) continue;
      for (const [u, v] of /** @type {const} */ ([[-1, 0], [1, 0], [0, -1], [0, 1]])) {
        if (i + u < 0 || j + v < 0 || i + u >= nx || j + v >= nz) continue;
        const o = open[(j + v) * nx + i + u];
        if ((o & (o - 1)) === 0) want[a] *= P.likes(a, 31 - Math.clz32(o));
      }
      total += want[a];
    }
    return total;
  }

  /** @type {{ open: Uint32Array, k: number, kind: number }[]} */ const undo = [];
  let backtracks = 0;
  for (;;) {
    // The least undecided cell.
    let k = -1, least = Infinity;
    for (let c = 0; c < n; c++) {
      if (bits(open[c]) < 2) continue;
      const total = wants(c);
      let e = nudge[c];
      if (total > 0) for (let a = 0; a < kinds; a++) if (want[a]) e -= (want[a] / total) * Math.log(want[a] / total);
      if (e < least) { least = e; k = c; }
    }
    if (k < 0) return { tiles: Uint8Array.from(open, (m) => 31 - Math.clz32(m)), backtracks };
    const total = wants(k);
    let pick = P.chance() * total, kind = -1;
    for (let a = 0; a < kinds; a++) if (want[a]) { kind = a; if ((pick -= want[a]) <= 0) break; }
    if (kind < 0) kind = 31 - Math.clz32(open[k]); // it wants nothing that's left: take whatever fits
    undo.push({ open: open.slice(), k, kind });
    open[k] = 1 << kind;
    let ok = spread([k]);
    while (!ok) {
      // A dead end: undo the last choice and rule it out.
      const last = undo.pop();
      if (!last || ++backtracks > P.backtracks) return null;
      open = last.open;
      open[last.k] &= ~(1 << last.kind);
      ok = open[last.k] !== 0 && spread([last.k]);
    }
    if (undo.length > 400) undo.shift();
  }
}

/** True if every tile may sit beside its neighbours. @param {Uint8Array} tiles @param {number} nx @param {number[]} beside */
export function fits(tiles, nx, beside) {
  const nz = tiles.length / nx;
  for (let k = 0; k < tiles.length; k++) {
    const i = k % nx, j = (k - i) / nx;
    for (const [a, b] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) {
      if (i + a < 0 || i + a >= nx || j + b >= nz) continue;
      if (!(beside[tiles[k]] & (1 << tiles[(j + b) * nx + i + a]))) return false;
    }
  }
  return true;
}

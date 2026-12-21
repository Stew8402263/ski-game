// Which parts of the mountain you've found: a coarse grid of cells marked as
// you ski past, saved on the phone. The piste map shows found runs as snow
// and lets you jump to any found spot. Also keeps the hidden spots you've
// found, and your records (longest jump, highest drop) and where they
// happened. Pure apart from saving, unit tested.

// These belong to one mountain: changing the map a lot means new names here.
const KEY = 'ski-game.explored.v2';
const RECORDS_KEY = 'ski-game.records.v2';
const SECRETS_KEY = 'ski-game.secrets.v1';

/**
 * @typedef {object} Explored
 * @property {number} cell metres per cell
 * @property {number} nx
 * @property {number} nz
 * @property {Uint8Array} cells 1 = found
 * @property {(x: number, z: number, r: number) => boolean} mark marks cells within r metres; true if anything new
 * @property {(x: number, z: number) => boolean} found
 * @property {() => number} fraction share found of the cells that count
 * @property {() => string} save packed text for saving
 * @property {(text: string) => void} load
 */

/**
 * @param {{ xMin: number, xMax: number, zMin: number, zMax: number }} b map edges
 * @param {number} cell metres per cell
 * @param {{ x: number, z: number }[]} [spots] only the cells holding these spots count towards the share found (default: all)
 * @returns {Explored}
 */
export function createExplored(b, cell, spots) {
  const nx = Math.ceil((b.xMax - b.xMin) / cell), nz = Math.ceil((b.zMax - b.zMin) / cell);
  const cells = new Uint8Array(nx * nz);
  /** @param {number} x @param {number} z */
  const idx = (x, z) => {
    const i = Math.floor((x - b.xMin) / cell), j = Math.floor((z - b.zMin) / cell);
    return i < 0 || j < 0 || i >= nx || j >= nz ? -1 : j * nx + i;
  };
  const counted = spots ? [...new Set(spots.map((p) => idx(p.x, p.z)))].filter((k) => k >= 0) : [...cells.keys()];
  return {
    cell, nx, nz, cells,
    mark(x, z, r) {
      let changed = false;
      const n = Math.ceil(r / cell);
      for (let dj = -n; dj <= n; dj++) {
        for (let di = -n; di <= n; di++) {
          if (Math.hypot(di, dj) * cell > r + cell / 2) continue;
          const k = idx(x + di * cell, z + dj * cell);
          if (k >= 0 && !cells[k]) { cells[k] = 1; changed = true; }
        }
      }
      return changed;
    },
    found(x, z) {
      const k = idx(x, z);
      return k >= 0 && cells[k] === 1;
    },
    fraction() {
      let n = 0;
      for (const k of counted) n += cells[k];
      return counted.length ? n / counted.length : 0;
    },
    save() {
      // Run-length: alternating counts of unfound and found cells.
      const runs = [];
      let cur = 0, count = 0;
      for (const c of cells) {
        if (c === cur) count++;
        else { runs.push(count); cur = c; count = 1; }
      }
      runs.push(count);
      return runs.join(',');
    },
    load(text) {
      const runs = text.split(',').map(Number);
      let k = 0, cur = 0;
      for (const r of runs) {
        if (!Number.isFinite(r)) return;
        for (let i = 0; i < r && k < cells.length; i++) cells[k++] = cur;
        cur = 1 - cur;
      }
    },
  };
}

/** Loads saved exploration into `e` (if any). @param {Explored} e */
export function loadExplored(e) {
  try {
    const text = localStorage.getItem(KEY);
    if (text) e.load(text);
  } catch { /* storage blocked: start fresh */ }
}

/** @param {Explored} e */
export function saveExplored(e) {
  try { localStorage.setItem(KEY, e.save()); } catch { /* storage full or blocked */ }
}

/** Hidden spots found so far (their ids in layout.js). @returns {Set<string>} */
export function loadSecrets() {
  try {
    const list = JSON.parse(localStorage.getItem(SECRETS_KEY) || '[]');
    if (Array.isArray(list)) return new Set(list.filter((v) => typeof v === 'string'));
  } catch { /* ignore */ }
  return new Set();
}

/** @param {Set<string>} found */
export function saveSecrets(found) {
  try { localStorage.setItem(SECRETS_KEY, JSON.stringify([...found])); } catch { /* ignore */ }
}

/**
 * @typedef {{ value: number, x: number, z: number }} Record
 * @typedef {{ jump: Record | null, drop: Record | null }} Records
 */

/** @returns {Records} */
export function loadRecords() {
  try {
    const r = JSON.parse(localStorage.getItem(RECORDS_KEY) || 'null');
    if (r && typeof r === 'object') return { jump: r.jump || null, drop: r.drop || null };
  } catch { /* ignore */ }
  return { jump: null, drop: null };
}

/** @param {Records} r */
export function saveRecords(r) {
  try { localStorage.setItem(RECORDS_KEY, JSON.stringify(r)); } catch { /* ignore */ }
}

/**
 * Updates the records with a landed jump; true if a record was beaten.
 * @param {Records} r
 * @param {{ x: number, y: number, z: number }} from takeoff
 * @param {{ x: number, y: number, z: number }} to landing
 */
export function recordJump(r, from, to) {
  const dist = Math.hypot(to.x - from.x, to.z - from.z);
  const drop = from.y - to.y;
  let beat = false;
  if (!r.jump || dist > r.jump.value) { r.jump = { value: dist, x: to.x, z: to.z }; beat = true; }
  if (drop > 0 && (!r.drop || drop > r.drop.value)) { r.drop = { value: drop, x: to.x, z: to.z }; beat = true; }
  return beat;
}

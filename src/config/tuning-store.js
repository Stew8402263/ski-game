// Saving and loading tuning values. Values are stored by their path, like
// "turning.turnRate", so renaming or removing a number never breaks old saves.

const STORAGE_KEY = 'ski-game-tuning';

/** @typedef {Record<string, [number, number, number, string]>} Ranges */

/**
 * @param {any} obj
 * @param {string} path like "turning.turnRate"
 * @returns {unknown}
 */
export function getPath(obj, path) {
  const [group, key] = path.split('.');
  return obj?.[group]?.[key];
}

/**
 * @param {any} obj
 * @param {string} path
 * @param {number} value
 */
export function setPath(obj, path, value) {
  const [group, key] = path.split('.');
  if (obj[group] && key in obj[group]) obj[group][key] = value;
}

/**
 * Copies saved values into tuning. Ignores anything unknown, non-numeric or
 * outside the slider range (clamped), so a bad save can't break the game.
 * @param {object} tuning
 * @param {unknown} saved
 * @param {Ranges} ranges
 * @returns {number} how many values were applied
 */
export function mergeSaved(tuning, saved, ranges) {
  if (!saved || typeof saved !== 'object') return 0;
  let applied = 0;
  for (const [path, value] of Object.entries(saved)) {
    const r = ranges[path];
    if (!r || typeof value !== 'number' || !Number.isFinite(value)) continue;
    setPath(tuning, path, Math.min(r[1], Math.max(r[0], value)));
    applied++;
  }
  return applied;
}

/**
 * Every panel value that differs from its default.
 * @param {object} tuning
 * @param {object} defaults
 * @param {Ranges} ranges
 * @returns {Record<string, number>}
 */
export function changedValues(tuning, defaults, ranges) {
  /** @type {Record<string, number>} */
  const out = {};
  for (const path of Object.keys(ranges)) {
    const v = getPath(tuning, path);
    if (typeof v === 'number' && v !== getPath(defaults, path)) out[path] = v;
  }
  return out;
}

/** @returns {unknown} the saved values, or null */
export function loadSaved() {
  try {
    const text = localStorage.getItem(STORAGE_KEY);
    return text ? JSON.parse(text) : null;
  } catch {
    return null;
  }
}

/** @param {Record<string, number>} values */
export function save(values) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(values));
  } catch {
    // Private mode or storage full: the panel still works, it just won't remember.
  }
}

/**
 * Colour values have a step of 0 in their range: the panel shows a colour
 * picker for them, and "Copy values" writes them as #rrggbb.
 * @param {[number, number, number, string]} range
 */
export function isColorRange(range) {
  return range[2] === 0;
}

/**
 * Splits a folder name like "Look › Shadows" into the outer folder and the
 * folder inside it. A name without › has no outer folder.
 * @param {string} label
 * @returns {[string, string]} [outer folder or '', folder]
 */
export function folderPath(label) {
  const i = label.indexOf(' › ');
  return i < 0 ? ['', label] : [label.slice(0, i), label.slice(i + 3)];
}

/**
 * Changed values ready to paste to Claude: colours as #rrggbb, numbers as they are.
 * @param {Record<string, number>} values from changedValues
 * @param {Ranges} ranges
 * @returns {Record<string, number | string>}
 */
export function valuesForCopy(values, ranges) {
  /** @type {Record<string, number | string>} */
  const out = {};
  for (const [path, v] of Object.entries(values)) {
    const r = ranges[path];
    out[path] = r && isColorRange(r) ? '#' + (Math.round(v) & 0xffffff).toString(16).padStart(6, '0') : v;
  }
  return out;
}

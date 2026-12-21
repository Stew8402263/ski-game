// Small helpers for saving JSON on the phone (localStorage). Every read and
// write is wrapped, so private mode, a full phone or a broken save never
// stops the game. Tests pass in a fake storage.

/** @typedef {Pick<Storage, 'getItem' | 'setItem'>} SaveStorage */

/** @returns {SaveStorage | null} the phone's storage, or null if it's blocked */
export function defaultStorage() {
  try { return window.localStorage; } catch { return null; }
}

/**
 * @param {SaveStorage | null} storage
 * @param {string} key
 * @returns {unknown} the saved value, or null when missing or broken
 */
export function readJSON(storage, key) {
  try {
    const text = storage?.getItem(key);
    return text ? JSON.parse(text) : null;
  } catch {
    return null;
  }
}

/**
 * @param {SaveStorage | null} storage
 * @param {string} key
 * @param {unknown} value
 * @returns {boolean} true if it was saved
 */
export function writeJSON(storage, key, value) {
  try {
    if (!storage) return false;
    storage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/**
 * A finite number from a save, clamped to a range, or the fallback.
 * @param {unknown} v @param {number} min @param {number} max @param {number} fallback
 */
export function cleanNumber(v, min, max, fallback) {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
}

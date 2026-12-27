// Player settings saved on the phone. Camera view lives in camera-prefs.js
// and control sensitivity is a tuning number (tuning-store.js); this keeps
// the rest. Versioned key, and anything broken or unknown falls back to the
// defaults, so an old or damaged save can't break the game.
import { defaultStorage, readJSON, writeJSON } from './storage.js';

export const SETTINGS_KEY = 'ski-game.settings.v1';

/**
 * @typedef {object} Settings
 * @property {boolean} showTuning the tuning button (and panel) are shown
 * @property {boolean} flipControls left and right swapped: the left half of the screen holds the skier's right pole
 */

/** @returns {Settings} */
export function defaultSettings() {
  return { showTuning: true, flipControls: false };
}

/**
 * Turns whatever was saved into valid settings.
 * @param {unknown} raw
 * @returns {Settings}
 */
export function cleanSettings(raw) {
  const s = defaultSettings();
  if (raw && typeof raw === 'object') {
    const r = /** @type {Record<string, unknown>} */ (raw);
    if (typeof r.showTuning === 'boolean') s.showTuning = r.showTuning;
    if (typeof r.flipControls === 'boolean') s.flipControls = r.flipControls;
  }
  return s;
}

/** @param {import('./storage.js').SaveStorage | null} [storage] @returns {Settings} */
export function loadSettings(storage = defaultStorage()) {
  return cleanSettings(readJSON(storage, SETTINGS_KEY));
}

/** @param {Settings} s @param {import('./storage.js').SaveStorage | null} [storage] */
export function saveSettings(s, storage = defaultStorage()) {
  return writeJSON(storage, SETTINGS_KEY, cleanSettings(s));
}

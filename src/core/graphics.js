// The graphics upgrade's on/off switches, one per technique, saved on the
// phone. The hidden Graphics Test panel (ui/graphics-test.js, a long press on
// the pause button) changes them; each technique reads its own switch live.
// Switches marked `reload` are built into the world when the game starts, so
// changing one restarts the game at the same spot.
import { defaultStorage, readJSON, writeJSON } from '../save/storage.js';
import { QUALITY_LEVELS } from './quality-steps.js';

export const GRAPHICS_KEY = 'ski-game.graphics.v1';

/** @typedef {'erosion' | 'clipmap' | 'sky' | 'splat' | 'wfc' | 'ibl' | 'rays' | 'hills' | 'carve' | 'powder' | 'gma' | 'contact' | 'puffs'} TechniqueId */
/** @typedef {'morning' | 'midday' | 'golden'} SkyPreset */
/** @typedef {Record<TechniqueId, boolean> & { skyPreset: SkyPreset, quality: import('./quality-steps.js').QualityLevel }} Graphics */

/** @type {{ id: TechniqueId, label: string, reload: boolean, ready: boolean }[]} `ready`: false until it's built */
export const TECHNIQUES = [
  { id: 'erosion', label: 'Eroded mountains', reload: true, ready: true },
  { id: 'clipmap', label: 'Smooth ground detail', reload: false, ready: true },
  { id: 'sky', label: 'Real sky and haze', reload: false, ready: true },
  { id: 'splat', label: 'Snow and rock types', reload: false, ready: true },
  { id: 'wfc', label: 'New trees and rocks', reload: true, ready: true },
  { id: 'ibl', label: 'Light from the sky', reload: false, ready: true },
  { id: 'rays', label: 'Sunbeams', reload: false, ready: true },
  { id: 'hills', label: 'Softer hills', reload: true, ready: true },
  { id: 'carve', label: 'Carved tracks', reload: false, ready: true },
  { id: 'powder', label: 'Powder snow', reload: false, ready: true },
  { id: 'gma', label: 'GMA colours', reload: false, ready: true },
  { id: 'contact', label: 'Contact shadows', reload: false, ready: true },
  { id: 'puffs', label: 'Puffy spray', reload: false, ready: true },
];

/** The deep powder upgrade's switches: they have their own tab in the panel. @type {TechniqueId[]} */
export const POWDER_SWITCHES = ['hills', 'carve', 'powder', 'gma', 'contact', 'puffs'];

/** @type {{ id: SkyPreset, label: string }[]} */
export const SKY_PRESETS = [
  { id: 'morning', label: 'Morning' },
  { id: 'midday', label: 'Midday' },
  { id: 'golden', label: 'Golden' },
];

/** Everything that's built is on; the rest is off. @returns {Graphics} */
export function defaultGraphics() {
  const g = /** @type {Graphics} */ ({ skyPreset: 'morning', quality: 'auto' });
  for (const t of TECHNIQUES) g[t.id] = t.ready;
  return g;
}

/** Turns whatever was saved into valid switches. @param {unknown} raw @returns {Graphics} */
export function cleanGraphics(raw) {
  const g = defaultGraphics();
  if (!raw || typeof raw !== 'object') return g;
  const r = /** @type {Record<string, unknown>} */ (raw);
  for (const t of TECHNIQUES) if (t.ready && typeof r[t.id] === 'boolean') g[t.id] = /** @type {boolean} */ (r[t.id]);
  const preset = SKY_PRESETS.find((p) => p.id === r.skyPreset);
  if (preset) g.skyPreset = preset.id;
  const level = QUALITY_LEVELS.find((q) => q.id === r.quality);
  if (level) g.quality = level.id;
  return g;
}

/** @param {import('../save/storage.js').SaveStorage | null} [storage] */
export function loadGraphics(storage = defaultStorage()) {
  return cleanGraphics(readJSON(storage, GRAPHICS_KEY));
}

/**
 * Saves only what differs from the defaults, so a technique added in a later
 * version still starts switched on.
 * @param {Graphics} g @param {import('../save/storage.js').SaveStorage | null} [storage]
 */
export function saveGraphics(g, storage = defaultStorage()) {
  const d = defaultGraphics();
  return writeJSON(storage, GRAPHICS_KEY, Object.fromEntries(Object.entries(g).filter(([k, v]) => v !== d[/** @type {TechniqueId} */ (k)])));
}

const RESUME_KEY = 'ski-game.graphics.resume';

/** Restarts the game to rebuild the world, remembering where the skier was. @param {{ x: number, z: number }} at */
export function restartHere(at) {
  try { sessionStorage.setItem(RESUME_KEY, JSON.stringify({ x: at.x, z: at.z })); } catch { /* starts at the top instead */ }
  location.reload();
}

/** Where to carry on after restartHere (once), or null. @returns {{ x: number, z: number } | null} */
export function takeResume() {
  try {
    const raw = JSON.parse(sessionStorage.getItem(RESUME_KEY) || 'null');
    sessionStorage.removeItem(RESUME_KEY);
    return raw && Number.isFinite(raw.x) && Number.isFinite(raw.z) ? { x: raw.x, z: raw.z } : null;
  } catch { return null; }
}

// Best scores saved on the phone: best run, best combo, best single trick,
// longest air time and top speed. Pure apart from load and save, so it's unit
// tested. (Longest jump and highest drop, with where they happened, are kept
// by the piste map in world/snowbird/explore.js.)
import { defaultStorage, readJSON, writeJSON, cleanNumber } from './storage.js';

export const BESTS_KEY = 'ski-game.bests.v1';

/** Highest believable values; anything above in a save is treated as broken. */
const MAX = { run: 1e9, combo: 1e9, trick: 1e8, air: 120, speed: 500 };

/**
 * @typedef {object} Bests
 * @property {number} run most points in one run (from the top, a lift or a map jump)
 * @property {number} combo most points in one press chain of jumps
 * @property {number} trick most points for one jump
 * @property {string} trickName the trick that scored it
 * @property {number} air longest time in the air on a clean landing, seconds
 * @property {number} speed top speed, km/h (whole numbers)
 */
/** @typedef {'run' | 'combo' | 'trick' | 'air' | 'speed'} BestKey */

/** @returns {Bests} */
export function emptyBests() {
  return { run: 0, combo: 0, trick: 0, trickName: '', air: 0, speed: 0 };
}

/**
 * Turns whatever was saved into valid bests: missing, negative, broken or
 * absurd numbers become 0.
 * @param {unknown} raw
 * @returns {Bests}
 */
export function cleanBests(raw) {
  const b = emptyBests();
  if (!raw || typeof raw !== 'object') return b;
  const r = /** @type {Record<string, unknown>} */ (raw);
  for (const k of /** @type {BestKey[]} */ (Object.keys(MAX))) {
    const v = r[k];
    b[k] = typeof v === 'number' && v > MAX[k] ? 0 : cleanNumber(v, 0, MAX[k], 0);
  }
  if (typeof r.trickName === 'string') b.trickName = r.trickName.slice(0, 80);
  return b;
}

/** @param {import('./storage.js').SaveStorage | null} [storage] @returns {Bests} */
export function loadBests(storage = defaultStorage()) {
  return cleanBests(readJSON(storage, BESTS_KEY));
}

/** @param {Bests} b @param {import('./storage.js').SaveStorage | null} [storage] */
export function saveBests(b, storage = defaultStorage()) {
  return writeJSON(storage, BESTS_KEY, b);
}

/**
 * Raises any best that was beaten.
 * @param {Bests} b changed in place
 * @param {Partial<Omit<Bests, 'trickName'>> & { trickName?: string }} now this moment's values
 * @returns {BestKey[]} the bests that were beaten
 */
export function updateBests(b, now) {
  /** @type {BestKey[]} */
  const beaten = [];
  for (const k of /** @type {BestKey[]} */ (Object.keys(MAX))) {
    let v = now[k];
    if (typeof v !== 'number' || !Number.isFinite(v)) continue;
    if (k === 'speed') v = Math.floor(v);
    if (k === 'air') v = Math.round(v * 10) / 10;
    if (v > b[k] && v <= MAX[k]) {
      b[k] = v;
      beaten.push(k);
      if (k === 'trick') b.trickName = (now.trickName || '').slice(0, 80);
    }
  }
  return beaten;
}

/**
 * The bests as label and value lines, for the start screen and pause menu.
 * @param {Bests} b
 * @param {{ jump: { value: number } | null, drop: { value: number } | null } | null} [records] from the piste map
 * @param {number} [explored] share of the mountain found, 0..1
 * @returns {Array<[string, string]>}
 */
export function bestsLines(b, records, explored) {
  /** @type {Array<[string, string]>} */
  const lines = [
    ['Best run', b.run ? `${b.run.toLocaleString('en-US')}p` : '–'],
    ['Best combo', b.combo ? `${b.combo.toLocaleString('en-US')}p` : '–'],
    ['Best trick', b.trick ? `${b.trick.toLocaleString('en-US')}p${b.trickName ? ' · ' + b.trickName : ''}` : '–'],
    ['Longest air', b.air ? `${b.air.toFixed(1)} s` : '–'],
    ['Top speed', b.speed ? `${b.speed} km/h` : '–'],
  ];
  if (records) {
    lines.push(['Longest jump', records.jump ? `${Math.round(records.jump.value)} m` : '–']);
    lines.push(['Highest drop', records.drop ? `${Math.round(records.drop.value)} m` : '–']);
  }
  if (typeof explored === 'number') lines.push(['Mountain found', `${(explored * 100).toFixed(explored < 0.1 ? 1 : 0)}%`]);
  return lines;
}

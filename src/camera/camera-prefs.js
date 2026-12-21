// Remembers the camera view (Mountain or Chase) and zoom (far or near) on the phone.

const STORAGE_KEY = 'ski-game-camera';

/** @typedef {'mountain' | 'chase'} CameraView */
/** @typedef {'far' | 'near'} CameraZoom */
/** @typedef {{ view: CameraView, zoom: CameraZoom }} CameraPrefs */

/** @returns {Storage | null} */
function defaultStorage() {
  try { return window.localStorage; } catch { return null; }
}

/**
 * Loads the saved choices. Anything missing or broken falls back to
 * Mountain view, far zoom.
 * @param {Pick<Storage, 'getItem'> | null} [storage]
 * @returns {CameraPrefs}
 */
export function loadCameraPrefs(storage = defaultStorage()) {
  /** @type {CameraPrefs} */
  const prefs = { view: 'mountain', zoom: 'far' };
  try {
    const saved = JSON.parse(storage?.getItem(STORAGE_KEY) || 'null');
    if (saved?.view === 'chase') prefs.view = 'chase';
    if (saved?.zoom === 'near') prefs.zoom = 'near';
  } catch { /* broken save: keep the defaults */ }
  return prefs;
}

/**
 * @param {CameraPrefs} prefs
 * @param {Pick<Storage, 'setItem'> | null} [storage]
 */
export function saveCameraPrefs(prefs, storage = defaultStorage()) {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify({ view: prefs.view, zoom: prefs.zoom }));
  } catch { /* storage full or blocked: the choice just isn't remembered */ }
}

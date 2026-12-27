// Remembers the camera view (behind or in front) and zoom (far or near) on the phone.

const STORAGE_KEY = 'ski-game-camera';

/** @typedef {'behind' | 'front'} CameraView */
/** @typedef {'far' | 'near'} CameraZoom */
/** @typedef {{ view: CameraView, zoom: CameraZoom }} CameraPrefs */

/** @returns {Storage | null} */
function defaultStorage() {
  try { return window.localStorage; } catch { return null; }
}

/**
 * Loads the saved choices. Anything missing or broken falls back to
 * the view from behind, far zoom (so do the old Mountain and Chase views).
 * @param {Pick<Storage, 'getItem'> | null} [storage]
 * @returns {CameraPrefs}
 */
export function loadCameraPrefs(storage = defaultStorage()) {
  /** @type {CameraPrefs} */
  const prefs = { view: 'behind', zoom: 'far' };
  try {
    const saved = JSON.parse(storage?.getItem(STORAGE_KEY) || 'null');
    if (saved?.view === 'front') prefs.view = 'front';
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

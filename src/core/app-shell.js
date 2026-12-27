// Home Screen app behaviour that CSS alone can't guarantee on iPhone:
// no pinch zoom, no double-tap zoom, no long-press menus, no text selection,
// no pull-to-refresh or bounce. Also registers the service worker (sw.js),
// which keeps the game working offline while letting updates win.
// The game surface blocks more on its own touches (input/poles.js).

/** Parts of the page that scroll with a finger, or hold text to select and copy. */
const SCROLLS = '.menu-screen, #tune-panel, #copy-box, #credits, #graphics-test, #error-box';
const TEXT = 'textarea, input';

/** @param {EventTarget | null} at @param {string} where */
const inside = (at, where) => at instanceof Element && at.closest(where) !== null;

/** Call once at startup. */
export function setupAppShell() {
  const block = (/** @type {Event} */ e) => e.preventDefault();
  const opts = { passive: false };

  // Safari's own pinch gesture events (not standard, iPhone only).
  document.addEventListener('gesturestart', block, opts);
  document.addEventListener('gesturechange', block, opts);
  document.addEventListener('gestureend', block, opts);
  document.addEventListener('dblclick', block, opts);
  const blockButText = (/** @type {Event} */ e) => { if (!inside(e.target, TEXT)) e.preventDefault(); };
  document.addEventListener('contextmenu', blockButText, opts);
  document.addEventListener('selectstart', blockButText, opts);
  // Stops scrolling, bounce and pull-to-refresh, except one finger scrolling a
  // menu (their CSS stops the bounce). Pointer events still fire.
  document.addEventListener('touchmove', (e) => {
    if (e.touches.length > 1 || !inside(e.target, SCROLLS)) e.preventDefault();
  }, opts);

  registerServiceWorker();
}

/**
 * The service worker asks the server for every file first, so a new version
 * always wins, and keeps copies for when there is no signal.
 */
function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  if (location.protocol !== 'https:' && location.hostname !== 'localhost') return;
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then((reg) => {
    // Look for a new service worker straight away, and each time the app comes back.
    reg.update().catch(() => {});
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) reg.update().catch(() => {});
    });
  }).catch((err) => {
    console.warn('Service worker not registered', err);
  });
}

/**
 * Call once the game has loaded: hands the service worker the list of every
 * file this page used, so it can save the ones it hasn't got yet (the first
 * load happens before the service worker is in charge).
 */
export function warmOfflineCache() {
  if (!('serviceWorker' in navigator) || !navigator.serviceWorker.getRegistration) return;
  const urls = performance.getEntriesByType('resource').map((e) => e.name)
    .filter((u) => u.startsWith(location.origin) && !u.includes('version.js?'));
  const refresh = !navigator.serviceWorker.controller; // files didn't pass through it, so save them all again
  navigator.serviceWorker.ready.then((reg) => {
    reg.active?.postMessage({ type: 'warm', urls, refresh });
  }).catch(() => {});
  // A new service worker taking over (the first time, or after an update) gets the list too.
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    navigator.serviceWorker.controller?.postMessage({ type: 'warm', urls, refresh: false });
  });
}

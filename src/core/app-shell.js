// Home Screen app behaviour that CSS alone can't guarantee on iPhone:
// no pinch zoom, no double-tap zoom, no long-press menus, no text selection,
// no pull-to-refresh or bounce. Also registers the update-first service worker.

/** Call once at startup. */
export function setupAppShell() {
  const block = (/** @type {Event} */ e) => e.preventDefault();
  const opts = { passive: false };

  // Safari's own pinch gesture events (not standard, iPhone only).
  document.addEventListener('gesturestart', block, opts);
  document.addEventListener('gesturechange', block, opts);
  document.addEventListener('gestureend', block, opts);
  document.addEventListener('dblclick', block, opts);
  document.addEventListener('contextmenu', block, opts);
  document.addEventListener('selectstart', block, opts);
  // Stops scrolling, bounce and pull-to-refresh. Pointer events still fire.
  document.addEventListener('touchmove', block, opts);

  registerServiceWorker();
}

/**
 * The service worker only makes sure every file is checked with the server
 * before use, so a new version always wins. It stores nothing offline.
 */
function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  if (location.protocol !== 'https:' && location.hostname !== 'localhost') return;
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch((err) => {
    console.warn('Service worker not registered', err);
  });
}

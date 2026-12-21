// The camera button (top right, next to the tuning button): switches between
// Mountain view and Chase view. Its icon shows the view you're in.

/**
 * @param {object} opts
 * @param {() => import('../camera/camera-prefs.js').CameraView} opts.getView
 * @param {() => void} opts.onPress
 */
export function createCameraButton(opts) {
  const btn = /** @type {HTMLElement} */ (document.getElementById('cam-btn'));
  function refresh() {
    const view = opts.getView();
    btn.dataset.view = view;
    btn.setAttribute('aria-label', view === 'mountain' ? 'Camera: Mountain view' : 'Camera: Chase view');
  }
  btn.addEventListener('pointerdown', (e) => e.stopPropagation());
  btn.addEventListener('click', () => {
    opts.onPress();
    refresh();
  });
  refresh();
  return { refresh };
}

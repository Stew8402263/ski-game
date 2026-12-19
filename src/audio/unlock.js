// iPhones block sound until the screen is touched, so the shared audio
// context is created and started on the first tap. Later milestones play
// their sounds through getAudioContext().

/** @type {AudioContext | null} */
let ctx = null;

/** Call once at startup. */
export function setupAudioUnlock() {
  const unlock = () => {
    try {
      if (!ctx) {
        const w = /** @type {any} */ (window);
        const Ctor = window.AudioContext || w.webkitAudioContext;
        if (!Ctor) return;
        ctx = /** @type {AudioContext} */ (new Ctor());
      }
      if (ctx.state !== 'running') ctx.resume();
    } catch (err) {
      console.warn('Audio could not start', err);
    }
  };
  window.addEventListener('pointerdown', unlock, { capture: true });
  // iPhone can suspend audio when the app goes to the background.
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && ctx && ctx.state !== 'running') ctx.resume().catch(() => {});
  });
}

/** The shared audio context, or null before the first tap. */
export function getAudioContext() {
  return ctx;
}

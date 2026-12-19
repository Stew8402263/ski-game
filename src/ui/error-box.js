// Shows an error in the red on-screen box. The box itself and the global
// error catcher live in index.html so they work even if a module fails to load.

/**
 * @param {unknown} err an Error or a message
 * @param {string} [context] where it happened, e.g. "skier step"
 */
export function showError(err, context) {
  const e = err instanceof Error ? err : new Error(String(err));
  const where = e.stack ? '\n' + e.stack.split('\n').slice(0, 3).join('\n') : '';
  const text = (context ? context + ': ' : '') + e.message + where;
  const w = /** @type {any} */ (window);
  if (typeof w.__showError === 'function') w.__showError(text);
  console.error(err);
}

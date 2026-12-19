// Checks for a newer published version when the app comes back from the
// background, and offers a tap-to-update banner. It never reloads on its own,
// so a run is never thrown away.

/**
 * Reads VERSION from the text of src/core/version.js.
 * @param {string} text
 * @returns {string | null}
 */
export function parseVersion(text) {
  const m = /VERSION\s*=\s*['"]([^'"]+)['"]/.exec(text);
  return m ? m[1] : null;
}

/**
 * Compares two versions like "0.2.0". Returns a positive number if a is newer.
 * @param {string} a
 * @param {string} b
 */
export function compareVersions(a, b) {
  const pa = a.split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d !== 0) return d;
  }
  return 0;
}

/**
 * @param {{ version: string }} opts
 */
export function setupUpdateCheck(opts) {
  const banner = /** @type {HTMLElement} */ (document.getElementById('update-banner'));
  let checking = false;

  banner.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    location.reload();
  });

  async function check() {
    if (checking || banner.style.display === 'block') return;
    checking = true;
    try {
      const url = new URL('./version.js', import.meta.url);
      url.searchParams.set('t', String(Date.now()));
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) return;
      const latest = parseVersion(await res.text());
      if (latest && compareVersions(latest, opts.version) > 0) {
        banner.textContent = `New version ${latest} ready. Tap to update`;
        banner.style.display = 'block';
      }
    } catch {
      // Offline or the server didn't answer: try again next time.
    } finally {
      checking = false;
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) check();
  });
  check();
}

// The credits screen: where the mountain data and code libraries come from.
// OpenStreetMap's licence asks us to credit its contributors.

/** @param {string} dataCredits text from data/snowbird/map.json */
export function createCredits(dataCredits) {
  const el = /** @type {HTMLElement} */ (document.getElementById('credits'));
  const body = /** @type {HTMLElement} */ (el.querySelector('.cr-body'));
  body.innerHTML = '';
  const lines = [
    'Snowbird lifts and runs: © OpenStreetMap contributors, available under the Open Database Licence (openstreetmap.org/copyright).',
    dataCredits,
    'Elevation: USGS 3D Elevation Program, via the AWS Terrain Tiles (Mapzen / Linux Foundation).',
    '3D graphics: three.js (MIT licence). Tuning panel: lil-gui (MIT licence).',
    'A fan-made game inspired by Grand Mountain Adventure. All models, icons and art are original.',
  ];
  for (const t of lines) {
    const p = document.createElement('p');
    p.textContent = t;
    body.appendChild(p);
  }
  /** @type {HTMLElement} */ (el.querySelector('button')).addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    el.style.display = 'none';
  });
  return {
    show() { el.style.display = 'flex'; },
  };
}

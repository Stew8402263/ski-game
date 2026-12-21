// The credits screen: the code libraries and who made what.

export function createCredits() {
  const el = /** @type {HTMLElement} */ (document.getElementById('credits'));
  const body = /** @type {HTMLElement} */ (el.querySelector('.cr-body'));
  body.innerHTML = '';
  const lines = [
    'Juniper Peak is an invented mountain, designed for this game.',
    '3D graphics: three.js (MIT licence). Tuning panel: lil-gui (MIT licence).',
    'A fan-made game inspired by Grand Mountain Adventure. The mountain, models, icons and art are original.',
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

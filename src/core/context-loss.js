// iPhones sometimes take a web app's graphics away (after a long time in the
// background, or when memory runs short) and usually give them back at once.
// While they're gone the run is on hold. Three.js then sends everything to the
// graphics chip again, as every map and shape is still held in memory. If
// they don't come back, a short message says so, and the game restarts itself
// at the same spot.

const KEY = 'ski-game.graphics.lost';

/** @param {string} key */
const read = (key) => { try { return sessionStorage.getItem(key); } catch { return null; } };

/** True (once) if the game was restarted because the graphics didn't come back. */
export function takeLossRestart() {
  const was = read(KEY + '.now') === '1';
  try { sessionStorage.removeItem(KEY + '.now'); } catch { /* it just opens the panel instead */ }
  return was;
}

/**
 * @param {object} o
 * @param {HTMLCanvasElement} o.canvas
 * @param {import('../config/tuning.js').Tuning['quality']} o.times lossTell, lossRestart and lossAgain: it restarts itself only once in that long; after that, there's just the button
 * @param {() => void} o.onLost hold the run
 * @param {(told: boolean) => void} o.onBack carry on; `told` = the message was up, so the player may have let go
 * @param {() => void} o.restart reload at the same spot
 */
export function setupContextLoss(o) {
  const T = o.times;
  let lost = false, gone = 0;
  /** @type {ReturnType<typeof setInterval> | undefined} */ let timer;
  const el = document.createElement('div');
  el.id = 'picture-lost';
  const text = document.createElement('p'), button = document.createElement('button');
  button.textContent = 'Carry on from here';
  el.append(text, button);
  document.body.appendChild(el);

  function restart() {
    try {
      sessionStorage.setItem(KEY, String(Date.now()));
      sessionStorage.setItem(KEY + '.now', '1');
    } catch { /* it still restarts */ }
    o.restart();
  }
  el.addEventListener('pointerdown', (e) => e.stopPropagation());
  button.addEventListener('click', restart);

  function wait() {
    if (document.hidden) return; // it often comes back only when you do
    gone += 0.25;
    if (gone < T.lossTell) return;
    el.classList.add('open');
    text.textContent = 'The picture went missing. Bringing it back…';
    if (gone < T.lossRestart) return;
    el.classList.add('stuck');
    text.textContent = 'The picture didn’t come back. You’ll carry on from this spot.';
    if (Date.now() - Number(read(KEY) || 0) > T.lossAgain * 1000) { clearInterval(timer); restart(); }
  }

  o.canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault(); // asks for it back
    if (lost) return;
    lost = true;
    gone = 0;
    clearInterval(timer);
    timer = setInterval(wait, 250);
    o.onLost();
  });
  o.canvas.addEventListener('webglcontextrestored', () => {
    if (!lost) return;
    lost = false;
    clearInterval(timer);
    el.classList.remove('open', 'stuck');
    o.onBack(gone >= T.lossTell);
  });
  return {
    /** True while there's nothing to draw with. */
    get lost() { return lost; },
  };
}

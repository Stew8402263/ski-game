// The keyboard's stand-ins for the two thumbs, for testing on a computer.
// Each key press becomes the same events a finger would make, so keys follow
// every touch rule (jump pairs, taps, held through a landing). Keys are always
// the skier's own left and right: the flip setting doesn't touch them.
//   ← / →          hold the left / right pole (both together = jump)
//   + Shift / C    slid outward (sharp) / pulled inward (drift)
//   ↓              both poles pulled down (brake)
//   Z / X          a quick left / right tap (push);  Space = jump
//   I K J L        both thumbs dragged up / down / left / right (air tricks)

/** @typedef {import('./pole-core.js').PoleEvent} PoleEvent */
/** @typedef {import('./gestures.js').Side} Side */

const HELD = ['ArrowLeft', 'ArrowRight', 'ArrowDown', 'Shift', 'c', 'i', 'j', 'k', 'l'];

/**
 * @param {typeof import('../config/tuning.js').tuning} tuning
 * @param {(e: PoleEvent) => void} send
 */
export function createKeyPoles(tuning, send) {
  /** @type {Set<string>} */
  const keys = new Set();
  /** Which pretend fingers are down. @type {Record<string, boolean>} */
  const down = {};

  /** Moves the pretend fingers to match the keys held now. @param {number} time */
  function place(time) {
    const c = tuning.touch, reach = tuning.rotate.dragDist;
    const kx = (keys.has('l') ? 1 : 0) - (keys.has('j') ? 1 : 0);
    const ky = (keys.has('k') ? 1 : 0) - (keys.has('i') ? 1 : 0);
    const trick = kx !== 0 || ky !== 0;
    for (const side of /** @type {Side[]} */ ([-1, 1])) {
      const id = side < 0 ? 'key-left' : 'key-right';
      const arrow = keys.has(side < 0 ? 'ArrowLeft' : 'ArrowRight');
      const brake = keys.has('ArrowDown');
      if (!(arrow || brake || trick)) {
        if (down[id]) send({ type: 'up', id, x: 0, y: 0, time });
        down[id] = false;
        continue;
      }
      if (!down[id]) send({ type: 'down', id, x: 0, y: 0, time, side, alone: !arrow || brake || trick });
      down[id] = true;
      const slide = keys.has('Shift') ? c.sharpDrag + c.dragBlend : keys.has('c') ? -(c.driftDrag + c.dragBlend) : 0;
      const x = trick ? kx * reach : arrow ? side * slide : 0;
      const y = trick ? ky * reach : brake ? c.brakeFull : 0;
      send({ type: 'move', id, x, y, time });
    }
  }

  return {
    /**
     * A key went down or up. True when the game used it.
     * @param {string} key as in KeyboardEvent.key @param {boolean} isDown @param {number} time seconds
     */
    key(key, isDown, time) {
      const k = key.length === 1 ? key.toLowerCase() : key;
      if (HELD.includes(k)) {
        if (isDown) keys.add(k); else keys.delete(k);
        place(time);
        return true;
      }
      if (!isDown) return false;
      if (k === ' ') send({ type: 'jump', id: 'key', x: 0, y: 0, time });
      else if (k === 'z' || k === 'x') send({ type: 'tap', id: 'key', x: 0, y: 0, time, side: k === 'z' ? -1 : 1 });
      else return false;
      return true;
    },
    /** Lets go of every key. @param {number} time */
    releaseAll(time) {
      keys.clear();
      place(time);
    },
    /** Forgets every key without a word. */
    clear() {
      keys.clear();
      for (const id in down) down[id] = false;
    },
  };
}

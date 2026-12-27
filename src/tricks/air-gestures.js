// What the two thumbs ask for in the air, from GMA's help screens:
//   both up / down                 → flip (up = backflip). Outward = layout, inward = tuck
//   flipping + both to one side    → off-axis flip
//   one up, the other down         → roll
//   one pole held                  → spin that way; dragged to the side = faster, both = fastest
//   both to the side, one up/down  → cork spin
//   one outward, the other up/down → rodeo (up) or misty (down)
//   both outward / inward          → long jump: fly farther / land sooner
//   both held still                → align landing
//   one side down on its own       → shifty
// Pure maths, unit tested.

/** Spin input for a pole that's only held, not dragged. */
const HOLD = 0.01;

/** @typedef {typeof import('../config/tuning.js').tuning} Tuning */

/**
 * @typedef {'none' | 'align' | 'flip' | 'offaxis' | 'roll' | 'spin' | 'cork' | 'rodeo' | 'misty' | 'stretch' | 'shorten' | 'shifty'} AirClass
 */

/**
 * @typedef {object} AirIntent
 * @property {AirClass} cls
 * @property {number} pitch -1..1 flip input (+ = backflip)
 * @property {number} yaw spin input (+ = toward screen right); up to 2 with both sides
 * @property {number} roll -1..1
 * @property {number} spread -1..1 long jump (+ = arms out, fly farther)
 * @property {'' | 'tuck' | 'layout'} style flip style
 */

/**
 * The air-trick part of the controls, from the pole drags. x is points right
 * and y points up, both divided by the trick drag distance and clamped to -1..1.
 * @typedef {object} AirInput
 * @property {number} lHeld 1 while the left thumb is down
 * @property {number} rHeld
 * @property {number} lx
 * @property {number} ly
 * @property {number} rx
 * @property {number} ry
 */

/**
 * @param {AirInput} i
 * @param {Tuning['rotate']} t
 * @returns {AirIntent}
 */
export function readAir(i, t) {
  const dz = t.deadZone;
  /** @type {AirIntent} */
  const out = { cls: 'none', pitch: 0, yaw: 0, roll: 0, spread: 0, style: '' };
  const big = (/** @type {number} */ v) => Math.abs(v) > dz;
  const L = i.lHeld > 0, R = i.rHeld > 0;
  if (!L && !R) return out;
  if (L !== R) {
    // One thumb on its own: sideways spins, down is a shifty.
    const x = L ? i.lx : i.rx, y = L ? i.ly : i.ry;
    if (big(x) && Math.abs(x) >= Math.abs(y)) { out.cls = 'spin'; out.yaw = x; }
    else if (y < -dz) out.cls = 'shifty';
    else { out.cls = 'spin'; out.yaw = L ? -HOLD : HOLD; } // just held: spin that way
    return out;
  }
  const lv = big(i.ly), rv = big(i.ry), lh = big(i.lx), rh = big(i.rx);
  // Vertical beats horizontal on a thumb only when it's the bigger part of the drag.
  const lVert = lv && Math.abs(i.ly) >= Math.abs(i.lx) * t.diagonalRatio;
  const rVert = rv && Math.abs(i.ry) >= Math.abs(i.rx) * t.diagonalRatio;
  const lHor = lh && !lVert;
  const rHor = rh && !rVert;

  if (lv && rv && Math.sign(i.ly) === Math.sign(i.ry) && !(lHor && rHor)) {
    out.pitch = (i.ly + i.ry) / 2;
    if (lh && rh && Math.sign(i.lx) === Math.sign(i.rx)) {
      out.cls = 'offaxis';
      out.yaw = (i.lx + i.rx) / 2;
    } else {
      out.cls = 'flip';
      const outward = (i.rx - i.lx) / 2;
      if (outward > dz) out.style = 'layout';
      else if (outward < -dz) out.style = 'tuck';
    }
    return out;
  }
  if (lVert && rVert && Math.sign(i.ly) !== Math.sign(i.ry)) {
    out.cls = 'roll';
    out.roll = (i.ly - i.ry) / 2;
    return out;
  }
  if (lHor && rHor) {
    if (Math.sign(i.lx) === Math.sign(i.rx)) {
      out.yaw = i.lx + i.rx;
      // Cork: one thumb also moved up or down while spinning with both.
      const tilt = Math.abs(i.ly) > Math.abs(i.ry) ? i.ly : i.ry;
      if (Math.abs(tilt) > dz) { out.cls = 'cork'; out.pitch = tilt * t.corkTilt; }
      else out.cls = 'spin';
    } else {
      out.spread = (i.rx - i.lx) / 2;
      out.cls = out.spread > 0 ? 'stretch' : 'shorten';
    }
    return out;
  }
  if ((lHor && rVert) || (rHor && lVert)) {
    out.yaw = lHor ? i.lx : i.rx;
    out.pitch = lHor ? i.ry : i.ly;
    out.cls = out.pitch > 0 ? 'rodeo' : 'misty';
    return out;
  }
  if (lHor || rHor) { out.cls = 'spin'; out.yaw = lHor ? i.lx : i.rx; return out; }
  if (!lv && !rv && !lh && !rh) { out.cls = 'align'; return out; }
  // One thumb up or down, the other still.
  if ((lv && i.ly < 0) || (rv && i.ry < 0)) out.cls = 'shifty';
  return out;
}

/** Classes that turn the skier. @param {AirClass} c */
export function isRotating(c) {
  return c === 'flip' || c === 'offaxis' || c === 'roll' || c === 'spin' || c === 'cork' || c === 'rodeo' || c === 'misty';
}

/**
 * Both thumbs held up, or both down: a flip in the air, a press on landing.
 * @param {AirInput} i @param {Tuning['rotate']} t
 * @returns {number} +1 both up, -1 both down, 0 otherwise
 */
export function bothVertical(i, t) {
  if (!(i.lHeld > 0 && i.rHeld > 0)) return 0;
  if (i.ly > t.deadZone && i.ry > t.deadZone) return 1;
  if (i.ly < -t.deadZone && i.ry < -t.deadZone) return -1;
  return 0;
}

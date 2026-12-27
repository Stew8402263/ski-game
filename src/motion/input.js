// The one shared input format: what the controls ask for during one physics
// step. The touch layer (src/input/) fills it in; the physics (src/motion/)
// reads it. Nothing else passes between them.
//
// Left and right are always the skier's own: + is the skier's right.
//
// On the snow, a sharp turn is a gentle turn with `sharp` added, and a drift
// is a gentle turn with `drift` added (same sign), so sliding a thumb out or
// in blends from one to the next with no jump.
//
// A finger held through take-off or landing is reported as not held (and as
// no turn) until it lifts or is moved on purpose; the touch layer sees to that.

/**
 * @typedef {object} SkierInput
 * @property {number} turn -1..1 pressing one pole; builds smoothly while held
 * @property {number} sharp -1..1 how far that pole is slid outward past the sharp-turn distance
 * @property {number} drift -1..1 how far it's pulled inward past the drift distance (sign = the way you turn)
 * @property {number} brake 0..1 pulled down
 * @property {number} push strength of a pole push landing on this step (0 = none; about 1 = one good tap)
 * @property {number} jump 1 on the step both poles are pressed together
 * @property {number} lHeld 1 while the left pole counts as held (air tricks)
 * @property {number} rHeld
 * @property {number} lx left pole drag: + toward the skier's right, -1..1 at the trick drag distance
 * @property {number} ly + up
 * @property {number} rx
 * @property {number} ry
 */

/** Hands off the controls. @returns {SkierInput} */
export function noInput() {
  return { turn: 0, sharp: 0, drift: 0, brake: 0, push: 0, jump: 0, lHeld: 0, rHeld: 0, lx: 0, ly: 0, rx: 0, ry: 0 };
}

/** Clears an input so it can be used again. @param {SkierInput} i @returns {SkierInput} */
export function resetInput(i) {
  i.turn = i.sharp = i.drift = i.brake = i.push = i.jump = 0;
  i.lHeld = i.rHeld = i.lx = i.ly = i.rx = i.ry = 0;
  return i;
}

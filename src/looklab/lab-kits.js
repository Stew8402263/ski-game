// A "kit" fills the lab scene with one look: today's (kit-old.js) or the
// matched GMA look (kit-new.js). Both take the same input and answer to the
// same calls, so the lab can show either one.
import { createOldKit } from './kit-old.js';
import { createNewKit } from './kit-new.js';

/**
 * @typedef {object} KitInput
 * @property {import('three').Scene} scene
 * @property {import('three').WebGLRenderer} renderer
 * @property {typeof import('../config/tuning.js').tuning} tuning
 * @property {ReturnType<typeof import('./lab-layout.js').buildLayout>} layout
 * @property {import('three').PerspectiveCamera} camera
 */

/**
 * @typedef {object} Kit
 * @property {'old' | 'new'} name
 * @property {{ mesh: import('three').Object3D, restore: (s: import('../skier/physics.js').SkierState) => void, render: (alpha: number, frameTime: number) => void }} skier
 * @property {(s: import('../skier/physics.js').SkierState, frameTime: number, pixelRatio: number, heightPx: number) => void} update
 *   after the skier is posed and the camera aimed: spray, tracks, light, snowfall
 * @property {() => void} render draws the frame
 * @property {(width: number, height: number, pixelRatio: number) => void} resize
 * @property {() => void} clearTracks
 * @property {() => void} afterSettle after many updates without drawing
 * @property {boolean} blurOn
 * @property {(v: boolean) => void} setBlurAllowed
 * @property {() => void} dispose anything the scene doesn't hold
 */

/** The looks the lab can show, in button order (it opens on the matched look). */
/** @type {('old' | 'new')[]} */
export const KIT_NAMES = ['old', 'new'];

/**
 * @param {'old' | 'new'} name
 * @param {KitInput} input
 * @returns {Kit}
 */
export function createKit(name, input) {
  return name === 'new' ? createNewKit(input) : createOldKit(input);
}

// What each quality level draws, and the steps Auto goes down one at a time
// when the phone can't keep up. In order: sunbeams, shadow sharpness, trees
// far away, the edge blur, then the resolution. The ground near the skier is
// never on the list. Pure, so it's tested.
//
// The edge blur comes after the far trees and before the resolution: it only
// softens the picture's edges, so losing it hides nothing, while every pixel
// lost to a lower resolution shows on the skier too.

/** @typedef {'auto' | 'high' | 'medium' | 'low'} QualityLevel */
/**
 * @typedef {object} QualitySettings
 * @property {number} rays share of the sunbeams @property {number} shadow the shadow map's size ×
 * @property {number} trees share of the far trees drawn @property {boolean} blur the edge blur is allowed
 * @property {number} ratio share of the full resolution, along each side
 */
/** @typedef {typeof import('../config/tuning-quality.js').qualityTuning.quality} QualityTuning */
/** @typedef {{ rays: boolean, blur: boolean, trees: boolean, shadow: boolean, full: number }} Uses what is drawn at all, so steps that would change nothing are left out, and the full pixel ratio */

/** @type {{ id: QualityLevel, label: string }[]} */
export const QUALITY_LEVELS = [
  { id: 'auto', label: 'Auto' }, { id: 'high', label: 'High' }, { id: 'medium', label: 'Medium' }, { id: 'low', label: 'Low' },
];

/** Everything on. @returns {QualitySettings} */
export const everything = () => ({ rays: 1, shadow: 1, trees: 1, blur: true, ratio: 1 });

/** A fixed level's settings. @param {QualityLevel} level @param {QualityTuning} Q @returns {QualitySettings} */
export function levelSettings(level, Q) {
  if (level === 'medium') return { rays: Q.mediumRays, shadow: Q.mediumShadow, trees: Q.mediumTrees, blur: true, ratio: Q.mediumRatio };
  if (level === 'low') return { rays: Q.lowRays, shadow: Q.lowShadow, trees: Q.lowTrees, blur: false, ratio: Q.lowRatio };
  return everything();
}

/**
 * Auto's steps, best first; each one is the one before with one thing less.
 * @param {QualityTuning} Q @param {{ minPixelRatio: number, pixelRatioStep: number, dropBlur: number }} r tuning.render
 * @param {Uses} uses
 * @returns {QualitySettings[]}
 */
export function autoSteps(Q, r, uses) {
  const out = [everything()];
  const add = (/** @type {Partial<QualitySettings>} */ less) => { out.push({ ...out[out.length - 1], ...less }); };
  if (uses.rays) for (const rays of [Q.mediumRays, Q.lowRays]) if (rays < out[out.length - 1].rays) add({ rays });
  if (uses.shadow) for (const shadow of [Q.mediumShadow, Q.lowShadow]) if (shadow < out[out.length - 1].shadow) add({ shadow });
  if (uses.trees) for (const trees of [Q.mediumTrees, Q.lowTrees]) if (trees < out[out.length - 1].trees) add({ trees });
  if (uses.blur && r.dropBlur) add({ blur: false });
  const step = Math.max(0.05, r.pixelRatioStep);
  for (let ratio = uses.full - step; uses.full - r.minPixelRatio > 1e-3; ratio -= step) {
    add({ ratio: Math.max(r.minPixelRatio, ratio) / uses.full });
    if (ratio <= r.minPixelRatio + 1e-3) break;
  }
  return out;
}

/** What differs between two steps, for the results: "far trees 65%". @param {QualitySettings} s */
export function describeSettings(s) {
  const pc = (/** @type {number} */ v) => `${Math.round(v * 100)}%`;
  return `sunbeams ${pc(s.rays)}, shadows ${pc(s.shadow)}, far trees ${pc(s.trees)}, blur ${s.blur ? 'on' : 'off'}, resolution ${pc(s.ratio)}`;
}

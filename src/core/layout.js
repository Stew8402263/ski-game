// Layout detector for the iPhone Duo's screens. Pure functions, so they can
// be unit tested. The numbers come from tuning.layout and will be set from
// real debug-overlay screenshots.

/** @typedef {'outer-upright' | 'outer-sideways' | 'inner-upright' | 'inner-sideways'} LayoutName */

/**
 * Where the inner screen's fold runs, in CSS pixels.
 * axis 'x': a vertical line at x = position. axis 'y': a horizontal line at y = position.
 * @typedef {{ axis: 'x' | 'y', position: number } | null} FoldLine
 */

/**
 * Picks the layout from the live viewport. The two screens are almost the
 * same shape, so outer vs inner is decided by size (the short side), and
 * upright vs sideways by which side is longer.
 * @param {number} width CSS pixels
 * @param {number} height CSS pixels
 * @param {{ innerMinShortSide: number }} opts
 * @returns {LayoutName}
 */
export function pickLayout(width, height, opts) {
  const upright = height >= width;
  const shortSide = Math.min(width, height);
  const inner = shortSide >= opts.innerMinShortSide;
  if (inner) return upright ? 'inner-upright' : 'inner-sideways';
  return upright ? 'outer-upright' : 'outer-sideways';
}

/**
 * True when the game should pause and ask to turn the phone upright.
 * @param {LayoutName} layout
 */
export function needsUpright(layout) {
  return layout === 'outer-sideways';
}

/**
 * Where the fold runs on the inner screen. The inner screen opens like a
 * book, so the crease runs up and down when it is sideways (wider than tall)
 * and side to side when it is upright. The phone's status strip sits outside
 * the game area, so the crease is not at the exact middle of the game area:
 * the tuning fractions say where it is. The outer screen has no fold.
 * @param {LayoutName} layout
 * @param {number} width
 * @param {number} height
 * @param {{ foldSideways: number, foldUpright: number }} opts
 * @returns {FoldLine}
 */
export function foldLine(layout, width, height, opts) {
  if (layout === 'inner-sideways') return { axis: 'x', position: width * opts.foldSideways };
  if (layout === 'inner-upright') return { axis: 'y', position: height * opts.foldUpright };
  return null;
}

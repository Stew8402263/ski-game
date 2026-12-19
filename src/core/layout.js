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
 * and side to side when it is upright. The crease is always at the middle of
 * the physical screen. If the phone keeps a strip of the screen for itself
 * (measured: on the right when sideways, on top when upright), the game area
 * is shorter than the screen and the crease is off its middle.
 * When the full screen length is known, it is worked out from that; otherwise
 * the tuning fractions measured with the strip are used.
 * The outer screen has no fold.
 * @param {LayoutName} layout
 * @param {number} width game area, CSS pixels
 * @param {number} height
 * @param {{ foldSideways: number, foldUpright: number }} opts
 * @param {number} [screenLong] the physical screen's long side, CSS pixels
 * @returns {FoldLine}
 */
export function foldLine(layout, width, height, opts, screenLong) {
  if (layout !== 'inner-sideways' && layout !== 'inner-upright') return null;
  const sideways = layout === 'inner-sideways';
  const long = sideways ? width : height;
  const strip = screenLong ? screenLong - long : -1;
  // Trust the screen size only when it makes sense: no strip, or a status-bar-sized one.
  if (screenLong && strip >= 0 && strip <= long * 0.2) {
    const position = sideways ? screenLong / 2 : screenLong / 2 - strip;
    return { axis: sideways ? 'x' : 'y', position };
  }
  if (sideways) return { axis: 'x', position: width * opts.foldSideways };
  return { axis: 'y', position: height * opts.foldUpright };
}

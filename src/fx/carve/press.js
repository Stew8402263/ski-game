// The shared snow-depth format: how the ski tracks tell the snow where it has
// been pressed down. Agreed before the tracks and the snow's shader were
// built, so change it only with both (docs/GRAPHICS_PLAN.md).
//
// A square map that follows the skier, seen from straight above:
// - SIZE × SIZE points over SPAN × SPAN metres. u runs along world +x, v along
//   world +z. Its corner only ever moves in whole points, so nothing shimmers.
// - Two 16-bit floats a point, read smoothly:
//     red   = groove: 0 (untouched) to 1 (pressed all the way down)
//     green = berm:   0 to 1 (pushed up as high as it goes)
//   Fading with age is already in them.
// - It's a drawing only. Physics never reads it, and it's drawn again from the
//   list of track pieces every frame, so jumps, Rewind, respawns, folding and a
//   lost picture can't leave anything wrong in it.
//
// The snow's shader turns the two into centimetres (powder.carveDepth and
// powder.bermHeight, × powder.depth, × a share for groomed, icy and forest snow)
// with the same sum as `pressHeight`, and tilts the light by its slope.
import { Vector4 } from 'three';

/** Points along a side, and metres along a side. */
export const PRESS_SIZE = 1024;
export const PRESS_SPAN = 64;
/** Metres between points. */
export const PRESS_TEXEL = PRESS_SPAN / PRESS_SIZE;
/** The tracks fade out over this far at the map's edge, metres; past that the old track ribbon takes over. */
export const PRESS_FADE = 5;

/**
 * The shared uniforms, one set of objects for everything that reads the map.
 * Made before the snow; the map itself is filled in by fx/carve/index.js.
 */
export function createPress() {
  return {
    /** The map. @type {{ value: import('three').Texture | null }} */
    uPress: { value: null },
    /** The map's lowest x and z in the world, 1 / PRESS_SPAN, and 1 while there are pressed tracks (0 = ignore the map). */
    uPressMap: { value: new Vector4(0, 0, 1 / PRESS_SPAN, 0) },
  };
}
/** @typedef {ReturnType<typeof createPress>} Press */

/**
 * GLSL for any shader with the shared uniforms (put it after three.js's common):
 * `pressInside(wp)`: 1 well inside the map, fading to 0 at its edge; 0 while carved tracks are off;
 * `pressAt(wp)`: groove and berm at a place (world x and z), faded at the edge.
 */
export const pressGlsl = /* glsl */ `
  uniform sampler2D uPress; uniform vec4 uPressMap;
  float pressInside(vec2 wp) {
    vec2 e = min(wp - uPressMap.xy, uPressMap.xy + ${PRESS_SPAN.toFixed(1)} - wp);
    return uPressMap.w * clamp(min(e.x, e.y) / ${PRESS_FADE.toFixed(1)}, 0.0, 1.0);
  }
  vec2 pressAt(vec2 wp) { return texture2D(uPress, (wp - uPressMap.xy) * uPressMap.z).rg * pressInside(wp); }`;

/**
 * How far the snow stands above (or below) where it was. The shader does the same.
 * @param {number} groove 0..1 @param {number} berm 0..1
 * @param {number} depth how deep a full groove is @param {number} high how high a full berm is (same units out)
 */
export const pressHeight = (groove, berm, depth, high) => berm * high * (1 - groove) - groove * depth;

/** The map's corner for a skier at x (or z): whole points, the skier in the middle. @param {number} v */
export const pressCorner = (v) => Math.round((v - PRESS_SPAN / 2) / PRESS_TEXEL) * PRESS_TEXEL;

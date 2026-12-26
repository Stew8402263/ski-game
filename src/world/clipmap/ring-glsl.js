// The clipmap's shader code: the vertex side is rings.js again, line for line,
// and the fragment side reads the ground's slope, tint and grooming from
// textures, so the picture doesn't depend on which ring is drawing.
// look/snow.js puts both into the snow's material.
import { CELL0, MORPH_MARGIN, N } from './rings.js';
import { NEAR_LEVELS, NEAR_SIZE, TEXEL } from './heights.js';

/** Before the snow's own vertex code. */
export const ringVertexPars = /* glsl */ `
  attribute vec4 aBlock; // lowest cell x and z, cells wide and deep
  attribute vec4 aRing;  // ring number, the ring's lowest cell x and z, 1 on the last ring
  uniform sampler2D uHeights; // the whole map, every ${TEXEL} m
  uniform sampler2D uNear[${NEAR_LEVELS}]; // the inner rings' own exact heights, wrapping round
  uniform sampler2D uSlopes;
  uniform vec4 uMap; // the map's corner, then its size, metres
  uniform vec3 uCentre; // the rings' middle, metres from the corner, and where blending starts, cells
  uniform float uBeyond; // how quickly the ground falls away past the map's edge
  float ringCell(int level) { return ${CELL0} * float(1 << level); }
  // A ring's own height at one of its grid points.
  float ringHeight(int level, ivec2 g) {
    vec2 p = vec2(g) * ringCell(level);
    vec2 past = p - clamp(p, vec2(0.0), uMap.zw);
    float h;
    ivec2 w = g & ${NEAR_SIZE - 1};
    ${Array.from({ length: NEAR_LEVELS }, (_, i) => `if (level == ${i}) h = texelFetch(uNear[${i}], w, 0).r; else`).join('\n    ')}
    h = texelFetch(uHeights, clamp(g << (level - ${NEAR_LEVELS}), ivec2(0), textureSize(uHeights, 0) - 1), 0).r;
    return h - dot(past, past) * uBeyond;
  }
  vec3 ringPoint() {
    int level = int(aRing.x);
    float s = ringCell(level);
    // Blocks can be smaller than the mesh: the spare rows fold up to nothing.
    ivec2 g = ivec2(aBlock.xy) + min(ivec2(position.xz), ivec2(aBlock.zw));
    ivec2 lo = ivec2(aRing.yz), hi = lo + ${N}, odd = g & 1;
    float m = 0.0;
    if (aRing.w < 0.5) {
      if (odd.x == 1) g.x += g.y == lo.y ? 1 : g.y == hi.y ? -1 : 0;
      if (odd.y == 1) g.y += g.x == lo.x ? 1 : g.x == hi.x ? -1 : 0;
      odd = g & 1;
      vec2 d = abs(vec2(g) * s - uCentre.xy) / s;
      m = clamp((max(d.x, d.y) - uCentre.z) / (${(N / 2 - MORPH_MARGIN).toFixed(1)} - uCentre.z), 0.0, 1.0);
    }
    float h = ringHeight(level, g);
    if (m > 0.0 && odd.x + odd.y > 0) {
      ivec2 o = ivec2(odd.x, -odd.y);
      h = mix(h, 0.5 * (ringHeight(level, g + o) + ringHeight(level, g - o)), m);
    }
    vec2 p = vec2(g) * s + uMap.xy;
    return vec3(p.x, h, p.y);
  }
  vec3 ringNormal(vec2 p) {
    vec2 slope = textureLod(uSlopes, ((p - uMap.xy) / ${TEXEL.toFixed(1)} + 0.5) / vec2(textureSize(uSlopes, 0)), 0.0).rg;
    return normalize(vec3(-slope.x, 1.0, -slope.y));
  }`;

/** Instead of three.js's normal and position. */
export const ringNormalVertex = 'vec3 ringAt = ringPoint(); vec3 objectNormal = ringNormal(ringAt.xz);';
export const ringPositionVertex = 'vec3 transformed = ringAt; vSnowPos = (modelMatrix * vec4(transformed, 1.0)).xyz;';

/** Before the snow's own fragment code. These stand in for what the chunks send from each corner. */
export const ringFragmentPars = /* glsl */ `
  uniform sampler2D uSlopes; // the ground's slope along x and z, every ${TEXEL} m
  uniform sampler2D uTint; // the snow's tint, and how groomed (+) or rocky (-)
  uniform sampler2D uRunDir; // the run's direction
  uniform vec4 uMap;
  uniform float uTintCell;
  vec3 vSnowN; vec3 vGroom;`;

/** At the start of the snow's colours. */
export const ringFragment = /* glsl */ `
  {
    vec2 at = vSnowPos.xz - uMap.xy;
    vec2 slope = texture2D(uSlopes, (at / ${TEXEL.toFixed(1)} + 0.5) / vec2(textureSize(uSlopes, 0))).rg;
    vSnowN = normalize(vec3(-slope.x, 1.0, -slope.y));
    vec2 uv = (at / uTintCell + 0.5) / vec2(textureSize(uTint, 0));
    vec4 tint = texture2D(uTint, uv);
    diffuseColor.rgb *= tint.rgb;
    vGroom = vec3(tint.a, texture2D(uRunDir, uv).rg);
  }`;

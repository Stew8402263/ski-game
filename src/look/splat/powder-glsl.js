// The deep powder upgrade's part of the snow's shader ("Powder snow" and
// "Carved tracks"), put into the mountain's snow material by look/snow.js.
// Both are plain switches inside the shader (uniforms), so turning them on or
// off never makes a new one, and off, every number stays as it was.
//
// Powder: soft, broken wind ripples with a fine crust and broad mounds
// (powder-maps.js, read in place of the plain patterns), finer corduroy,
// sunlight that creeps round soft shapes, brighter crests and bluer hollows,
// a glow along ridges against the sun, and a few glints towards the sun.
// Carving: tilts the light by the slope of the snow-depth map (fx/carve/press.js).
//
// Texture reads: powder 0 more (1 more right up close, for the grain),
// carving 3, and only inside the map around the skier. On plain snow that
// makes 9, or 12 round the skier.
import { ShaderChunk } from 'three';
import { pressGlsl } from '../../fx/carve/press.js';

/** Before the snow's own fragment code. */
export const powderPars = /* glsl */ `
  uniform vec4 uPowder; // on, how far sunlight creeps round, crests and hollows, glow against the sun
  uniform vec4 uPowderShape; // slopes: mounds, corduroy; how much of the crust groomed snow keeps; grain
  uniform vec4 uPowderCord; // lines a metre, passes a metre, slope of the ridge between passes; metres a pixel at which the mounds start to fade
  uniform vec2 uPowderGlint; // brightness, share of the places that have one
  uniform vec4 uCarve; // a full groove's depth and a full berm's height (m), steepness, metres a pixel at which it starts to fade
  uniform vec3 uCarveShare; // groomed, icy, forest snow: their share of the depth
  uniform vec4 uCarveTone; // the groove's shade as a colour, and how light the berm's top is
  float snowFine; // metres a pixel
  float snowSmooth = 1.0; // 0 where a ski has pressed the snow smooth
  float snowCrest = 0.0; // -1 in a hollow, 1 on a crest
  vec2 snowPressed = vec2(0.0); // the ski tracks' slope
  vec3 snowSun = vec3(0.0); // the sunlight that gets here, shadows included
  ${pressGlsl}
  // Height above where the snow was: pressHeight in press.js.
  float pressedHeight(vec2 p) { return p.y * uCarve.y * (1.0 - p.x) - p.x * uCarve.x; }`;

/** After the snow's colours. @param {boolean} splat with the snow and rock types */
export const carveColor = (splat) => /* glsl */ `
  {
    vec2 wp = vSnowPos.xz;
    snowFine = max(length(dFdx(vSnowPos)), length(dFdy(vSnowPos)));
    if (uPressMap.w > 0.0 && uCarve.x + uCarve.y > 0.0) {
      float show = (1.0 - smoothstep(uCarve.w, uCarve.w * 3.0, snowFine)) * (1.0 - snowRock);
      if (show > 0.0 && pressInside(wp) > 0.0) {
        ${splat ? 'show *= mix(mix(mix(1.0, uCarveShare.z, splatForest), uCarveShare.y, snowIce), uCarveShare.x, splatGroomed);'
    : 'show *= mix(1.0, uCarveShare.x, clamp(vGroom.x, 0.0, 1.0));'}
        // Three points in a triangle round this one give the slope and the middle.
        float r = max(${(0.055).toFixed(3)}, snowFine * 0.6);
        vec2 p0 = pressAt(wp + vec2(0.0, r)), p1 = pressAt(wp + vec2(0.866, -0.5) * r), p2 = pressAt(wp - vec2(0.866, 0.5) * r);
        float h0 = pressedHeight(p0), h1 = pressedHeight(p1), h2 = pressedHeight(p2);
        snowPressed = vec2((h1 - h2) * 0.866, h0 - 0.5 * (h1 + h2)) * (2.0 / (3.0 * r)) * show * uCarve.z;
        vec2 here = (p0 + p1 + p2) / 3.0;
        snowSmooth = 1.0 - clamp(here.x * 1.4 + here.y * 0.5, 0.0, 1.0);
        // The bottom of the groove sees less of the sky; the berm's loose top is a touch lighter.
        float deep = here.x * min(1.0, show * 1.3), top = here.y * (1.0 - here.x) * show;
        diffuseColor.rgb *= mix(vec3(1.0), uCarveTone.rgb, deep) * (1.0 + uCarveTone.a * top);
      }
    }
  }`;

// Corduroy along the run. Its direction snaps to sixteenths of a turn, or the lines would bend into waves; where two
// directions meet, both show in a strip half a metre wide, as where a groomer has gone over its own tracks.
// (Wider, their crossing makes bands across the whole run.)
const corduroy = (/** @type {boolean} */ splat) => /* glsl */ `
      ${splat ? 'float groomed = splatGroomed, turned = splatTurn;'
    : 'float groomed = clamp(vGroom.x, 0.0, 1.0), turned = atan(vGroom.z, vGroom.y) / 0.3927;'}
      float bend = length(vec2(dFdx(turned), dFdy(turned))) / max(snowFine, 1e-4); // how fast it turns, per metre
      if (groomed > 0.0) {
        float near = floor(turned + 0.5), off = turned - near, both = smoothstep(0.5 - clamp(bend * 0.25, 0.001, 0.1), 0.5, abs(off)) * 0.5;
        float a0 = near * 0.3927, a1 = (near + sign(off)) * 0.3927;
        vec2 over = vec2(-sin(a0), cos(a0)), other = vec2(-sin(a1), cos(a1));
        float show = uPowderShape.y * (1.0 - smoothstep(0.14, 0.36, snowFine * uPowderCord.x));
        vec2 cord = (over * cos(dot(wp, over) * uPowderCord.x * 6.2832) * (1.0 - both)
          + other * cos(dot(wp, other) * uPowderCord.x * 6.2832) * both) * show;
        // Crumbs of the crust break up the lines a little.
        cord *= 0.75 + 0.5 * a.b;
        // A low, soft ridge of loose snow where two passes meet.
        float pass = dot(wp, over) * uPowderCord.y, seam = fract(pass + 0.5) - 0.5, wide = 0.03 + snowFine * uPowderCord.y;
        cord -= over * (seam / wide * exp(1.0 - seam * seam / (wide * wide)) * uPowderCord.z * (0.03 / wide) * (1.0 - 2.0 * both));
        slope += groomed * cord;
      }`;

/** In the relief, once \`slope\` is known: takes its place while powder is on, and adds the ski tracks. @param {boolean} splat */
export const powderSlope = (splat) => /* glsl */ `
    if (uPowder.x > 0.5) {
      // Some parts are rippled by the wind and some nearly smooth, over tens of metres.
      ${splat ? `float open = splatPowder, wild = smoothstep(-0.32, 0.3, splatCloud), ice = snowIce, trees = splatForest;
      vec2 mounds = (splatMid.rg - 0.5) * 2.0;`
    : `float open = 1.0 - clamp(vGroom.x, 0.0, 1.0), wild = 0.6, ice = 0.0, trees = 0.0;
      vec2 mounds = vec2(0.0);`}
      // Mounds and bumps go smooth with distance: seen many at a time, their repeats would show as hatching on the hillsides.
      float shapes = 1.0 - smoothstep(uPowderCord.w, uPowderCord.w * 3.5, snowFine);
      slope = rip * uRipple * (open * (0.25 + 0.9 * wild) * (1.0 - 0.5 * trees) + ice * 0.3)
        + str * uStreaks * (open * (1.25 - 0.5 * wild) + ice * 0.7 + (1.0 - open - ice) * uPowderShape.z)
        + (bump * uBumps + mounds * uPowderShape.x * open) * shapes;
      if (uPowderShape.w > 0.0 && snowFine < 0.03) {
        // Grains, seen only right up close.
        vec2 at = wp.yx / (uTile * 0.061);
        vec2 grain = textureGrad(uRelief, at, dFdx(vSnowPos).zx / (uTile * 0.061), dFdy(vSnowPos).zx / (uTile * 0.061)).ab - 0.5;
        slope += grain * uPowderShape.w * clamp(1.8 - snowFine * 60.0, 0.0, 1.0);
      }
      ${corduroy(splat)}
      slope *= mix(1.0, snowSmooth, 0.92);
      ${splat ? '' : 'slope = mix(slope, str * uStreaks * uRockRough * 0.4, snowRock);'}
    } else slope *= mix(1.0, snowSmooth, 0.92);
    slope += snowPressed;`;

/** After the relief's normal \`n\` (world directions) is known: how much this is a crest or a hollow, from how the normal turns. */
export const powderCrest = /* glsl */ `
    if (uPowder.x > 0.5) {
      vec3 px = dFdx(vSnowPos), py = dFdy(vSnowPos);
      float bend = dot(dFdx(n), px) / max(dot(px, px), 1e-8) + dot(dFdy(n), py) / max(dot(py, py), 1e-8);
      snowCrest = bend / (abs(bend) + 6.0) * (1.0 - snowRock) * (1.0 - smoothstep(0.08, 0.3, snowFine));
    }`;

const HARD = 'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );';
/** Three.js's own light sum for matt things, with sunlight creeping a little past the edge of the light: bright sides stay as they were, and cast shadows stay dark. */
export const softLight = ShaderChunk.lights_lambert_pars_fragment.replace(HARD, /* glsl */ `
  float toSun = dot( geometryNormal, directLight.direction ), dotNL = saturate( toSun );
  if (uPowder.x > 0.5) {
    float soft = uPowder.y;
    if (abs(toSun) < soft) dotNL = (toSun + soft) * (toSun + soft) / (4.0 * soft);
    snowSun = directLight.color;
  }`);

/** After the light. @param {boolean} splat */
export const powderShine = (splat) => /* glsl */ `
  #if NUM_DIR_LIGHTS > 0
  if (uPowder.x > 0.5) {
    vec3 toEye = normalize(vViewPosition), toSun = directionalLights[0].direction;
    vec3 flatN = normalize((viewMatrix * vec4(vSnowN, 0.0)).xyz);
    outgoingLight *= 1.0 + uPowder.z * snowCrest;
    // Sun shining through the edge of a ridge or a berm, seen against the light.
    float against = max(dot(-toEye, toSun), 0.0), edge = 1.0 - clamp(dot(normal, toEye), 0.0, 1.0);
    outgoingLight += snowSun * diffuseColor.rgb * (uPowder.w * against * against * edge * edge * edge * (1.0 - snowRock));
    // Glints: a few tiny stars, near you and towards the sun.
    float glints = uPowderGlint.x * clamp(1.7 - snowFine * 22.0, 0.0, 1.0) * smoothstep(0.86, 0.985, dot(flatN, normalize(toSun + toEye)))
      * snowSmooth * (1.0 - snowRock)${splat ? ' * (1.0 - 0.7 * splatForest)' : ''};
    if (glints > 0.0) {
      vec2 p = vSnowPos.xz * 1.7, cell = floor(p);
      vec3 r = fract(sin(vec3(dot(cell, vec2(12.99, 78.23)), dot(cell, vec2(39.35, 11.14)), dot(cell, vec2(73.16, 52.24)))) * 4375.85);
      if (r.x < uPowderGlint.y) {
        float flash = smoothstep(0.55, 1.0, sin((r.z + dot(toEye, vec3(3.1, 2.3, 1.7))) * 12.566));
        float size = max(0.045, snowFine * 2.6) * 1.7;
        vec2 d = abs(p - cell - 0.2 - 0.6 * r.yz) / size;
        outgoingLight += snowSun * glints * flash * smoothstep(1.0, 0.0, d.x + d.y + 9.0 * d.x * d.y);
      }
    }
  }
  #endif`;

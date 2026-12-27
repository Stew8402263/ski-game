// The snow and rock types' shader, put into the mountain's snow material by
// look/snow.js in place of its own rock and corduroy. The same code draws the
// clipmap's rings, the old chunks and the jumps, and looks everything up by
// place on the map, so they all match.
//
// Texture reads on plain snow: 2 for where the types lie, 3 for their
// patterns and 3 for the snow's relief (and 1 slope on the rings): 9, where
// the plain look takes 10. Under trees there's 1 more, and rock adds 2 to 6, only where there is some.
import { TEXEL } from '../../world/clipmap/heights.js';

/** Before the snow's own fragment code. @param {boolean} rings the clipmap's version */
export const splatPars = (rings) => /* glsl */ `
  uniform sampler2D uSplatSnow; // groomed, powder depth, icy, forest floor
  uniform sampler2D uSplatGround; // rock, the run's direction, ridge or hollow
  uniform sampler2D uRockLayer, uSnowLayer; // see layers.js
  uniform vec4 uSplatMap; // the map's corner, then 1 / its size
  uniform vec3 uGroomedColor, uPowderColor, uIceColor, uForestColor, uNeedleColor, uSplatRock, uJumpColor;
  uniform vec4 uTiles, uRipples;
  uniform vec3 uRockShape, uPasses;
  uniform vec2 uShine;
  uniform float uPillows, uCordBoost, uPatches;
  float snowIce = 0.0; // 0..1, how icy: ready before the light is worked out
  float splatPillow, splatGroomed, splatForest, splatPowder, splatFine, splatPass; // splatFine: metres per pixel
  float splatCloud, splatTurn; // for the powder (powder-glsl.js): the big, soft patches, and the run's direction in sixteenths of a turn
  vec4 splatMid; // the pillows' pattern here
  vec2 splatOver; // across the groomer's lines
  vec3 splatRockSlope = vec3(0.0);
  const mat2 SPLAT_TURN = mat2(0.799, 0.602, -0.602, 0.799);
  const mat2 SPLAT_WIND = mat2(0.883, 0.469, -0.469, 0.883); // as the fine wind streaks in look/snow.js
  ${rings ? '' : 'float splatJump = 0.0;'}
  // Smoothly from 0 to 1 as v passes a half, no sharper than the pixels.
  float splatCut(float v, float soft) { return smoothstep(0.5 - soft, 0.5 + soft, v); }`;

/** Rock: three flat views of one pattern, each from the side the ground faces most, and only where there's rock. */
const rockGlsl = /* glsl */ `
    float rocky = ground.r;
    if (rocky > 0.08) { // under this none can show
      vec3 dx = dFdxPos, dy = dFdyPos, face = pow(abs(vSnowN), vec3(6.0));
      // Leaves out the views that would hardly show, without a jump where one comes in.
      face = max(face / (face.x + face.y + face.z) - 0.08, 0.0);
      face /= face.x + face.y + face.z;
      vec4 near = vec4(0.0); // sticks out, slopes, shade
      vec2 far = vec2(0.0); // the same pattern, bigger: sticks out, shade
      vec3 tilt = vec3(0.0), at = vSnowPos;
      if (face.x > 0.0) {
        vec4 t = textureGrad(uRockLayer, at.zy * uTiles.x, dx.zy * uTiles.x, dy.zy * uTiles.x);
        near += t * face.x; tilt.zy += (t.gb - 0.5) * face.x;
        far += textureGrad(uRockLayer, at.zy * uTiles.y + 0.37, dx.zy * uTiles.y, dy.zy * uTiles.y).ra * face.x;
      }
      if (face.z > 0.0) {
        vec4 t = textureGrad(uRockLayer, at.xy * uTiles.x + 0.5, dx.xy * uTiles.x, dy.xy * uTiles.x);
        near += t * face.z; tilt.xy += (t.gb - 0.5) * face.z;
        far += textureGrad(uRockLayer, at.xy * uTiles.y + 0.11, dx.xy * uTiles.y, dy.xy * uTiles.y).ra * face.z;
      }
      if (face.y > 0.0) {
        vec4 t = textureGrad(uRockLayer, at.xz * uTiles.x, dx.xz * uTiles.x, dy.xz * uTiles.x);
        near += t * face.y; tilt.xz += (t.gb - 0.5) * face.y;
        far += textureGrad(uRockLayer, at.xz * uTiles.y + 0.63, dx.xz * uTiles.y, dy.xz * uTiles.y).ra * face.y;
      }
      // Rock breaks through where it sticks out more than the snow is deep. The slabs shape the edge close up, the big shapes from far away.
      float out1 = rocky * 1.12 - 0.06 + ((near.r - 0.5) * 0.55 + (far.x - 0.5) * 0.7) * uRockShape.x * smoothstep(0.0, 0.15, rocky);
      float soft = 0.025 + min(0.3, splatFine * 0.12);
      snowRock = splatCut(out1, soft);
      ${/* the last few cm by the snow are in its shade */''}
      float shade = 1.0 + ((near.a - 0.5) * 1.1 + (far.y - 0.5) * 0.9) * uRockShape.y;
      shade *= mix(0.72, 1.0, smoothstep(0.5, 0.62 + soft, out1));
      splatRockSlope = tilt * 2.0 * uRockShape.z;
      col = mix(col, uSplatRock * shade, snowRock);
      float bare = 1.0 - snowRock;
      snowIce *= bare; splatPowder *= bare; splatGroomed *= bare;
    }`;

/** The colours: instead of the plain look's rock, after the snow's own colour. @param {boolean} rings */
export const splatColor = (rings) => /* glsl */ `
  {
    vec3 dFdxPos = dFdx(vSnowPos), dFdyPos = dFdy(vSnowPos);
    splatFine = max(length(dFdxPos), length(dFdyPos));
    vec2 wp = vSnowPos.xz;
    ${rings ? /* glsl */ `
    vec2 here = wp - uMap.xy, at = twinOf(here);
    vec2 slope = slopeAt(here, texture2D(uSlopes, (at / ${TEXEL.toFixed(1)} + 0.5) / vec2(textureSize(uSlopes, 0))).rg);
    vSnowN = normalize(vec3(-slope.x, 1.0, -slope.y));`
    : /* glsl */ `
    vec2 at = wp - uSplatMap.xy;
    // A jump's own mesh is tinted blue: it's packed smooth, whatever lies round it, and must stand out from afar.
    splatJump = clamp((vColor.b - vColor.r) * 7.5, 0.0, 1.0);
    diffuseColor.rgb = diffuse * mix(vec3(1.0), uJumpColor, splatJump);`}
    vec2 uv = (at + 1.0) * uSplatMap.zw;
    vec4 snow = texture2D(uSplatSnow, uv), ground = texture2D(uSplatGround, uv);
    splatMid = texture2D(uSnowLayer, wp * uTiles.z);
    float cloud = texture2D(uSnowLayer, (SPLAT_TURN * wp) * uTiles.w).b - 0.5; // big, soft patches
    // The same patches drawn out along the wind: loose snow blown in streaks over the ice.
    float drift = texture2D(uSnowLayer, (SPLAT_WIND * wp) * vec2(0.29, 1.27) * uTiles.z).b - 0.5;
    drift *= clamp(1.25 - splatFine * 2.5, 0.0, 1.0); // from afar they'd only show as hatching
    float ragged = splatMid.b - 0.5, soft = 0.05 + min(0.35, splatFine * 0.1);

    splatGroomed = splatCut(snow.r + ragged * 0.07, 0.03 + min(0.3, splatFine * 0.1));
    snowIce = splatCut(snow.b + drift * 0.55 + ragged * 0.12 + cloud * 0.15, soft + 0.03) * (1.0 - splatGroomed);
    splatForest = clamp(snow.a * 1.15 + ragged * 0.5 * snow.a, 0.0, 1.0) * (1.0 - 0.7 * splatGroomed);
    snowIce *= 1.0 - splatForest;
    ${rings ? '' : 'splatGroomed *= 1.0 - splatJump; snowIce *= 1.0 - splatJump; splatForest *= 1.0 - splatJump;'}
    splatPowder = clamp(1.0 - splatGroomed - snowIce, 0.0, 1.0);
    // Higher in some places than others, and gone from afar, so their repeats don't show.
    splatPillow = uPillows * (0.6 + 0.8 * snow.g) * (1.0 + cloud) * clamp(1.4 - splatFine * 4.0, 0.0, 1.0);

    // The groomer's direction snaps to sixteenths of a turn, so a bend is made of straight passes that meet at a seam.
    vec2 run = ground.gb * 2.0 - 1.0;
    splatTurn = atan(run.y, run.x) / 0.3927;
    splatCloud = cloud;
    float a0 = floor(splatTurn + 0.5) * 0.3927;
    splatOver = vec2(-sin(a0), cos(a0));
    splatPass = dot(wp, splatOver) * uPasses.x;
    float tone = abs(fract(splatPass * 0.5) * 2.0 - 1.0) - 0.5; // over 0 on every second pass
    float edge = 0.02 + splatFine * uPasses.x;
    vec3 col = uPowderColor * (1.0 + cloud * uPatches);
    col = mix(col, uIceColor * (1.0 + (ragged * 0.6 + cloud) * uPatches), snowIce);
    col = mix(col, uGroomedColor * (1.0 + smoothstep(-edge, edge, tone) * uPasses.y - uPasses.y * 0.5), splatGroomed);
    // Under the trees: greyer snow with needles and bark on it.
    col = mix(col, uForestColor, splatForest * 0.8);
    float litter = smoothstep(0.25, 0.8, splatForest);
    if (litter > 0.0) {
      vec2 fine = wp.yx * uTiles.z * 3.3;
      float bits = textureGrad(uSnowLayer, fine, dFdxPos.zx * uTiles.z * 3.3, dFdyPos.zx * uTiles.z * 3.3).a;
      col = mix(col, uNeedleColor, min(bits, 0.7) * litter * (0.3 + 0.7 * splatMid.b));
    }
    ${rockGlsl}
    diffuseColor.rgb *= col;
  }`;

/**
 * The relief: takes the snow's \`rip\`, \`str\` and \`bump\` slopes (look/snow.js) and leaves \`slope\` and \`tilted\`.
 * @param {string} deep what to do to the finished \`slope\` (powder-glsl.js)
 */
export const splatRelief = (deep) => /* glsl */ `
    vec2 slope = rip * uRipple * dot(vec3(splatPowder, snowIce, splatGroomed * 0.3), vec3(mix(uRipples.x, uRipples.z, splatForest), uRipples.y, 1.0))
      + str * uStreaks * (1.0 + (uRipples.w - 1.0) * snowIce) * (1.0 - 0.7 * splatGroomed)
      + bump * uBumps * (1.0 - 0.3 * splatGroomed)
      + (splatMid.rg - 0.5) * 2.0 * splatPillow * splatPowder;
    if (splatGroomed > 0.0) {
      float across = dot(wp, splatOver) / uCordSpacing;
      float cord = uCord * uCordBoost * clamp(1.6 - splatFine / uCordSpacing * 3.0, 0.0, 1.0) * sin(across * 6.2832);
      // A low ridge of loose snow where two passes meet.
      float seam = fract(splatPass + 0.5) - 0.5, wide = 0.035 + splatFine * uPasses.x;
      cord -= seam / wide * exp(1.0 - seam * seam / (wide * wide)) * uPasses.z / 0.18 * (0.035 / wide);
      slope += splatGroomed * splatOver * cord;
    }
    ${deep}
    vec3 tilted = vSnowN / max(vSnowN.y, 0.2) - vec3(slope.x, 0.0, slope.y);
    tilted = mix(tilted, vSnowN - splatRockSlope, snowRock);`;

/** After the light: the sun glinting off ice, and twinkles in the powder close by. */
export const splatShine = /* glsl */ `
  #if NUM_DIR_LIGHTS > 0
  {
    vec3 toEye = normalize(vViewPosition), sun = directionalLights[0].direction;
    // The sun's light here, shadows included.
    float lit = dot(reflectedLight.directDiffuse, vec3(0.333));
    if (snowIce > 0.0) {
      // Smooth out the tiny streaks, or the glint would sparkle.
      vec3 n = normalize(normal + 2.0 * vec3(viewMatrix * vec4(vSnowN, 0.0)));
      float g = max(dot(n, normalize(sun + toEye)), 0.0);
      outgoingLight += lit * uShine.x * snowIce * (pow(g, 24.0) * 0.5 + pow(g, 140.0)) * directionalLights[0].color;
    }
    float close = splatPowder * (1.0 - splatForest) * clamp(1.6 - splatFine * 16.0, 0.0, 1.0);
    if (close > 0.0 && uShine.y > 0.0) {
      vec2 p = vSnowPos.xz * 3.0, cell = floor(p);
      vec3 r = fract(sin(vec3(dot(cell, vec2(12.99, 78.23)), dot(cell, vec2(39.35, 11.14)), dot(cell, vec2(73.16, 52.24)))) * 4375.85);
      // Each grain flashes when it's seen from the right side.
      float flash = smoothstep(0.9, 1.0, sin((r.z + dot(toEye, vec3(3.1, 2.3, 1.7))) * 6.2832 * 2.0));
      float size = max(0.045, splatFine * 1.8) * 1.5;
      outgoingLight += lit * uShine.y * close * flash * smoothstep(size, size * 0.4, length(p - cell - 0.25 - 0.5 * r.xy)) * step(0.6, r.x);
    }
  }
  #endif`;

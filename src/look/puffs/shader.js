// Draws every puff and streak in one go. A puff is a flat square that always
// faces the camera, lit as if it were a lumpy ball (atlas.js), by the same
// sun, sky and shadows as everything else in the scene, so it follows
// whatever the light does. A streak is a long, thin, soft line on the snow. A
// shadow is a soft patch lying on the snow, in the colour the snow has in
// shade: far softer than the sun's shadow map could draw it.
import * as THREE from 'three';
import { puffAtlas } from './atlas.js';

/** What each copy of the square is (aLook.w). */
export const PUFF = 0, STREAK = 1, SHADOW = 2;

const vertexShader = /* glsl */ `
  #include <common>
  #include <shadowmap_pars_vertex>
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0 && defined(SHADOWMAP_TYPE_PCF)
    uniform highp sampler2DShadow directionalShadowMap[NUM_DIR_LIGHT_SHADOWS];
  #endif
  // aPos = middle, and metres across; aLook = turned by, which ball, how solid, what it is;
  // aDir = a streak's direction, or the snow under the middle: its height, and its slope along x and z.
  attribute vec4 aPos; attribute vec4 aLook; attribute vec3 aDir;
  uniform vec3 uSkier, uToSun; uniform float uStreakWidth, uInShade;
  varying vec2 vAt; varying vec2 vUv; varying vec2 vTurn; varying vec4 vInfo; // vInfo: how solid, what it is, sunlight that gets here, height above the snow (× size)
  void main() {
    vAt = position.xy * 2.0;
    float c = cos(aLook.x), s = sin(aLook.x);
    vTurn = vec2(c, s);
    vUv = (vec2(mod(aLook.y, 2.0), floor(aLook.y * 0.5)) + position.xy * 0.98 + 0.5) * 0.5;
    bool streak = aLook.w == 1.0, shadow = aLook.w == 2.0;
    float across = aPos.w, solid = aLook.z, above = 1.0;
    vec4 p = viewMatrix * vec4(aPos.xyz, 1.0);
    vec3 toEye = cameraPosition - aPos.xyz;
    if (streak) {
      vec3 side = normalize(cross(aDir, toEye));
      p = viewMatrix * vec4(aPos.xyz + aDir * position.x * across + side * position.y * uStreakWidth * aLook.x, 1.0);
    } else if (shadow) {
      // Lies on the snow, drawn out away from the sun; moved a little towards the camera so the snow doesn't cut into it.
      vec2 away = -normalize(uToSun.xz), o = away * position.x * across * clamp(0.75 / uToSun.y, 1.0, 2.2) + vec2(-away.y, away.x) * position.y * across;
      vec3 w = vec3(aPos.x + o.x, aPos.y + o.x * aDir.y + o.y * aDir.z, aPos.z + o.y);
      p = viewMatrix * vec4(w, 1.0);
      p.xyz *= 1.0 - (0.5 + 0.008 * length(p.xyz)) / length(p.xyz);
    } else {
      p.xy += mat2(c, s, -s, c) * position.xy * across;
      // Thins out where it dips into the snow, so the square's edge never shows.
      vec3 o = (p.xyz - (viewMatrix * vec4(aPos.xyz, 1.0)).xyz) * mat3(viewMatrix);
      above = (aPos.y + o.y - aDir.x - o.x * aDir.y - o.z * aDir.z) / across;
      // Never in the way: puffs between the camera and the skier, or right in front of the camera, thin out.
      vec3 line = uSkier - cameraPosition;
      float along = clamp(dot(aPos.xyz - cameraPosition, line) / dot(line, line), 0.0, 1.0);
      float off = distance(aPos.xyz, cameraPosition + line * along);
      if (along < 0.985) solid *= mix(0.12, 1.0, smoothstep(0.35, 1.15, off / (0.5 * across + 0.45)));
      solid *= smoothstep(0.3, 0.75, length(toEye) / length(line));
    }
    float sun = 1.0;
    #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0 && defined(SHADOWMAP_TYPE_PCF)
      // Whether the sun gets here, asked for the whole puff at once, a little towards the sun so it isn't in its own shadow.
      vec4 at = directionalShadowMatrix[0] * vec4(aPos.xyz + uToSun * (shadow ? 0.15 : across * 0.55 + 0.1), 1.0);
      vec3 q = at.xyz / at.w;
      if (!streak && q.x > 0.01 && q.x < 0.99 && q.y > 0.01 && q.y < 0.99 && q.z < 1.0) {
        vec2 o = 5.0 / directionalLightShadows[0].shadowMapSize;
        sun = 0.25 * (texture(directionalShadowMap[0], q + vec3(o.x, o.y * 0.4, 0.0)) + texture(directionalShadowMap[0], q + vec3(-o.y * 0.4, o.y, 0.0))
          + texture(directionalShadowMap[0], q + vec3(-o.x, -o.y * 0.4, 0.0)) + texture(directionalShadowMap[0], q + vec3(o.x * 0.4, -o.y, 0.0)));
        sun = mix(1.0, sun, directionalLightShadows[0].shadowIntensity);
        // Spray stands up into the light around a tree's thin shadow, so it never goes as dark and blue as the snow in it.
        if (!shadow) sun = mix(uInShade, 1.0, sun);
      }
    #endif
    // Where the slope itself turns away from the sun, less of it gets to the spray too.
    if (!streak) sun *= mix(0.3, 1.0, smoothstep(-0.05, 0.35, dot(normalize(vec3(-aDir.y, 1.0, -aDir.z)), uToSun)));
    vInfo = vec4(solid, aLook.w, sun, above);
    gl_Position = solid < 0.01 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * p;
  }`;

const fragmentShader = /* glsl */ `
  #include <common>
  #include <lights_pars_begin>
  uniform sampler2D uShape; uniform vec3 uColor; uniform float uCreases, uWrap, uThrough, uBright;
  varying vec2 vAt; varying vec2 vUv; varying vec2 vTurn; varying vec4 vInfo;
  uniform vec3 uSnow; uniform float uLevel, uTop;
  void main() {
    vec3 n; float a, deep = 0.0;
    bool flat_ = vInfo.y > 0.5;
    if (vInfo.y > 1.5) {
      float d = 1.0 - min(1.0, dot(vAt, vAt));
      a = d * d * vInfo.x * vInfo.z;
      n = vec3(0.0);
    } else if (flat_) {
      // Streak: brightest along its middle, fading at both ends. Lit like something facing the sun.
      a = (1.0 - vAt.x * vAt.x) * (1.0 - vAt.y * vAt.y) * vInfo.x;
      n = vec3(0.0);
    } else {
      vec4 t = texture2D(uShape, vUv);
      a = t.a * vInfo.x * smoothstep(-0.05, 0.22, vInfo.w);
      vec2 f = t.rg * 2.0 - 1.0;
      n = vec3(mat2(vTurn.x, vTurn.y, -vTurn.y, vTurn.x) * f, sqrt(max(0.05, 1.0 - dot(f, f))));
      deep = t.b;
    }
    if (a < 0.012) discard;
    vec3 light = ambientLightColor;
    vec3 look = flat_ ? normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz) : normalize(n);
    #if NUM_DIR_LIGHTS > 0
      float facing = vInfo.y > 1.5 ? 0.0 : flat_ ? 0.9 : uThrough + (1.0 - uThrough) * max(0.0, (dot(look, directionalLights[0].direction) + uWrap) / (1.0 + uWrap));
      light += directionalLights[0].color * facing * vInfo.z;
    #endif
    #if NUM_HEMI_LIGHTS > 0
      light += getHemisphereLightIrradiance(hemisphereLights[0], look);
    #endif
    #if defined(USE_LIGHT_PROBES)
      light += getLightProbeIrradiance(lightProbe, look);
    #endif
    vec3 c = (vInfo.y > 1.5 ? uSnow : uColor * uBright) * light * RECIPROCAL_PI * (1.0 - uCreases * deep);
    // Lighter than the snow, but only so much: eases off towards a few times the brightness of sunny snow, never on to pure white.
    float y = dot(c, vec3(0.2126, 0.7152, 0.0722)) / uLevel;
    if (y > 1.0) c *= (1.0 + (uTop - 1.0) * (1.0 - exp((1.0 - y) / (uTop - 1.0)))) / y;
    gl_FragColor = vec4(c, a);
    #include <colorspace_fragment>
  }`;

/** The puffs' material, lit by the scene. */
export function puffMaterial() {
  return new THREE.ShaderMaterial({
    vertexShader, fragmentShader, lights: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights),
      uShape: { value: puffAtlas() }, uColor: { value: new THREE.Color() }, uCreases: { value: 0 }, uWrap: { value: 0 }, uThrough: { value: 0 }, uInShade: { value: 0 }, uBright: { value: 1 }, uSnow: { value: new THREE.Color() }, uLevel: { value: 1 }, uTop: { value: 2 },
      uSkier: { value: new THREE.Vector3() }, uToSun: { value: new THREE.Vector3(0, 1, 0) }, uStreakWidth: { value: 0.1 },
    },
  });
}

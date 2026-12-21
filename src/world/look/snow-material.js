// The snow surface: a ground material that adds fine grain, corduroy lines
// down the fall line on groomed runs, wind ripples off-piste and faint old
// ski tracks, all from one small texture drawn in code at start-up. The
// lines fade out where they'd be too fine to draw, so they never shimmer.
import * as THREE from 'three';

/** Metres covered by one copy of the snow texture. */
const TILE = 36;
const SIZE = 512;

/** Repeating value noise on a lattice of `cells` × `cells`. @param {number} cells @param {number} seed */
function noiseGrid(cells, seed) {
  const lat = new Float32Array(cells * cells);
  let s = seed;
  for (let i = 0; i < lat.length; i++) lat[i] = ((s = (s * 16807) % 2147483647) / 2147483647);
  /** @param {number} x 0..1 @param {number} y 0..1 */
  return (x, y) => {
    const fx = x * cells, fy = y * cells;
    const x0 = Math.floor(fx), y0 = Math.floor(fy);
    const tx = fx - x0, ty = fy - y0;
    const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
    const at = (/** @type {number} */ i, /** @type {number} */ j) => lat[(((j % cells) + cells) % cells) * cells + (((i % cells) + cells) % cells)];
    const a = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * sx;
    const b = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * sx;
    return a + (b - a) * sy;
  };
}

/**
 * Red: grain. Green: old ski tracks. Blue: soft ripples. Repeats seamlessly.
 * @returns {THREE.Texture}
 */
function snowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  const g = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'));
  // Old tracks: pairs of wavy grooves winding down the tile, drawn first in green.
  g.fillStyle = '#000';
  g.fillRect(0, 0, SIZE, SIZE);
  g.strokeStyle = 'rgb(0,255,0)';
  g.lineCap = 'round';
  let s = 7;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let t = 0; t < 5; t++) {
    const x0 = r() * SIZE, amp = 20 + r() * 50, waves = 1 + Math.floor(r() * 3), phase = r() * 6.28;
    const gap = 3 + r() * 2;
    g.lineWidth = 1.6 + r() * 1.2;
    g.globalAlpha = 0.5 + r() * 0.5;
    for (const side of [-gap, gap]) {
      for (const wrap of [-SIZE, 0, SIZE]) {
        g.beginPath();
        for (let y = 0; y <= SIZE; y += 4) {
          const x = x0 + wrap + side + amp * Math.sin((y / SIZE) * Math.PI * 2 * waves + phase);
          if (y === 0) g.moveTo(x, y); else g.lineTo(x, y);
        }
        g.stroke();
      }
    }
  }
  g.globalAlpha = 1;
  const img = g.getImageData(0, 0, SIZE, SIZE);
  const fine = noiseGrid(128, 3), mid = noiseGrid(24, 5), soft = noiseGrid(8, 11);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const u = x / SIZE, v = y / SIZE, k = (y * SIZE + x) * 4;
      img.data[k] = 255 * (0.6 * fine(u, v) + 0.4 * mid(u, v));
      img.data[k + 2] = 255 * soft(u, v);
      img.data[k + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * A ground material with vertex colours and the snow surface detail. Meshes
 * may carry a `groom` attribute (1 = groomed run, 0 = off-piste).
 * @param {typeof import('../../config/tuning.js').tuning} tuning read live each frame
 */
export function createSnowMaterial(tuning) {
  const L = tuning.look;
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const uniforms = {
    snowTex: { value: snowTexture() },
    uGrain: { value: 0 }, uCord: { value: 0 }, uSpacing: { value: 1 }, uRip: { value: 0 }, uTracks: { value: 0 },
  };
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float groom;
        varying float vGroom; varying vec3 vWPos; varying vec3 vWN;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vWN = normalize(mat3(modelMatrix) * objectNormal);
        vGroom = groom;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D snowTex;
        uniform float uGrain, uCord, uSpacing, uRip, uTracks;
        varying float vGroom; varying vec3 vWPos; varying vec3 vWN;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          vec2 wp = vWPos.xz;
          float coarse = texture2D(snowTex, wp / ${TILE.toFixed(1)}).r;
          float grain = texture2D(snowTex, wp / ${(TILE * 0.11).toFixed(3)}).r;
          float rip = texture2D(snowTex, vec2(wp.x * 0.35 + wp.y * 0.1, wp.y * 1.6) / ${(TILE * 0.9).toFixed(1)}).b;
          float trk = texture2D(snowTex, wp / ${TILE.toFixed(1)} + vec2(0.37, 0.11)).g;
          // Corduroy runs down the fall line. Its direction snaps to eighths
          // of a turn so the lines stay straight, cross-hatching briefly
          // where the slope turns from one eighth to the next.
          vec2 fall = vWN.xz;
          float sector = atan(fall.y, fall.x) / 0.7854;
          float a0 = floor(sector) * 0.7854, a1 = a0 + 0.7854;
          float wgt = smoothstep(0.3, 0.7, fract(sector));
          float x0 = dot(wp, vec2(-sin(a0), cos(a0))) / uSpacing;
          float x1 = dot(wp, vec2(-sin(a1), cos(a1))) / uSpacing;
          float fade = clamp(1.6 - fwidth(x0) * 3.0, 0.0, 1.0) * smoothstep(0.03, 0.12, length(fall));
          float cord = mix(0.5 + 0.5 * sin(x0 * 6.2832), 0.5 + 0.5 * sin(x1 * 6.2832), wgt) * fade;
          float shade = 1.0 - uGrain * ((grain - 0.5) * 2.0 + (coarse - 0.5))
            - uCord * vGroom * cord
            - uRip * (1.0 - vGroom) * (rip - 0.5) * 2.0;
          diffuseColor.rgb *= shade;
          diffuseColor.rgb *= mix(vec3(1.0), vec3(0.78, 0.84, 1.0), trk * uTracks * (1.0 - 0.5 * vGroom));
        }`);
  };
  return {
    material: mat,
    /** Reads the snow numbers from tuning (cheap; call each frame). */
    update() {
      uniforms.uGrain.value = L.grain;
      uniforms.uCord.value = L.corduroy;
      uniforms.uSpacing.value = Math.max(0.05, L.corduroySpacing);
      uniforms.uRip.value = L.ripples;
      uniforms.uTracks.value = L.oldTracks;
    },
  };
}

// "GMA colours": moves the physical sky's light and picture to Grand Mountain
// Adventure's muted, dusky palette (LOOK.md has the measured colours). It
// never changes a saved slider: it hands the sky, the light from the sky and
// the grade a stand-in for the tuning, whose numbers come from the gma…
// groups (config/tuning-snowlook.js) while the switch is on. The plain sky
// ("Real sky and haze" off) has GMA's colours already, so it's left alone.
//
// Three colours do the work: the sunlight's and the shade's (`sunTint`,
// `skyTint`), solved so that sunlit and shaded snow come out as GMA's, and the
// sky's own (`airTint`), because GMA's sky is a grey-green its blue shade
// could never come from. The last one is only seen, it lights nothing.
import * as THREE from 'three';

/** @typedef {typeof import('../../config/tuning.js').tuning} Tuning */
/** @typedef {import('../../core/graphics.js').Graphics} Graphics */

export const GMA_GROUPS = /** @type {const} */ ({ morning: 'gmaMorning', midday: 'gmaMidday', golden: 'gmaGolden' });
/** @type {Record<keyof typeof GMA_GROUPS, 'iblMorning' | 'iblMidday' | 'iblGolden'>} */
const IBL = { morning: 'iblMorning', midday: 'iblMidday', golden: 'iblGolden' };

/** The settings in use, or null while GMA's colours are off or don't apply. @param {Tuning} tuning @param {Graphics} graphics */
export const gmaNow = (tuning, graphics) => (graphics.gma && graphics.sky ? tuning[GMA_GROUPS[graphics.skyPreset]] : null);

/** The tuning as the light from the sky should see it. @param {Tuning} tuning @param {Graphics} graphics @returns {Tuning} */
export function iblWithGma(tuning, graphics) {
  /** @type {PropertyDescriptorMap} */ const groups = {};
  const on = () => gmaNow(tuning, graphics) !== null;
  groups.ibl = { value: Object.create(tuning.ibl, {
    skierLight: { enumerable: true, get: () => (on() ? tuning.gma.skierLight : tuning.ibl.skierLight) },
  }) };
  for (const preset of /** @type {const} */ (['morning', 'midday', 'golden'])) {
    const P = tuning[IBL[preset]], G = tuning[GMA_GROUPS[preset]];
    const pick = (/** @type {() => number} */ gma, /** @type {() => number} */ plain) => ({ enumerable: true, get: () => (on() ? gma() : plain()) });
    groups[IBL[preset]] = { value: Object.create(P, {
      sunTint: pick(() => G.sunTint, () => P.sunTint),
      skyTint: pick(() => G.skyTint, () => 0xffffff),
      lean: pick(() => G.lean, () => P.lean),
      exposure: pick(() => 1, () => P.exposure),
      snowContrast: pick(() => G.snowContrast, () => P.snowContrast),
    }) };
  }
  return Object.create(tuning, groups);
}

/**
 * Colours the sky and haze you see, without touching the light. Call `clear`
 * once the atmosphere is up to date and before anything takes light from it,
 * then `tint` before drawing.
 * @param {import('../atmosphere/index.js').Atmosphere} air
 * @param {Tuning} tuning @param {Graphics} graphics
 */
export function createAirTint(air, tuning, graphics) {
  const u = air.uniforms, seen = [u.uAirGain.value, u.uAirGlow.value, u.uAirBlue.value];
  const own = seen.map((v) => v.clone()), color = new THREE.Color();
  let version = -1, tinted = false;
  return {
    clear() {
      if (air.version !== version) { version = air.version; seen.forEach((v, i) => own[i].copy(v)); } // just worked out afresh
      else if (tinted) seen.forEach((v, i) => v.copy(own[i]));
      tinted = false;
    },
    tint() {
      const G = gmaNow(tuning, graphics);
      if (!G) return;
      color.setHex(G.airTint);
      for (const v of seen) { v.x *= color.r * G.airLight; v.y *= color.g * G.airLight; v.z *= color.b * G.airLight; }
      // The colour the haze leans to: GMA's haze is one flat grey-green, whichever way you look.
      color.setHex(G.hazeColor);
      u.uAirBlue.value.set(color.r, color.g, color.b);
      tinted = true;
    },
  };
}

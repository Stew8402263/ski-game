// Colours of the things built from simple parts (buildings, the gondola, the
// park) and of the snow and rock on the piste map. The light, snow, trees and
// skier have theirs in the tuning panel's Look section (config/tuning-look.js).
// All original.
import * as THREE from 'three';

export const palette = {
  // Snow
  groomed: 0xfbf8ff,
  offPiste: 0xf3f0fb,
  rock: 0x5b5150,
  rockLight: 0x7a6e6a,
  forestFar: 0x5f7a62,
  kicker: 0xdfe3f7,
  // Wood, buildings, lifts
  wood: 0xa8745a,
  woodDark: 0x6e4735,
  deck: 0xb8a490,
  window: 0xffa038,
  roofSnow: 0xf7f6ff,
  stationRoof: 0x34508f,
  stationTrim: 0xe3b23c,
  concrete: 0xc9cad6,
  steel: 0x6c7280,
  cable: 0x2b2f38,
  cabin: 0xa9dcc7,
  cabinGlass: 0x2f4b57,
};

const wildSnow = new THREE.Color(palette.offPiste);

/**
 * Turns a snow colour into a tint of wild snow (white = no change), because
 * the snow material brings the snow's own colour (Look › Snow & tracks).
 * @param {THREE.Color} color changed in place
 */
export function asTint(color) {
  color.r /= wildSnow.r; color.g /= wildSnow.g; color.b /= wildSnow.b;
  return color;
}

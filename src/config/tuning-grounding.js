// Settings for contact shadows (src/look/contact/) and puffy spray (src/look/puffs/), used while their switches are on,
// and an optional tint and thicker distance for the sky and haze (src/look/atmosphere/) that do nothing until they're turned up.
// Spread into the main tuning object in tuning.js.
export const groundingTuning = {
  grounding: {
    /** Contact shadows: what the snow's colour is multiplied by at their darkest (a shade blue, never black), and how much of that (0 to 1). */
    color: 0x5f86b4,
    strength: 0.72,
    /** How far round a tree's trunk it reaches (m, for a big tree), and the share of its strength left in the wide, faint hollow round the trunk. */
    tree: 1.8,
    well: 0.45,
    /** How far out from a rock's edge (m, for a rock 1 m across each way), and from a building's walls (m). */
    rock: 0.8,
    building: 2.6,
    /** They fade out over this distance from the camera, metres. */
    fadeFrom: 45,
    fadeTo: 80,
    /** Sky and haze tint: a colour (its brightness doesn't count), and how far the sky and the haze lean to it (0 = not at all, the same as before). */
    airTint: 0x98a6b0,
    airTintMix: 0,
    /** Hides the far distance: past the second distance (m) this share of it has melted into the sky, starting at the first (0 = none, the same as before). */
    airMelt: 0,
    airMeltFrom: 300,
    airMeltTo: 1500,
  },
  puffySpray: {
    /** A clump of snow leaves the skis every this many metres in a turn, with up to this many puffs in it. */
    spacing: 1.1,
    perClump: 5,
    /** How wide a full-grown puff is (m), and how small it starts (× that). */
    size: 1.7,
    startSize: 0.18,
    /** Seconds a puff takes to swell, and seconds it lasts. */
    swell: 0.8,
    lifetime: 1.5,
    /** How fast it's thrown out sideways and up (m/s), how much of the skier's own speed it keeps, and how quickly the air slows it (per second). */
    out: 5.6,
    up: 1.6,
    carry: 0.1,
    drag: 3.4,
    /** How hard gravity pulls on it (× real; it floats). */
    weight: 0.24,
    /** How much smaller the tip of a clump is than its foot (0 = the same). */
    taper: 0.5,
    /** A drift or hard stop throws a wall of snow: this many more puffs (×), this much bigger (×) and higher (×), and it's carried along by this share of the skier's speed. */
    wall: 0.9,
    wallSize: 0.35,
    wallUp: 0.9,
    wallCarry: 0.3,
    /** ...and its clumps this much closer together (×), so it has no gaps. */
    wallClose: 0.5,
    /** Deep powder: how much more snow flies (×), and how much softer it is: slower, thinner and longer lasting (0 to 1). */
    deep: 0.35,
    deepSoft: 0.6,
    /** Dust from someone sliding after a fall (× a turn's puffs). */
    dust: 0.6,
    /** Turning harder than this share of full spray makes puffs. */
    least: 0.07,
    /** How solid a puff is (0 to 1), its colour, and how much darker the creases between its lumps are. */
    opacity: 0.92,
    color: 0xf8e4e8,
    creases: 0.45,
    /** Light also scatters about inside a cloud of snow: brighter than plain snow by this much (×). */
    bright: 2.6,
    /** But at its lightest only this many times as bright as sunny snow. */
    whitest: 2.4,
    /** How far the sunlight reaches round a puff to its far side (0 = a hard line, 1 = all round), and how dark the shadow it drops is (0 to 1). */
    wrap: 0.35,
    shadow: 0.35,
    /** The share of the sunlight that shines right through a puff, so spray seen against the sun glows instead of going dark (0 to 1). */
    through: 0.2,
    /** How much sunlight still reaches spray in a tree's or the skier's shadow (0 = none: as blue as the snow there). */
    inShade: 0.45,
    /** Going fast and straight: the white streaks behind the skis start at this speed and are full at this one (m/s); their strength, length and width (m), and the size of the little puffs they end in (× a turn's). */
    fastFrom: 6,
    fastFull: 15,
    streaks: 0.75,
    streakLength: 1.9,
    streakWidth: 0.07,
    tailPuffs: 0.5,
    /** Snow chunks: how many clumps throw one (0 to 1), their size (m) and colour, and how long they lie there (s). */
    chunks: 0.85,
    chunkSize: 0.32,
    chunkColor: 0xfff0e6,
    chunkStay: 1.8,
    /** Landings and crashes: puffs compared to the plain spray's (Landing puffs), and how long they last (× a turn's). */
    burst: 0.4,
    burstLasts: 1.1,
  },
};
/** @type {Record<string, [number, number, number, string]>} */
export const groundingRanges = {
  'grounding.color': [0, 0xffffff, 0, 'Contact shadow colour'],
  'grounding.strength': [0, 1, 0.01, 'Contact shadow strength'],
  'grounding.tree': [0.3, 4, 0.05, 'Round trees (m)'],
  'grounding.well': [0, 1, 0.01, 'Round trees: faint outer part'],
  'grounding.rock': [0.1, 2, 0.05, 'Round rocks (m)'],
  'grounding.building': [0.5, 6, 0.1, 'Round buildings (m)'],
  'grounding.fadeFrom': [5, 150, 1, 'Fade starts at (m)'],
  'grounding.fadeTo': [10, 160, 1, 'Gone at (m)'],
  'grounding.airTint': [0, 0xffffff, 0, 'Sky and haze tint'],
  'grounding.airTintMix': [0, 1, 0.01, 'Sky and haze tint strength'],
  'grounding.airMelt': [0, 1, 0.01, 'Far mountains melt into the sky'],
  'grounding.airMeltFrom': [0, 3000, 10, 'Melting from (m)'],
  'grounding.airMeltTo': [100, 6000, 10, 'Melted at (m)'],
  'puffySpray.spacing': [0.2, 3, 0.02, 'A clump every (m)'],
  'puffySpray.perClump': [1, 10, 1, 'Puffs in a clump'],
  'puffySpray.size': [0.2, 3, 0.05, 'Puff size (m)'],
  'puffySpray.startSize': [0.05, 1, 0.01, 'Starts this small (×)'],
  'puffySpray.swell': [0.05, 2, 0.05, 'Swells for (s)'],
  'puffySpray.lifetime': [0.2, 3, 0.05, 'Lasts (s)'],
  'puffySpray.out': [0, 15, 0.1, 'Thrown outwards (m/s)'],
  'puffySpray.up': [0, 8, 0.1, 'Thrown up (m/s)'],
  'puffySpray.carry': [0, 1, 0.01, 'Carried along with the skier'],
  'puffySpray.drag': [0.5, 10, 0.1, 'Slowed by the air'],
  'puffySpray.weight': [0, 1, 0.01, 'Weight'],
  'puffySpray.taper': [0, 0.9, 0.01, 'Clumps get thinner outwards'],
  'puffySpray.wall': [0, 4, 0.05, 'Drift or hard stop: more puffs (×)'],
  'puffySpray.wallSize': [0, 2, 0.05, 'Drift or hard stop: bigger (×)'],
  'puffySpray.wallUp': [0, 3, 0.05, 'Drift or hard stop: higher (×)'],
  'puffySpray.wallCarry': [0, 1, 0.01, 'Drift or hard stop: carried along'],
  'puffySpray.wallClose': [0, 2, 0.05, 'Drift or hard stop: closer clumps (×)'],
  'puffySpray.deep': [0, 2, 0.05, 'Powder: more snow (×)'],
  'puffySpray.deepSoft': [0, 1, 0.01, 'Powder: softer'],
  'puffySpray.dust': [0, 3, 0.05, 'Dust after a fall (×)'],
  'puffySpray.least': [0, 0.5, 0.01, 'Least turning for puffs'],
  'puffySpray.opacity': [0, 1, 0.01, 'How solid'],
  'puffySpray.color': [0, 0xffffff, 0, 'Colour'],
  'puffySpray.creases': [0, 1, 0.01, 'Dark creases'],
  'puffySpray.bright': [0.5, 3, 0.05, 'Brightness ×'],
  'puffySpray.whitest': [1.05, 4, 0.05, 'Lightest (× sunny snow)'],
  'puffySpray.wrap': [0, 1, 0.01, 'Sunlight reaches round'],
  'puffySpray.through': [0, 1, 0.01, 'Sunlight shines through'],
  'puffySpray.inShade': [0, 1, 0.01, 'Sunlight in the shade of trees'],
  'puffySpray.shadow': [0, 1, 0.01, 'Shadow on the snow'],
  'puffySpray.fastFrom': [0, 30, 0.5, 'Straight streaks from (m/s)'],
  'puffySpray.fastFull': [1, 40, 0.5, 'Straight streaks full at (m/s)'],
  'puffySpray.streaks': [0, 1, 0.01, 'Straight streaks strength'],
  'puffySpray.streakLength': [0.2, 6, 0.1, 'Streak length (m)'],
  'puffySpray.streakWidth': [0.01, 0.5, 0.01, 'Streak width (m)'],
  'puffySpray.tailPuffs': [0, 1.5, 0.05, 'Puffs behind the streaks (× size)'],
  'puffySpray.chunks': [0, 1, 0.05, 'Snow chunks per clump'],
  'puffySpray.chunkSize': [0.02, 0.6, 0.01, 'Snow chunk size (m)'],
  'puffySpray.chunkColor': [0, 0xffffff, 0, 'Snow chunk colour'],
  'puffySpray.chunkStay': [0.2, 10, 0.1, 'Snow chunks stay (s)'],
  'puffySpray.burst': [0, 1.5, 0.05, 'Landing puffs ×'],
  'puffySpray.burstLasts': [0.3, 4, 0.1, 'Landing puffs last ×'],
};
export const groundingLabels = { grounding: 'Contact shadows and air', puffySpray: 'Puffy spray' };

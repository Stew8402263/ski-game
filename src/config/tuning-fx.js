// Effects: ski tracks, landing puffs,
// sounds and the trick popups. Spread into the main tuning object in
// tuning.js. Switches are numbers: 1 = on, 0 = off.

export const fxTuning = {
  tracks: {
    /** Ski tracks in the snow on (1) or off (0). */
    enabled: 1,
    /** Each ski's line in a clean carve, and the space between their middles, metres. */
    carveWidth: 0.2,
    skiGap: 0.38,
    /** Extra width of the smear with the skis right across, metres (about a ski's length). */
    skidWidth: 1.25,
    /** The smear starts with the skis turned this far across the way they're going, and is full from here (degrees). */
    smearFromDeg: 9,
    smearFullDeg: 40,
    /** In deep powder: this much wider (×), and this much softer (0 to 1). */
    powderWiden: 1.1,
    powderSoft: 0.2,
    /** The dent where a hard landing comes down: extra width, metres. And the trench a fall leaves. */
    landWidth: 0.55,
    crashWidth: 0.85,
    /** How clearly tracks show (0 to 1), and a smear compared to a groove. */
    darkness: 0.42,
    skidDarkness: 0.65,
    /** Seconds before a track fades away. The oldest go anyway after a few kilometres. */
    fadeTime: 900,
    /** A new piece of track every this many metres (smaller = smoother curves). */
    segmentLength: 0.3,
    /** Tracks float this far above the snow so they never flicker, metres. */
    lift: 0.04,
  },
  puffs: {
    /** Landing puffs on (1) or off (0). */
    enabled: 1,
    /** Puffs thrown up by the lightest landing that makes any. */
    minCount: 6,
    /** Extra puffs for each m/s straight into the slope. */
    countPerImpact: 7,
    /** Most puffs in one landing. */
    maxCount: 90,
    /** Puffs thrown up by a crash. */
    crashCount: 80,
    /** How fast puffs spread out, metres per second. */
    speed: 3.2,
    /** Puff size compared to the spray's puffs (Look › Skier, spray & snowfall). */
    size: 1,
    /** Landings softer than this (m/s straight into the slope) make no puff. */
    minImpact: 1.5,
  },
  sound: {
    /** Sound on (1) or off (0). */
    enabled: 1,
    /** Overall volume (0 to 1). */
    volume: 0.7,
    /** Wind loudness at top speed. */
    wind: 0.4,
    /** Wind starts at this speed and is loudest at the next, m/s. */
    windFrom: 3,
    windFull: 30,
    /** Wind curve: above 1 the wind stays quiet until you're going fast. */
    windCurve: 1.6,
    /** How much the wind rises and falls in gusts (0 to 1). */
    windGusts: 0.35,
    /** Ski hiss on firm snow at speed, and the hush in powder. */
    carve: 0.22,
    powder: 0.5,
    /** Both are loudest at this speed, m/s. */
    carveFull: 22,
    /** Sliding and braking scrape loudness. */
    skid: 0.6,
    /** Rail and box loudness. */
    rail: 0.5,
    /** Landing thump, pole tick and crash loudness. */
    landing: 0.7,
    push: 0.35,
    crash: 0.7,
  },
  popups: {
    /** Lively trick popups on (1) or a plain fade (0). */
    animate: 1,
    /** How big the score bursts in before settling (1 = no burst). */
    popScale: 1.3,
    /** Seconds the score takes to count up (0 = show it straight away). */
    countUpTime: 0.4,
    /** Seconds between the score, trick name and grade appearing. */
    stagger: 0.09,
    /** Size of the bump when a trick is added mid-air (1 = no bump). */
    liveBump: 1.25,
  },
};

/** Tuning panel sliders for the groups above ('group.key' → [min, max, step, label]). */
/** @type {Record<string, [number, number, number, string]>} */
export const fxRanges = {
  'tracks.enabled': [0, 1, 1, 'Tracks on (1) / off (0)'],
  'tracks.carveWidth': [0.05, 0.6, 0.01, 'Carved line width (m)'],
  'tracks.skiGap': [0.1, 0.8, 0.01, 'Between the two lines (m)'],
  'tracks.skidWidth': [0, 2, 0.05, 'Skid smear width (m)'],
  'tracks.smearFromDeg': [0, 45, 1, 'Smear starts at (°)'],
  'tracks.smearFullDeg': [5, 90, 1, 'Smear full at (°)'],
  'tracks.powderWiden': [0, 3, 0.05, 'Wider in powder (×)'],
  'tracks.powderSoft': [0, 1, 0.01, 'Softer in powder'],
  'tracks.landWidth': [0, 2, 0.05, 'Landing dent width (m)'],
  'tracks.crashWidth': [0.2, 2, 0.05, 'Fall trench width (m)'],
  'tracks.darkness': [0, 1, 0.01, 'Track strength'],
  'tracks.skidDarkness': [0, 1, 0.01, 'Skid smear strength (×)'],
  'tracks.fadeTime': [5, 3600, 5, 'Tracks fade after (s)'],
  'tracks.segmentLength': [0.1, 2, 0.05, 'Track piece length (m)'],
  'tracks.lift': [0, 0.3, 0.005, 'Height above snow (m)'],

  'puffs.enabled': [0, 1, 1, 'Landing puffs on (1) / off (0)'],
  'puffs.minCount': [0, 60, 1, 'Puffs on a light landing'],
  'puffs.countPerImpact': [0, 40, 0.5, 'Extra puffs per m/s of impact'],
  'puffs.maxCount': [0, 250, 1, 'Most puffs per landing'],
  'puffs.crashCount': [0, 250, 1, 'Puffs on a crash'],
  'puffs.speed': [0, 10, 0.1, 'Puff spread speed'],
  'puffs.size': [0.3, 4, 0.05, 'Puff size'],
  'puffs.minImpact': [0, 10, 0.1, 'Puffs from an impact of (m/s)'],

  'sound.enabled': [0, 1, 1, 'Sound on (1) / off (0)'],
  'sound.volume': [0, 1, 0.01, 'Volume'],
  'sound.wind': [0, 1.5, 0.01, 'Wind loudness'],
  'sound.windFrom': [0, 20, 0.5, 'Wind starts at (m/s)'],
  'sound.windFull': [5, 60, 0.5, 'Wind loudest at (m/s)'],
  'sound.windCurve': [0.3, 4, 0.05, 'Wind curve'],
  'sound.windGusts': [0, 1, 0.01, 'Wind gusts'],
  'sound.carve': [0, 1.5, 0.01, 'Ski hiss loudness'],
  'sound.powder': [0, 1.5, 0.01, 'Powder hush loudness'],
  'sound.carveFull': [3, 50, 0.5, 'Ski hiss loudest at (m/s)'],
  'sound.skid': [0, 1.5, 0.01, 'Skid scrape loudness'],
  'sound.rail': [0, 1.5, 0.01, 'Rail loudness'],
  'sound.push': [0, 1.5, 0.01, 'Pole tick loudness'],
  'sound.landing': [0, 1.5, 0.01, 'Landing thump loudness'],
  'sound.crash': [0, 1.5, 0.01, 'Crash loudness'],

  'popups.animate': [0, 1, 1, 'Lively popups on (1) / off (0)'],
  'popups.popScale': [1, 2, 0.05, 'Score burst size'],
  'popups.countUpTime': [0, 1.5, 0.05, 'Score count-up (s)'],
  'popups.stagger': [0, 0.4, 0.01, 'Line delay (s)'],
  'popups.liveBump': [1, 2, 0.05, 'Mid-air trick bump'],
};

/** Tuning panel folder names for the groups above. */
export const fxLabels = {
  tracks: 'Ski tracks',
  puffs: 'Landing puffs',
  sound: 'Sound',
  popups: 'Trick popups',
};

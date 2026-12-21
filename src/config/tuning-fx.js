// Game feel extras: snow spray, ski tracks, landing puffs, camera shake,
// sounds and the trick popups. Spread into the main tuning object in
// tuning.js. Switches are numbers: 1 = on, 0 = off.

export const fxTuning = {
  spray: {
    /** Snow spray on (1) or off (0). */
    enabled: 1,
    /** Snow puffs per second at a full skid. */
    rate: 300,
    /** Seconds each puff lasts. */
    lifetime: 1,
    /** Puff size in metres. */
    size: 0.6,
    /** How fast puffs fly out, metres per second. */
    speed: 3,
    /** Carving: spray from the edges in a hard carved turn (0 = none, 1 = as much as a skid). */
    carve: 0.35,
    /** Turn rate (radians per second) that gives full carving spray. */
    carveTurnFull: 1.6,
    /** Speed (m/s) that gives full carving spray. */
    carveSpeedFull: 14,
  },
  tracks: {
    /** Ski tracks in the snow on (1) or off (0). */
    enabled: 1,
    /** Width of each ski's groove, metres. */
    width: 0.11,
    /** Gap between the two skis' grooves, metres. */
    gap: 0.26,
    /** Extra width of the smear at a full skid, metres. */
    skidWidth: 0.55,
    /** How dark a carved groove is (0 to 1). */
    darkness: 0.42,
    /** How dark a skid smear is compared to a groove (0 to 1). */
    skidDarkness: 0.55,
    /** Seconds before a track fades away. */
    fadeTime: 30,
    /** A new piece of track every this many metres (smaller = smoother curves). */
    segmentLength: 0.3,
    /** Tracks float this far above the snow so they never flicker, metres. */
    lift: 0.04,
  },
  puffs: {
    /** Landing puffs on (1) or off (0). */
    enabled: 1,
    /** Puffs thrown up by a landing after a short hop. */
    minCount: 8,
    /** Extra puffs for each second of air. */
    countPerSecond: 30,
    /** Most puffs in one landing. */
    maxCount: 90,
    /** Puffs thrown up by a crash or edge catch. */
    crashCount: 80,
    /** How fast puffs spread out, metres per second. */
    speed: 3.2,
    /** Puff size compared to spray puffs. */
    size: 1.6,
    /** Landings after less air than this (seconds) make no puff. */
    minAirTime: 0.15,
  },
  shake: {
    /** Camera shake on big landings on (1) or off (0). */
    enabled: 1,
    /** Landings after less air than this (seconds) don't shake. */
    minAirTime: 0.7,
    /** Shake in metres for each second of air above that. */
    perSecond: 0.12,
    /** Most shake from a landing, metres. */
    max: 0.35,
    /** Shake from a crash, metres. */
    crash: 0.4,
    /** How fast the shake dies away (higher = shorter). */
    decay: 7,
    /** Shakes per second. */
    frequency: 14,
    /** Extra camera roll per metre of shake, degrees. */
    rollDeg: 4,
  },
  sound: {
    /** Sound on (1) or off (0). */
    enabled: 1,
    /** Overall volume (0 to 1). */
    volume: 0.8,
    /** Wind loudness at top speed. */
    wind: 0.5,
    /** Wind starts at this speed and is loudest at the next, m/s. */
    windFrom: 2,
    windFull: 30,
    /** Wind curve: above 1 the wind stays quiet until you're going fast. */
    windCurve: 1.6,
    /** How much the wind rises and falls in gusts (0 to 1). */
    windGusts: 0.35,
    /** Ski hiss loudness when carving at speed. */
    carve: 0.35,
    /** Ski hiss is loudest at this speed, m/s. */
    carveFull: 22,
    /** Skid and braking scrape loudness. */
    skid: 0.55,
    /** Landing thump loudness. */
    landing: 0.8,
    /** Crash loudness. */
    crash: 0.8,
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
  'spray.enabled': [0, 1, 1, 'Spray on (1) / off (0)'],
  'spray.rate': [0, 400, 5, 'Spray amount'],
  'spray.lifetime': [0.1, 2, 0.05, 'Spray lifetime (s)'],
  'spray.size': [0.05, 1.5, 0.05, 'Spray puff size'],
  'spray.speed': [0, 10, 0.1, 'Spray speed'],
  'spray.carve': [0, 1.5, 0.05, 'Spray when carving'],
  'spray.carveTurnFull': [0.2, 5, 0.1, 'Carve spray full at turn rate'],
  'spray.carveSpeedFull': [2, 40, 0.5, 'Carve spray full at speed (m/s)'],

  'tracks.enabled': [0, 1, 1, 'Tracks on (1) / off (0)'],
  'tracks.width': [0.02, 0.4, 0.01, 'Groove width (m)'],
  'tracks.gap': [0, 0.8, 0.01, 'Gap between skis (m)'],
  'tracks.skidWidth': [0, 2, 0.05, 'Skid smear width (m)'],
  'tracks.darkness': [0, 1, 0.01, 'Groove darkness'],
  'tracks.skidDarkness': [0, 1, 0.01, 'Skid smear darkness'],
  'tracks.fadeTime': [1, 120, 1, 'Tracks fade after (s)'],
  'tracks.segmentLength': [0.1, 2, 0.05, 'Track piece length (m)'],
  'tracks.lift': [0, 0.3, 0.005, 'Height above snow (m)'],

  'puffs.enabled': [0, 1, 1, 'Landing puffs on (1) / off (0)'],
  'puffs.minCount': [0, 60, 1, 'Puffs on a small hop'],
  'puffs.countPerSecond': [0, 150, 1, 'Extra puffs per second of air'],
  'puffs.maxCount': [0, 250, 1, 'Most puffs per landing'],
  'puffs.crashCount': [0, 250, 1, 'Puffs on a crash'],
  'puffs.speed': [0, 10, 0.1, 'Puff spread speed'],
  'puffs.size': [0.3, 4, 0.05, 'Puff size'],
  'puffs.minAirTime': [0, 1.5, 0.01, 'Puffs after air of (s)'],

  'shake.enabled': [0, 1, 1, 'Camera shake on (1) / off (0)'],
  'shake.minAirTime': [0, 3, 0.05, 'Shake after air of (s)'],
  'shake.perSecond': [0, 1, 0.01, 'Shake per second of air (m)'],
  'shake.max': [0, 1.5, 0.01, 'Most landing shake (m)'],
  'shake.crash': [0, 1.5, 0.01, 'Crash shake (m)'],
  'shake.decay': [1, 30, 0.5, 'Shake dies away speed'],
  'shake.frequency': [2, 40, 0.5, 'Shakes per second'],
  'shake.rollDeg': [0, 20, 0.5, 'Roll per metre of shake (°)'],

  'sound.enabled': [0, 1, 1, 'Sound on (1) / off (0)'],
  'sound.volume': [0, 1, 0.01, 'Volume'],
  'sound.wind': [0, 1.5, 0.01, 'Wind loudness'],
  'sound.windFrom': [0, 20, 0.5, 'Wind starts at (m/s)'],
  'sound.windFull': [5, 60, 0.5, 'Wind loudest at (m/s)'],
  'sound.windCurve': [0.3, 4, 0.05, 'Wind curve'],
  'sound.windGusts': [0, 1, 0.01, 'Wind gusts'],
  'sound.carve': [0, 1.5, 0.01, 'Ski hiss loudness'],
  'sound.carveFull': [3, 50, 0.5, 'Ski hiss loudest at (m/s)'],
  'sound.skid': [0, 1.5, 0.01, 'Skid scrape loudness'],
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
  spray: 'Snow spray',
  tracks: 'Ski tracks',
  puffs: 'Landing puffs',
  shake: 'Camera shake',
  sound: 'Sound',
  popups: 'Trick popups',
};

// The High, Medium and Low quality levels' settings, and when Auto moves
// between its steps (core/quality.js, core/quality-steps.js).
// Spread into the main tuning object in tuning.js.
export const qualityTuning = {
  quality: {
    /** Medium: share of the sunbeams, of the shadow map's size, of the far trees, and of the full resolution. */
    mediumRays: 0.5,
    mediumShadow: 0.75,
    mediumTrees: 0.65,
    mediumRatio: 0.9,
    /** Low: the same, and it leaves out the edge blur. */
    lowRays: 0,
    lowShadow: 0.5,
    lowTrees: 0.35,
    lowRatio: 0.75,
    /** Auto: a frame is missed when it takes this many screen refreshes at the frame cap in use. */
    missedAt: 1.5,
    /** Auto: up to this share of missed frames is fine; at `badMissed` or more a check counts as slow. In between it counts partly. */
    fineMissed: 0.015,
    badMissed: 0.1,
    /** Auto: misses only count when they're spread over at least this many quarters of a check (one hitch, or loading, isn't). */
    spread: 3,
    /** Auto: after folding, a lift or a jump on the map, nothing is judged for this long, seconds. */
    settleSeconds: 1,
    /** Auto: after this long without trouble, it tries one step back up, seconds. Each step is tried only once. */
    retrySeconds: 60,
    /** 120 fps: judged in checks this long, seconds, the first time a version runs. */
    trySeconds: 1,
    /** Trees thin out from this far from the camera, bit by bit over this much further, metres. Never nearer. */
    treesFrom: 185,
    treesOver: 90,
    /** If the phone takes the graphics away: seconds before a message shows, before the game restarts at the same spot, and before it may do that again. */
    lossTell: 1.5,
    lossRestart: 6,
    lossAgain: 120,
    /** Holding the pause button this long opens the Graphics Test panel, seconds. */
    panelHold: 0.6,
  },
};

/** @type {Record<string, any[]>} */
export const qualityRanges = {
  'quality.mediumRays': [0, 1, 0.25, 'Medium: sunbeams'],
  'quality.mediumShadow': [0.25, 1, 0.25, 'Medium: shadow sharpness'],
  'quality.mediumTrees': [0, 1, 0.05, 'Medium: far trees'],
  'quality.mediumRatio': [0.5, 1, 0.05, 'Medium: resolution'],
  'quality.lowRays': [0, 1, 0.25, 'Low: sunbeams'],
  'quality.lowShadow': [0.25, 1, 0.25, 'Low: shadow sharpness'],
  'quality.lowTrees': [0, 1, 0.05, 'Low: far trees'],
  'quality.lowRatio': [0.4, 1, 0.05, 'Low: resolution'],
  'quality.missedAt': [1.2, 3, 0.1, 'Auto: missed at (refreshes)'],
  'quality.fineMissed': [0, 0.1, 0.005, 'Auto: missed share that is fine'],
  'quality.badMissed': [0.02, 0.5, 0.01, 'Auto: missed share that is slow'],
  'quality.spread': [1, 4, 1, 'Auto: quarters with misses'],
  'quality.settleSeconds': [0, 5, 0.5, 'Auto: wait after folding (s)'],
  'quality.retrySeconds': [10, 600, 10, 'Auto: try better after (s)'],
  'quality.trySeconds': [0.5, 4, 0.5, '120 fps check (s)'],
  'quality.treesFrom': [175, 320, 5, 'Trees thin out from (m)'],
  'quality.lossTell': [0.5, 10, 0.5, 'Lost picture: message after (s)'],
  'quality.lossRestart': [2, 30, 1, 'Lost picture: restart after (s)'],
  'quality.lossAgain': [10, 600, 10, 'Lost picture: not again within (s)'],
  'quality.panelHold': [0.3, 2, 0.1, 'Hold pause for this panel (s)'],
  'quality.treesOver': [0, 200, 10, 'Trees thin out over (m)'],
};

/** @type {Record<string, string>} */
export const qualityLabels = { quality: 'Quality levels' };

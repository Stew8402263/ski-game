// The look lab and the matched GMA look: every number and colour shown in
// the tuning panel's "Look" section. Spread into the main tuning object in
// tuning.js. Colours are numbers like 0xffd2a1 (a colour picker in the panel).
// Today's Snowbird look still uses the `look` group in tuning-view.js.

export const lookTuning = {
  lookLab: {
    /** Camera angle looking down at the skier, degrees from level. */
    pitchDeg: 66,
    /** Camera distance from the skier, metres. */
    distance: 33,
    /** Field of view (vertical, degrees) with the phone sideways and upright. */
    fovWide: 40,
    fovTall: 50,
    /** Where the skier sits on screen: 0 = left or top edge, 1 = right or bottom edge. */
    skierX: 0.43,
    skierY: 0.68,
    /** The skier's S-turns: speed down the hill (m/s), turn width (m), and seconds for a left plus a right turn. */
    speed: 11,
    turnWidth: 7,
    turnTime: 4.5,
    /** How far through the S-turn the skier is at the reference pose, degrees. */
    turnPhaseDeg: 142,
    /** Seconds of skiing before the reference pose, and after it before the loop starts again. */
    before: 5,
    after: 3,
  },
};

/**
 * Panel sliders: 'group.key' → [min, max, step, label]. Step 0 = colour picker.
 * @type {Record<string, [number, number, number, string]>}
 */
export const lookRanges = {
  'lookLab.pitchDeg': [20, 90, 1, 'Camera angle (°)'],
  'lookLab.distance': [10, 120, 1, 'Camera distance (m)'],
  'lookLab.fovWide': [10, 70, 1, 'Field of view, sideways (°)'],
  'lookLab.fovTall': [10, 80, 1, 'Field of view, upright (°)'],
  'lookLab.skierX': [0, 1, 0.01, 'Skier across the screen'],
  'lookLab.skierY': [0, 1, 0.01, 'Skier down the screen'],
  'lookLab.speed': [2, 25, 0.5, 'Skier speed (m/s)'],
  'lookLab.turnWidth': [0, 20, 0.5, 'Turn width (m)'],
  'lookLab.turnTime': [1, 10, 0.1, 'Time for two turns (s)'],
  'lookLab.turnPhaseDeg': [0, 360, 1, 'Pose point in the turn (°)'],
  'lookLab.before': [1, 15, 0.5, 'Skiing before the pose (s)'],
  'lookLab.after': [0, 10, 0.5, 'Skiing after the pose (s)'],
};

/** Folder names: "Look › …" puts the folder inside the panel's Look folder. */
export const lookLabels = {
  lookLab: 'Look › Lab camera & skier',
};

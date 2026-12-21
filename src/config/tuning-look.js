// The look lab and the matched GMA look: every number and colour shown in
// the tuning panel's "Look" section. Spread into the main tuning object in
// tuning.js. Colours are numbers like 0xffd2a1 (a colour picker in the panel).
// Today's Snowbird look still uses the `look` group in tuning-view.js.

export const lookTuning = {
  lookLight: {
    /** Where the low sun shines from: 0 = downhill (the top of the screen in the lab), 90 = the right, degrees. */
    sunAzimuthDeg: 88,
    /** The sun's height above the horizon, degrees (low = long shadows). */
    sunElevationDeg: 26,
    /** Sunlight colour and brightness. */
    sunColor: 0xffdecf,
    sunIntensity: 1.77,
    /** Light from the blue sky, which colours the shade, and its brightness. */
    skyColor: 0x66acff,
    skyIntensity: 1.24,
    /** Leans the sky light towards the sun, degrees (0 = straight down): shows relief in the shade. */
    skyTiltDeg: 50,
    /** Light bounced back up from the snow (lights things from below). */
    bounceColor: 0x303040,
  },
  lookShadow: {
    /** Shadow map size in pixels: bigger = sharper shadows but slower. */
    mapSize: 2048,
    /** Edge softness, in shadow-map pixels (0 = hard). */
    softness: 1,
    /** Small offsets that stop speckled self-shadowing ("acne"): along the sunlight, and out from the surface (m). */
    bias: -0.0003,
    normalBias: 0.02,
    /** 1 = full shadow, 0 = none. */
    darkness: 1,
    /** Extra metres around the ground the camera sees, and the furthest ground that gets shadows (m). */
    margin: 8,
    maxDistance: 150,
  },
  lookSnow: {
    /** The snow's own colour (the light colours it further). */
    color: 0xf3f0fb,
    /** Wind ripples: the size of one repeat of the pattern (about 12 ripples across), and their height (cm). */
    rippleSize: 7.5,
    rippleHeight: 1.8,
    /** Fine wind streaks in the snow's surface, height in cm. */
    streaks: 0.5,
    /** Broad, gentle bumps several metres across, height in cm. */
    bumps: 5,
    /** Ski grooves: how deep (cm), how wide each one is, and how far apart the two are (m, centre to centre). */
    grooveDepth: 10,
    grooveWidth: 0.4,
    grooveGap: 0.4,
  },
  lookHaze: {
    /** Distance haze: its colour, where it starts and where the view would be lost in it (m from the camera). */
    color: 0xa3a6c4,
    near: 30,
    far: 220,
  },
  lookBlur: {
    /** Tilt-shift blur: how strong (0 = off) and how big, in screen points. */
    amount: 0.6,
    size: 2,
    /** The sharp band: where it sits (0 = top, 1 = bottom), half its height, and how far the blur takes to build up. */
    focusY: 0.55,
    clear: 0.3,
    ramp: 0.35,
    /** Blur towards the left and right edges (0 = none). */
    edge: 0.2,
    /** A soft glow around bright things: how much, and how bright a thing must be to glow (0 to 1). */
    glow: 0,
    glowFrom: 0.6,
  },
  lookTrees: {
    /** Pine colours: the trunk, and the range the branch blades are picked from. */
    trunkColor: 0x6a2c26,
    needleLight: 0x827833,
    needleDark: 0x4a5024,
    /** Branch tiers up the trunk, and blades in each tier. */
    tiers: 11,
    blades: 6,
    /** Share of the tree's height with a bare trunk at the bottom. */
    bareTrunk: 0.36,
    /** Longest blade (share of the tree's height) and the top blade's length (share of the longest). */
    crown: 0.18,
    topBlade: 0.5,
    /** How far the blades droop below level, and how much more past their middle (degrees). */
    droopDeg: 32,
    tipDroopDeg: 14,
    /** Blade width (share of its length) and how far its edges fold down (share of its width). */
    bladeWidth: 0.24,
    fold: 0.25,
    /** Trunk radius at the snow, as a share of the height. */
    trunkWidth: 0.011,
    /** Randomness in the blades' angles and lengths (0 = perfectly even). */
    jitter: 0.5,
    /** The forests just off screen get a solid core that only casts shadow, so their shade is solid: its width (share of the crown, 0 = none). */
    forestCore: 0.8,
    /** Rocks: their colour, the snow on top, how level a facet must be to hold snow, and how lumpy they are. */
    rockColor: 0x35302f,
    rockSnow: 0xf3f0fb,
    snowCap: 0.93,
    rough: 0.45,
    /** Dead scrub: twig colour, and twigs per clump. */
    twigColor: 0xa0603a,
    twigs: 7,
  },
  lookGrade: {
    /** Overall brightness (1 = as drawn). */
    exposure: 0.8,
    /** Contrast around mid grey (1 = none added). */
    contrast: 1,
    /** Colour strength: 0 = grey, 1 = as drawn. */
    saturation: 1,
    /** A colour tint for the shadows and one for the highlights, with their strength (0 = off). */
    shadowTint: 0x3a6a9a,
    shadowTintStrength: 0,
    highlightTint: 0xffd8c8,
    highlightTintStrength: 0,
    /** Moves the split between the two tints (+ = more of the picture gets the highlight tint). */
    tintBalance: 0,
    /** The darkest and brightest colours the picture may reach (black and white become these). */
    darkest: 0x1b2420,
    brightest: 0xf0ecf8,
    /** Darker corners: how much, and how far from the middle it starts. */
    vignette: 0.12,
    vignetteSize: 0.4,
    /** A tiny noise that stops smooth gradients showing bands (0 = off). */
    dither: 1,
    /** Edge smoothing (antialiasing): 0, 2 or 4 samples. Lower is faster. */
    samples: 4,
  },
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
  'lookLight.sunAzimuthDeg': [0, 360, 1, 'Sun direction (°, 90 = from the right)'],
  'lookLight.sunElevationDeg': [2, 80, 0.5, 'Sun height (°)'],
  'lookLight.sunColor': [0, 0xffffff, 0, 'Sun colour'],
  'lookLight.sunIntensity': [0, 8, 0.05, 'Sun brightness'],
  'lookLight.skyColor': [0, 0xffffff, 0, 'Sky light colour'],
  'lookLight.skyIntensity': [0, 5, 0.05, 'Sky light brightness'],
  'lookLight.skyTiltDeg': [0, 80, 1, 'Sky light leans to the sun (°)'],
  'lookLight.bounceColor': [0, 0xffffff, 0, 'Light bounced up from the snow'],
  'lookShadow.mapSize': [1024, 4096, 1024, 'Shadow sharpness (map px)'],
  'lookShadow.softness': [0, 6, 0.1, 'Shadow edge softness'],
  'lookShadow.bias': [-0.005, 0.005, 0.0001, 'Shadow bias (fixes speckles)'],
  'lookShadow.normalBias': [0, 0.3, 0.005, 'Shadow normal bias (m)'],
  'lookShadow.darkness': [0, 1, 0.01, 'Shadow darkness'],
  'lookShadow.margin': [0, 40, 1, 'Shadow area margin (m)'],
  'lookShadow.maxDistance': [40, 400, 10, 'Shadows reach (m)'],
  'lookSnow.color': [0, 0xffffff, 0, 'Snow colour'],
  'lookSnow.rippleSize': [1, 20, 0.5, 'Wind ripple pattern size (m)'],
  'lookSnow.rippleHeight': [0, 5, 0.05, 'Wind ripple height (cm)'],
  'lookSnow.streaks': [0, 2, 0.01, 'Fine wind streaks height (cm)'],
  'lookSnow.bumps': [0, 30, 0.5, 'Broad bumps height (cm)'],
  'lookSnow.grooveDepth': [0, 20, 0.5, 'Ski groove depth (cm)'],
  'lookSnow.grooveWidth': [0.05, 0.6, 0.01, 'Ski groove width (m)'],
  'lookSnow.grooveGap': [0.1, 0.8, 0.01, 'Gap between the two grooves (m)'],
  'lookHaze.color': [0, 0xffffff, 0, 'Haze colour'],
  'lookHaze.near': [0, 200, 1, 'Haze starts (m)'],
  'lookHaze.far': [20, 2000, 10, 'Haze is solid at (m)'],
  'lookBlur.amount': [0, 1, 0.01, 'Tilt-shift blur (0 = off)'],
  'lookBlur.size': [0.5, 12, 0.1, 'Blur size (points)'],
  'lookBlur.focusY': [0, 1, 0.01, 'Sharp band position (0 = top)'],
  'lookBlur.clear': [0, 0.6, 0.01, 'Sharp band half-height'],
  'lookBlur.ramp': [0.01, 1, 0.01, 'Blur build-up'],
  'lookBlur.edge': [0, 1, 0.01, 'Blur at the sides'],
  'lookBlur.glow': [0, 1, 0.01, 'Soft glow'],
  'lookBlur.glowFrom': [0, 1, 0.01, 'Glow starts at brightness'],
  'lookTrees.trunkColor': [0, 0xffffff, 0, 'Pine trunk colour'],
  'lookTrees.needleLight': [0, 0xffffff, 0, 'Pine blades, lightest'],
  'lookTrees.needleDark': [0, 0xffffff, 0, 'Pine blades, darkest'],
  'lookTrees.tiers': [2, 16, 1, 'Pine branch tiers'],
  'lookTrees.blades': [2, 12, 1, 'Blades per tier'],
  'lookTrees.bareTrunk': [0, 0.8, 0.01, 'Bare trunk (share of height)'],
  'lookTrees.crown': [0.05, 0.6, 0.01, 'Longest blade (share of height)'],
  'lookTrees.topBlade': [0.05, 1, 0.01, 'Top blade (share of longest)'],
  'lookTrees.droopDeg': [-20, 80, 1, 'Blade droop (°)'],
  'lookTrees.tipDroopDeg': [-20, 80, 1, 'Extra droop at the tip (°)'],
  'lookTrees.bladeWidth': [0.05, 0.6, 0.01, 'Blade width (share of length)'],
  'lookTrees.fold': [0, 1, 0.01, 'Blade fold'],
  'lookTrees.trunkWidth': [0.002, 0.05, 0.001, 'Trunk thickness (share of height)'],
  'lookTrees.jitter': [0, 1, 0.01, 'Blade randomness'],
  'lookTrees.forestCore': [0, 1.5, 0.01, 'Off-screen forest shade core'],
  'lookTrees.rockColor': [0, 0xffffff, 0, 'Rock colour'],
  'lookTrees.rockSnow': [0, 0xffffff, 0, 'Snow on rocks'],
  'lookTrees.snowCap': [-1, 1, 0.01, 'Snow on rocks: how level (1 = none)'],
  'lookTrees.rough': [0, 1, 0.01, 'Rock lumpiness'],
  'lookTrees.twigColor': [0, 0xffffff, 0, 'Dead twig colour'],
  'lookTrees.twigs': [1, 16, 1, 'Twigs per clump'],
  'lookGrade.exposure': [0, 2, 0.01, 'Brightness'],
  'lookGrade.contrast': [0.5, 1.5, 0.01, 'Contrast'],
  'lookGrade.saturation': [0, 2, 0.01, 'Colour strength'],
  'lookGrade.shadowTint': [0, 0xffffff, 0, 'Shadow tint'],
  'lookGrade.shadowTintStrength': [0, 1, 0.01, 'Shadow tint strength'],
  'lookGrade.highlightTint': [0, 0xffffff, 0, 'Highlight tint'],
  'lookGrade.highlightTintStrength': [0, 1, 0.01, 'Highlight tint strength'],
  'lookGrade.tintBalance': [-0.5, 0.5, 0.01, 'Tint split (+ = more highlight tint)'],
  'lookGrade.darkest': [0, 0xffffff, 0, 'Darkest colour'],
  'lookGrade.brightest': [0, 0xffffff, 0, 'Brightest colour'],
  'lookGrade.vignette': [0, 1, 0.01, 'Darker corners'],
  'lookGrade.vignetteSize': [0, 1, 0.01, 'Darker corners start at'],
  'lookGrade.dither': [0, 4, 0.1, 'Dither (stops banding)'],
  'lookGrade.samples': [0, 4, 2, 'Edge smoothing samples (0, 2, 4)'],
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
  lookLight: 'Look › Colour & light',
  lookGrade: 'Look › Colour grade',
  lookShadow: 'Look › Shadows',
  lookSnow: 'Look › Snow & tracks',
  lookHaze: 'Look › Haze & blur',
  lookBlur: 'Look › Haze & blur',
  lookTrees: 'Look › Trees & rocks',
  lookLab: 'Look › Lab camera & skier',
};

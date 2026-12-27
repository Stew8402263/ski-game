// Feel numbers for jumps, tricks, landings, crashes and rails (src/motion/air/,
// crash.js). Part of tuning-feel.js; sliders in tuning-feel-ranges.js.
export const airTuning = {
  jump: {
    /** Upward speed a jump adds anywhere, and extra when timed right at a lip, m/s. */
    pop: 3.4,
    lipPop: 1.1,
    /** A jump this many seconds before a lip still gets some lip bonus. */
    lipWindow: 0.3,
    /** A sharp drop in the snow's pitch of at least this many degrees counts as a lip. */
    lipBreakDeg: 12,
    /** A jump still works this long after leaving a lip (late), and is remembered this long before it can happen (early), seconds. */
    lateWindow: 0.1,
    earlyWindow: 0.1,
    /** Spin carried into the air from a held turn: share of the turn rate. */
    spinBoost: 0.5,
    /** Both poles outward makes gravity this much weaker; inward this much stronger. */
    spreadFloat: 0.14,
    pullSink: 0.22,
    /** Air drag while flying (less than on the snow, so speed carries). */
    airDrag: 0.0025,
    /** A turn fades out over about this long in the air, so a hop over a bump doesn't break it off, seconds. */
    turnFade: 0.15,
  },
  rotate: {
    /** Points a thumb must drag for a full-strength trick, and the share that does nothing. */
    dragDist: 70,
    deadZone: 0.3,
    /** A thumb counts as up/down only if that part is this many times its sideways part. */
    diagonalRatio: 0.8,
    /** Full speeds, degrees per second: holding one pole, dragging it outward, both poles sideways, flips and rolls. */
    holdSpin: 310,
    dragSpin: 420,
    bothSpin: 560,
    flipRate: 390,
    rollRate: 380,
    /** Most turning a mixed trick (rodeo, misty, off-axis) shares between its flip and its spin, degrees per second. */
    mixRate: 460,
    /** How a trick builds: how quickly it closes on full speed (per second), and the hardest the body can push (degrees per second, per second). */
    buildRate: 9,
    buildPush: 1500,
    /** How quickly turning slows once let go (per second), and while holding a grab. */
    releaseRate: 5,
    grabSlow: 0.5,
    /** Letting go slows up to this much more or less than usual, so the turn finishes lined up (0 = never helps). */
    lineUp: 0.3,
    /** Dragging outward starts the spin this many times faster. */
    dragKick: 1.8,
    /** Cork: flip mixed in by one thumb up/down. Off-axis: spin mixed in while flipping (0 to 1). */
    corkTilt: 0.45,
    offAxisSpin: 0.6,
    /** Tucked flips turn this much faster, layouts this much slower. */
    tuckBoost: 0.3,
    layoutSlow: 0.2,
    /** Once turning is slower than this (degrees per second), the skis level for the landing if they're within this many degrees, this quickly (per second). */
    helpBelow: 130,
    assistDeg: 55,
    levelRate: 4,
    /** They also swing round to the way you're flying if within this many degrees, this quickly (per second). */
    assistYawDeg: 45,
    yawRate: 1.8,
    /** With no trick asked for this flight, they come round this quickly from any angle (per second). */
    rideYawRate: 4,
    /** Holding both poles still lines you up with the landing (per second), stopping rotation (per second). */
    alignRate: 3.5,
    alignStop: 9,
    /** How quickly the poles spread or close (per second). */
    spreadRate: 10,
    /** Shifty: how far the skis twist, degrees. */
    shiftyDeg: 55,
    /** Spin tap: reach beyond a tree's branches (m) and added spin (degrees per second). */
    tapReach: 0.8,
    tapRate: 720,
    /** Press: both up/down in the last moments (seconds) before landing gets ready to press instead of flipping, and it keeps the combo this many seconds. */
    pressLead: 0.3,
    pressTime: 2.5,
    /** Pulling down in switch turns you forwards, over this long on screen. */
    switchBackTime: 0.25,
  },
  land: {
    /** Skis within this many degrees of lined up = Perfect, Good, Sketchy. Past the last is a crash. */
    perfectDeg: 14,
    goodDeg: 30,
    sketchyDeg: 52,
    /** Speed straight into the slope (m/s) too rough for Perfect, that makes a landing sketchy, and that crashes. */
    softImpact: 12.5,
    hardImpact: 16,
    crashImpact: 23,
    /** Hops shorter than this (seconds) aren't graded and never crash. */
    minAirTime: 0.35,
    /** After such a hop you only change between forwards and switch if the skis came round past this many degrees. */
    hopTurnDeg: 125,
    /** Still turning harder than this (0 to 1) after a hop, the skis don't ease straight. */
    hopSteer: 0.2,
    /** Speed added by a Perfect landing (m/s), and share lost on a Sketchy one. */
    perfectBoost: 0.8,
    sketchyLoss: 0.25,
    /** The skis ease round to the way you're going over about this long. */
    easeTime: 0.25,
    /** Seconds of wobble after a Sketchy landing. */
    wobbleTime: 0.7,
    /** Seconds the landing grade stays on screen. */
    popupTime: 1.3,
  },
  fall: {
    /** Seconds from a crash to being back on your skis, once you've stopped sliding, and the share of it spent standing up. */
    getUpTime: 1.2,
    riseShare: 0.55,
    /** Longest a crash can last (plus any time still falling through the air). */
    maxTime: 5,
    /** Slowing while sliding on the snow: steady (metres per second squared), more the faster you go (per second), and extra while getting up. */
    decel: 6,
    plough: 0.5,
    digIn: 4,
    /** Bounce kept when hitting the snow or a trunk (0 to 1), and the hit it takes (m/s). */
    bounce: 0.35,
    bounceFrom: 2,
    /** Share of the speed kept when tumbling into a trunk. */
    trunkKeep: 0.5,
    /** Crashes harder than this (m/s, speed or impact) knock the skis off. */
    skisOffSpeed: 12,
    /** How fast the body tumbles, turns per metre travelled and at most per second, and how soon the snow gets it rolling (seconds). */
    tumble: 0.13,
    tumbleMost: 2,
    gripTime: 0.35,
    /** Slower than this (m/s) it stops rolling and flops flat, over this many seconds. */
    settleSpeed: 3.5,
    flopTime: 0.5,
    /** The body: its middle above the skis, the top of a tucked head, and how thick it lies (m), and how fast it's pushed up out of the snow (m/s). */
    pivot: 0.6,
    headHeight: 1.2,
    thickness: 0.3,
    riseSpeed: 6,
    /** Getting up, you stand this clear of trunks (m) and face a way with no tree this close ahead (m). */
    standClear: 0.6,
    lookAhead: 8,
    /** Slopes under this (degrees) let you face any way; otherwise downhill, within this many degrees. */
    flatDeg: 4,
    downhillDeg: 60,
    /** Past this steepness (degrees) you get up facing this far across the hill. */
    steepDeg: 28,
    acrossDeg: 55,
    /** The crash Rewind goes back to this many seconds before it. */
    rewindBefore: 1.6,
  },
  bars: {
    /** You land on a rail or box if you come down within this many metres of its edge. */
    catchMargin: 0.4,
    /** Skis further than this off the bar, or tilted more than this, get knocked off (degrees). */
    landDeg: 35,
    tiltDeg: 42,
    friction: 0.04,
    minSpeed: 3,
    /** Balance: how fast it drifts, its wobble, and how hard holding a side corrects it. */
    instability: 1.1,
    wobble: 0.5,
    wobbleRate: 0.7,
    control: 2.2,
    offCentre: 0.5,
    /** Spin on the bar (degrees per second), and how much more unsteady it makes you. */
    spinRate: 400,
    spinUnsteady: 0.6,
    /** Falling off drops you this many metres to the side. */
    fallOffset: 0.9,
    /** …with this much sideways speed (m/s). */
    fallSpeed: 1.5,
    leanDeg: 30,
  },
};

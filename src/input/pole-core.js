// The two poles' brain, without a browser: takes finger events with the time
// each one happened, and works out the controls for each physics step.
//
// Time: events wait in a queue and count from the first step whose own time
// has reached theirs, so the same finger movements give exactly the same
// controls however often the screen draws.
//
// Held fingers: when the skier takes off, lands, gets on or off a rail,
// crashes, gets up or is moved by Rewind, every held finger goes to sleep. It
// counts as not held until it lifts, or moves touch.reArmDrag further; then
// it's a new press, with its drag measured from where it slept. Two exceptions:
// a turn held over a tiny hop carries on, and thumbs held up or down through a
// landing keep reporting that while a press combo lasts.
//
// Flip: with setFlip(true) the left half of the screen holds the skier's
// right pole, and sideways drags are mirrored with it. So sliding away from
// the middle of the screen is still "outward", and up and down don't change.
import { resetInput } from '../motion/input.js';
import { classifyPole, combinePoles, createPushRhythm, isJumpPair, isTap, pushSoftness, TINY } from './gestures.js';

/** @typedef {import('./gestures.js').Side} Side */
/** @typedef {import('./gestures.js').PoleAction} PoleAction */
/** @typedef {import('../motion/state.js').SkierState} SkierState */

/**
 * @typedef {object} PoleEvent
 * @property {'down' | 'move' | 'up' | 'cancel' | 'tap' | 'jump'} type `tap` (needs `side`) and `jump` are whole gestures from the keyboard
 * @property {number | string} id which finger
 * @property {number} x points across the screen
 * @property {number} y points down the screen
 * @property {number} time seconds, on the same clock as the steps
 * @property {Side} [side] which pole, for the keyboard (left out: which half of the screen)
 * @property {boolean} [alone] never half of a jump, and never a tap
 */

/** What a pole is doing, for the HUD and debug overlay. 'asleep' = held through a take-off or landing. @typedef {'–' | 'asleep' | PoleAction['kind'] | 'up' | 'down' | 'out' | 'in'} PoleDoing */

/**
 * @typedef {object} Finger
 * @property {Side} side
 * @property {number} startX where it touched the screen (never mirrored)
 * @property {number} startY
 * @property {-1 | 1} mirror -1 when sideways is flipped
 * @property {number} x where it is; right is the skier's right
 * @property {number} y down the screen
 * @property {number} fromX where its drag is measured from
 * @property {number} fromY
 * @property {number} downTime when it touched the screen
 * @property {number} since when its turn began building
 * @property {number} maxMove furthest it got from where it touched
 * @property {PoleAction['kind']} kind
 * @property {boolean} awake
 * @property {boolean} canTap
 * @property {boolean} canPush
 * @property {boolean} soft pressed in a pushing rhythm, so it barely steers at first
 * @property {boolean} pressing held up or down through a landing, for the press combo
 * @property {{ x: number, y: number, since: number, time: number } | null} turn the turn it was holding when a hop began
 */

/** Moving further than this in one step (metres) means Rewind or a teleport did it. */
const TELEPORT = 1.5;

/** @param {SkierState} s @returns {'snow' | 'air' | 'rail' | 'down'} */
function placeOf(s) {
  if (s.crashed || s.fallTimer > 0) return 'down';
  return s.rail >= 0 ? 'rail' : s.airborne ? 'air' : 'snow';
}

/** @param {typeof import('../config/tuning.js').tuning} tuning */
export function createPoleCore(tuning) {
  /** @type {PoleEvent[]} waiting for their step, oldest first */
  const queue = [];
  /** @type {Map<number | string, Finger>} oldest first */
  const fingers = new Map();
  /** Finished taps, waiting until they can't be half of a jump any more. @type {{ side: Side, time: number, due: number, x: number, y: number, push: boolean }[]} */
  let taps = [];
  const rhythm = createPushRhythm();
  /** The last press on each side, and whether it can still pair up into a jump. */
  const last = { left: { time: -Infinity, free: false }, right: { time: -Infinity, free: false } };
  let push = 0, jump = false;
  let place = /** @type {ReturnType<typeof placeOf>} */ ('snow');
  let px = NaN, py = NaN, pz = NaN;
  let splitX = 0, flip = false;
  /** @type {(x: number, y: number) => boolean} */
  let tapFilter = () => false;
  const status = { left: /** @type {PoleDoing} */ ('–'), right: /** @type {PoleDoing} */ ('–'), flip: false };

  /** @param {Finger} f */
  function sleep(f) {
    f.awake = false;
    f.fromX = f.x; f.fromY = f.y;
    f.kind = 'hold';
    f.canPush = f.soft = f.pressing = false;
    f.turn = null;
  }

  /** Take-offs, landings, rails, crashes and teleports since the last step. @param {number} time @param {SkierState} s */
  function noticeChange(time, s) {
    const now = placeOf(s), before = place;
    const thrown = Math.hypot(s.x - px, s.y - py, s.z - pz) > TELEPORT;
    place = now;
    px = s.x; py = s.y; pz = s.z;
    if (now === before && !thrown) {
      if (!(s.press > 0)) for (const f of fingers.values()) if (f.pressing) sleep(f);
      return;
    }
    for (const f of fingers.values()) {
      const held = f.turn;
      if (!thrown && before === 'snow' && now === 'air' && f.awake && !f.pressing) {
        const turn = { x: f.fromX, y: f.fromY, since: f.since, time };
        sleep(f);
        f.turn = turn;
      } else if (!thrown && before === 'air' && now === 'snow' && held && time - held.time <= tuning.touch.hopTime + TINY) {
        f.awake = true;
        f.fromX = held.x; f.fromY = held.y; f.since = held.since;
        f.turn = null;
      } else if (!thrown && before === 'air' && now === 'snow' && f.awake && s.press > 0) f.pressing = true;
      else sleep(f);
    }
  }

  /** @param {PoleEvent} e @param {SkierState} s */
  function press(e, s) {
    const c = tuning.touch;
    /** @type {Side} */
    const side = e.side ?? ((e.x < splitX) !== flip ? -1 : 1);
    const mirror = flip && !e.side ? -1 : 1, x = e.x * mirror;
    let since = e.time, second = false;
    for (const f of fingers.values()) {
      if (f.side !== side) continue;
      second = true;
      if (f.awake && place !== 'air') since = Math.min(since, f.since); // a new grip carries on the turn
    }
    /** @type {Finger} */
    const finger = {
      side, startX: e.x, startY: e.y, mirror, x, y: e.y, fromX: x, fromY: e.y, downTime: e.time, since, maxMove: 0,
      kind: 'hold', awake: true, canTap: !e.alone, canPush: place === 'snow' && !second,
      soft: place === 'snow' && s.speed < tuning.push.fadeSpeed && rhythm.carriesOn(side, e.time, tuning.push),
      pressing: false, turn: null,
    };
    fingers.delete(e.id);
    fingers.set(e.id, finger);
    if (e.alone) return;

    const mine = side < 0 ? last.left : last.right, other = side < 0 ? last.right : last.left;
    mine.time = e.time;
    mine.free = true;
    if (!other.free || !isJumpPair(e.time, other.time, c.jumpPair)) return;
    // Both together: a jump, not a turn. The first thumb's little turn stops here.
    jump = true;
    mine.free = other.free = false;
    taps = taps.filter((tap) => tap.time !== other.time);
    const fresh = place === 'air' && [...fingers.values()].every((f) => f.awake);
    for (const f of fingers.values()) {
      if (f.downTime === e.time || f.downTime === other.time) f.canTap = false;
      if (!fresh) sleep(f); // both pressed in the air are ready for a trick; otherwise they wait to be moved
    }
  }

  /** @param {PoleEvent} e */
  function move(e) {
    const f = fingers.get(e.id);
    if (!f) return;
    f.x = e.x * f.mirror;
    f.y = e.y;
    f.maxMove = Math.max(f.maxMove, Math.hypot(e.x - f.startX, e.y - f.startY));
    if (f.awake || Math.hypot(f.x - f.fromX, f.y - f.fromY) < tuning.touch.reArmDrag) return;
    f.awake = true; // moved on purpose: a new press, from where it slept
    f.since = e.time;
    f.turn = null;
  }

  /** @param {PoleEvent} e */
  function lift(e) {
    const f = fingers.get(e.id);
    if (!f) return;
    if (e.type === 'up') move(e);
    fingers.delete(e.id);
    if (e.type !== 'up' || !f.canTap || !isTap(e.time - f.downTime, f.maxMove, tuning.touch)) return;
    // A tap against a pole that's being held isn't pushing.
    const steering = [...fingers.values()].some((o) => o.side !== f.side && e.time - o.downTime > tuning.touch.tapTime);
    taps.push({
      side: f.side, time: f.downTime, due: Math.max(e.time, f.downTime + tuning.touch.jumpPair),
      x: f.startX, y: f.startY, push: f.canPush && !steering,
    });
  }

  /** Acts on every event whose moment has come. @param {number} time @param {SkierState} s */
  function takeEvents(time, s) {
    let n = 0;
    while (n < queue.length && queue[n].time <= time + TINY) {
      const e = queue[n++];
      if (e.type === 'down') press(e, s);
      else if (e.type === 'move') move(e);
      else if (e.type === 'jump') jump = true;
      else if (e.type === 'tap') { if (place === 'snow') push += rhythm.tap(e.side ?? 1, e.time, tuning.push); }
      else lift(e);
    }
    queue.splice(0, n);
    if (!taps.length) return;
    for (const tap of taps) {
      if (tap.due > time + TINY || tapFilter(tap.x, tap.y)) continue;
      if (tap.push) push += rhythm.tap(tap.side, tap.time, tuning.push);
    }
    taps = taps.filter((tap) => tap.due > time + TINY);
  }

  /** The finger in charge of a pole: the newest one on that side. @param {Side} side @returns {Finger | null} */
  function holding(side) {
    let found = null;
    for (const f of fingers.values()) if (f.side === side) found = f;
    return found;
  }

  /** One finger's part of the controls. @param {import('../motion/input.js').SkierInput} out @param {Finger} f @param {number} time @param {PoleAction[]} actions @returns {PoleDoing} */
  function read(out, f, time, actions) {
    if (!f.awake || place === 'down') return 'asleep';
    /** @type {PoleDoing} */
    let doing = 'hold';
    if (place !== 'snow' || f.pressing) {
      const reach = Math.max(1, tuning.rotate.dragDist);
      const part = (/** @type {number} */ d) => Math.max(-1, Math.min(1, d / reach));
      const x = part(f.x - f.fromX), y = part(f.fromY - f.y);
      if (f.side < 0) { out.lHeld = 1; out.lx = x; out.ly = y; } else { out.rHeld = 1; out.rx = x; out.ry = y; }
      const dead = tuning.rotate.deadZone;
      if (Math.abs(y) > dead && Math.abs(y) >= Math.abs(x) * tuning.rotate.diagonalRatio) doing = y > 0 ? 'up' : 'down';
      else if (Math.abs(x) > dead) doing = x * f.side > 0 ? 'out' : 'in';
    }
    if (place === 'air' || f.pressing) return doing;
    const held = time - f.since;
    const a = classifyPole(f.side, f.x - f.fromX, f.y - f.fromY, held, tuning, f.kind);
    f.kind = a.kind;
    if (f.soft && a.kind === 'hold') a.turn *= pushSoftness(held, tuning.touch);
    actions.push(a);
    return a.kind;
  }

  return {
    status,
    /** How many fingers are held on the game now. */
    get held() { return fingers.size; },
    /**
     * Something a finger did. It waits for the step its time belongs to; one that turns up late counts on the next step.
     * @param {PoleEvent} e
     */
    add(e) {
      // Keep the queue in time order, and each finger's own events in the order they came.
      let i = queue.length;
      while (i > 0 && queue[i - 1].time > e.time && queue[i - 1].id !== e.id) i--;
      const time = i > 0 ? Math.max(e.time, queue[i - 1].id === e.id ? queue[i - 1].time : e.time) : e.time;
      queue.splice(i, 0, { ...e, time });
    },
    /**
     * Controls for the next physics step. Pushes and jumps are handed out once.
     * @param {import('../motion/input.js').SkierInput} out
     * @param {number} time the moment this step stands for, seconds
     * @param {SkierState} s the skier, to notice take-offs, landings and Rewind
     */
    sample(out, time, s) {
      resetInput(out);
      noticeChange(time, s);
      takeEvents(time, s);
      /** @type {PoleAction[]} */
      const actions = [];
      const l = holding(-1), r = holding(1);
      status.left = l ? read(out, l, time, actions) : '–';
      status.right = r ? read(out, r, time, actions) : '–';
      const c = combinePoles(actions);
      out.turn = c.turn; out.sharp = c.sharp; out.drift = c.drift; out.brake = c.brake;
      out.push = push;
      out.jump = jump && place !== 'down' ? 1 : 0;
      push = 0;
      jump = false;
      return out;
    },
    /** @param {(x: number, y: number) => boolean} fn checks each tap first; true means it was used for something else */
    setTapFilter(fn) { tapFilter = fn; },
    /** Where the left and right halves meet, in CSS pixels. @param {number} x */
    setSplit(x) { splitX = x; },
    /** Swaps left and right (see the top of this file). @param {boolean} on */
    setFlip(on) {
      if (on === flip) return;
      flip = on;
      status.flip = on;
      this.cancelAll();
    },
    /** Forgets every held finger and everything still waiting, e.g. when the phone is folded or paused. */
    cancelAll() {
      queue.length = 0;
      fingers.clear();
      taps = [];
      push = 0;
      jump = false;
      last.left.free = last.right.free = false;
      rhythm.reset();
      status.left = status.right = '–';
    },
  };
}

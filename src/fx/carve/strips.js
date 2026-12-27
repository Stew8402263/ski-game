// The pieces of pressed-in track: a strip wide enough for the grooves of
// both skis and the berms beside them, laid as the skier goes. Kept in a ring (the
// oldest are used again) as plain numbers, ready to be drawn from above by
// index.js. Neighbouring pieces share their edge, so bends have no gaps.
//
// The newest bit is laid afresh each frame, right up to the skis, with a soft
// end in front; when the track stops (a jump, a crash) it simply stays.
import { createTrail } from './trail.js';
import { easeMove, reach, readMove, skiPress, stillMove } from './shape.js';
import { PRESS_SPAN, PRESS_TEXEL } from './press.js';

/** Pieces in the ring, one every 30 cm or so. */
export const PIECES = 2400;
/** Numbers a corner in each list: `place` has x, z, metres across from the middle and when it was laid; `shape` half the width, the depth, and the berms on the left and right; `ridge` the snow left standing in the middle, and how much of a track there is at all (0 at its soft ends). */
export const SIZES = { place: 4, shape: 4, ridge: 2 };
/** All of them together. */
const N = 10;
/** Seconds of skiing Rewind can look back over. */
const LOOK_BACK = 45;
/** A teleport can't look back further than one Rewind and a bit. */
const JUMP_BACK = 6;

/** @param {typeof import('../../config/tuning.js').tuning} tuning read live */
export function createStrips(tuning) {
  const C = tuning.carve, T = tuning.tracks;
  /** Corners: 0 = old left, 1 = old right, 2 = new left, 3 = new right. */
  const place = new Float32Array(PIECES * 4 * 4), shape = new Float32Array(PIECES * 4 * 4), ridge = new Float32Array(PIECES * 4 * 2);
  // Piece number n sits at n % PIECES. [oldest, head) are laid; `live` more after head are laid afresh each frame.
  let head = 0, oldest = 0, live = 0, highest = 0;
  // Changed since they were last sent to the graphics chip.
  let from = Infinity, to = -Infinity, version = 0;
  /** The last edge, the newest, and the soft end's: for the left corner then the right, its ten numbers in the lists' order. */
  const ends = new Float32Array(2 * N), fresh = new Float32Array(2 * N), tip = new Float32Array(2 * N);
  let open = false, seeking = false, rewinding = false, wasAir = false;
  let lastX = 0, lastZ = 0, beforeX = 0, beforeZ = 0, ax = 1, az = 0, drop = 0;
  const now = stillMove(), want = stillMove(), press = { half: 0, depth: 0, ridge: 0, left: 0, right: 0 };
  const trail = createTrail(), marks = { a: 0, b: 0 };

  /** @param {number} a @param {number} b */
  function changed(a, b) {
    from = Math.min(from, a); to = Math.max(to, b);
    version++;
  }

  /**
   * An edge across the track.
   * @param {Float32Array} out @param {number} x @param {number} z its middle @param {number} time @param {number} share 1, or 0 at a soft end
   */
  function edge(out, x, z, time, share) {
    skiPress(now, C, tuning.lookSnow.grooveGap, T.skidWidth, press);
    const e = reach(press.half, C.wall, C.bermWidth) + PRESS_TEXEL;
    for (let k = 0; k < 2; k++) {
      const u = k ? e : -e, p = k * N;
      out[p] = x + ax * u; out[p + 1] = z + az * u; out[p + 2] = u; out[p + 3] = time;
      out[p + 4] = press.half; out[p + 5] = press.depth; out[p + 6] = press.left; out[p + 7] = press.right;
      out[p + 8] = press.ridge; out[p + 9] = share;
    }
  }

  /** Copies an edge into the lists, or (`back`) out of them. @param {number} n the piece @param {number} end 0 = its old end, 1 = its new end @param {Float32Array} e @param {boolean} [back] */
  function copy(n, end, e, back) {
    for (let k = 0; k < 2; k++) {
      const c = (n % PIECES) * 4 + end * 2 + k, p = k * N;
      for (let i = 0; i < 4; i++) {
        if (back) { e[p + i] = place[c * 4 + i]; e[p + 4 + i] = shape[c * 4 + i]; } else { place[c * 4 + i] = e[p + i]; shape[c * 4 + i] = e[p + 4 + i]; }
      }
      if (back) { e[p + 8] = ridge[c * 2]; e[p + 9] = ridge[c * 2 + 1]; } else { ridge[c * 2] = e[p + 8]; ridge[c * 2 + 1] = e[p + 9]; }
    }
  }

  /** Writes piece number n, from one edge to the next. @param {number} n @param {Float32Array} a @param {Float32Array} b */
  function piece(n, a, b) {
    copy(n, 0, a);
    copy(n, 1, b);
    highest = Math.max(highest, n + 1);
    oldest = Math.max(oldest, highest - PIECES);
  }

  /** A soft end past the skier. @param {Float32Array} e the edge it starts from @param {number} x @param {number} z @param {number} time */
  function nose(e, x, z, time) {
    edge(tip, x + az * C.soft, z - ax * C.soft, time, 0); // forward is left of "across to the right": (az, -ax)
    piece(head + live++, e, tip);
  }

  /** Stops the track; its soft end stays. */
  function lift() {
    if (live) changed(head, head + live);
    head += live;
    live = 0;
    open = false;
  }

  return {
    lists: { place, shape, ridge },
    /** Whether they're on show ("Carved tracks" is on): set by index.js. */
    on: false,

    lift,
    /** The skier may be about to go somewhere else: a teleport, or Rewind. */
    seek() { seeking = true; },

    /**
     * Before each frame's track: if Rewind took the skier back, the track past there goes.
     * @param {import('../../skier/physics.js').SkierState} s @param {number} time @param {boolean} active false during Rewind's playback or a lift ride
     * @returns {number} how many pieces of the old ribbon had been laid by then, or -1
     */
    retrace(s, time, active) {
      if (active && !seeking) return -1;
      lift();
      const found = trail.find(s, time - (active && !rewinding ? JUMP_BACK : LOOK_BACK), marks);
      rewinding = !active && (rewinding || found);
      if (active) seeking = false; else seeking = true;
      wasAir = false;
      if (!found) return -1;
      const joins = marks.a % 1 > 0, n = Math.floor(marks.a); // see note()
      if (n < head) { changed(n, head); head = n; }
      if (joins && head - 1 >= oldest) {
        // Carry on from the last edge that's left.
        copy(head - 1, 1, ends, true);
        open = true;
        lastX = beforeX = (ends[0] + ends[N]) / 2; lastZ = beforeZ = (ends[1] + ends[N + 1]) / 2;
        const w = Math.hypot(ends[N] - ends[0], ends[N + 1] - ends[1]) || 1;
        ax = (ends[N] - ends[0]) / w; az = (ends[N + 1] - ends[1]) / w;
        nose(ends, lastX, lastZ, time);
        changed(head, head + live);
      }
      return marks.b;
    },

    /**
     * Lays track up to the skier, on the snow.
     * @param {{ x: number, z: number }} at the skier, as drawn @param {import('../../skier/physics.js').SkierState} s
     * @param {number} time seconds @param {(x: number, z: number) => number} groundAt
     */
    lay(at, s, time, groundAt) {
      if (open && Math.hypot(at.x - lastX, at.z - lastZ) > 3 + T.segmentLength * 4) lift(); // a teleport, not a slide
      const sp = Math.hypot(s.vx, s.vz);
      // Across the way you're going; standing still, the way you were (or the skis).
      if (sp > 0.3) { ax = -s.vz / sp; az = s.vx / sp; } else if (!open) { ax = Math.cos(s.heading); az = Math.sin(s.heading); }
      readMove(s, drop, C, want);
      want.impact = 0;
      if (!open) {
        Object.assign(now, want);
        now.impact = wasAir ? Math.min(1, s.airTime / C.landingAir) : 0;
        // A soft start, from a little way back.
        lastX = at.x - az * C.soft; lastZ = at.z + ax * C.soft;
        edge(ends, lastX, lastZ, time, 0);
        open = true;
      } else {
        easeMove(now, want, 1 - Math.exp(-Math.hypot(at.x - beforeX, at.z - beforeZ) / Math.max(0.01, C.ease)));
      }
      wasAir = false;
      beforeX = at.x; beforeZ = at.z;
      live = 0;
      const start = head;
      edge(fresh, at.x, at.z, time, 1);
      piece(head, ends, fresh);
      if (Math.hypot(at.x - lastX, at.z - lastZ) >= T.segmentLength) {
        head++;
        ends.set(fresh);
        lastX = at.x; lastZ = at.z;
        const g = 0.5; // how the hill falls away across the track
        drop = groundAt(at.x - ax * g, at.z - az * g) - groundAt(at.x + ax * g, at.z + az * g);
      } else live = 1;
      nose(fresh, at.x, at.z, time);
      changed(start, head + live);
    },

    /**
     * After each frame of ordinary skiing: remembers it for Rewind.
     * @param {import('../../skier/physics.js').SkierState} s @param {number} time @param {number} ribbon pieces of the old ribbon laid so far
     */
    note(s, time, ribbon) {
      wasAir = s.airborne;
      // The half says the track goes on from there.
      trail.note(s, time, head + (open ? 0.5 : 0), ribbon);
    },

    /** Nothing left (back to the top). */
    clear() {
      lift();
      oldest = head;
      trail.clear();
      wasAir = false;
      from = Infinity; to = -Infinity;
      version++;
    },

    /**
     * The pieces to draw: still alive and near the map, in one run. The map's corner is (x0, z0).
     * @param {number} x0 @param {number} z0 @param {number} time @param {{ start: number, count: number }} out
     */
    near(x0, z0, time, out) {
      const end = head + live, margin = 1.5;
      const useful = (/** @type {number} */ n) => {
        const k = ((n % PIECES) * 4 + 2) * 4, x = place[k], z = place[k + 1];
        return time - place[k + 3] < T.fadeTime && x > x0 - margin && x < x0 + PRESS_SPAN + margin && z > z0 - margin && z < z0 + PRESS_SPAN + margin;
      };
      let a = Math.max(oldest, end - PIECES), b = end;
      while (a < b && !useful(a)) a++;
      while (b > a && !useful(b - 1)) b--;
      out.start = a % PIECES; out.count = b - a;
      return out;
    },

    /** Goes up with every change. */
    get version() { return version; },
    /** Pieces changed since the last call, as one run of piece numbers, or null. @param {{ start: number, count: number }} out */
    takeChanges(out) {
      if (to <= from) return null;
      out.start = from % PIECES; out.count = Math.min(PIECES, to - from);
      from = Infinity; to = -Infinity;
      return out;
    },
    /** Pieces laid so far, less what Rewind took back. */
    get laid() { return head; },
  };
}

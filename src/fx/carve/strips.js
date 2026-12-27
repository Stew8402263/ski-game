// The pieces of pressed-in track: a strip wide enough for the grooves of
// both skis and the berms beside them, laid as the skier goes. Kept in a ring (the
// oldest are used again) as plain numbers, ready to be drawn from above by
// index.js. Neighbouring pieces share their edge, so bends have no gaps.
//
// The newest bit is laid afresh each frame, right up to the skis, with a soft
// end in front; when the track stops (a jump, a crash) it simply stays.
//
// A whole run fits: over two kilometres before the oldest goes, faded out by
// then. So that only the few near the skier are drawn, they're kept in chunks
// that each know how far they reach.
import { rough } from '../track-math.js';
import { createTrail } from './trail.js';
import { easeMove, reach, readMove, skiPress, stillMove } from './shape.js';
import { PRESS_SPAN, PRESS_TEXEL } from './press.js';

/** Pieces in a chunk, and chunks in the ring. A piece is 30 cm long, or 60 where the track runs straight. */
export const CHUNK = 64;
export const CHUNKS = 96;
export const PIECES = CHUNK * CHUNKS;
/** Over this many pieces the oldest fade out before they go. */
const FADE_OUT = 640;
/** Numbers a corner in each list: `place` has x, z, metres across from the middle and when it was laid; `shape` half the width, the depth, and the berms on the left and right; `ridge` the snow left standing in the middle, how much of a track there is at all (0 at its soft ends), and how deep the powder is. */
export const SIZES = { place: 4, shape: 4, ridge: 3 };
/** All of them together. */
const N = 11;
/** Seconds of skiing Rewind can look back over. */
const LOOK_BACK = 45;
/** A teleport can't look back further than one Rewind and a bit. */
const JUMP_BACK = 6;

/** @param {typeof import('../../config/tuning.js').tuning} tuning read live */
export function createStrips(tuning) {
  const C = tuning.carve, T = tuning.tracks;
  /** Corners: 0 = old left, 1 = old right, 2 = new left, 3 = new right. */
  const place = new Float32Array(PIECES * 4 * 4), shape = new Float32Array(PIECES * 4 * 4), ridge = new Float32Array(PIECES * 4 * 3);
  /** How far each chunk reaches: lowest x, highest x, lowest z, highest z. */
  const reaches = new Float32Array(CHUNKS * 4);
  // Piece number n sits at n % PIECES. [oldest, head) are laid; `live` more after head are laid afresh each frame.
  let head = 0, oldest = 0, live = 0;
  /** The ring has gone round, so the oldest are about to be used again. */
  let full = false;
  // Changed since they were last sent to the graphics chip.
  let from = Infinity, to = -Infinity, version = 0;
  /** The last edge, the newest, and the soft end's: for the left corner then the right, its eleven numbers in the lists' order. */
  const ends = new Float32Array(2 * N), fresh = new Float32Array(2 * N), tip = new Float32Array(2 * N);
  let open = false, seeking = false, rewinding = false, fresher = false;
  let lastX = 0, lastZ = 0, beforeX = 0, beforeZ = 0, ax = 1, az = 0, drop = 0;
  /** The way it went and how wide it was at the last edge. */
  let wayX = 1, wayZ = 0, wide = 0;
  const now = stillMove(), want = stillMove(), press = { half: 0, depth: 0, ridge: 0, left: 0, right: 0 };
  const trail = createTrail(), marks = { a: 0, b: 0 };

  /** @param {number} a @param {number} b */
  function changed(a, b) {
    from = Math.min(from, a); to = Math.max(to, b);
    version++;
  }

  /**
   * An edge across the track, at its full depth.
   * @param {Float32Array} out @param {number} x @param {number} z its middle @param {number} time
   */
  function edge(out, x, z, time) {
    skiPress(now, C, press);
    // A trench ploughed by a fall never runs quite straight.
    const f = now.fallen, half = press.half * (1 + f * 0.35 * rough(head, 1)), aside = f * T.crashWidth * 0.3 * rough(head, 2), depth = press.depth * (1 - f * 0.2 * (1 - rough(head, 3)));
    const soft = 1 + now.powder * C.powderSoft, e = reach(half, C.wall * soft, C.bermWidth * soft) + PRESS_TEXEL;
    for (let k = 0; k < 2; k++) {
      const u = k ? e : -e, p = k * N;
      out[p] = x + ax * (u + aside); out[p + 1] = z + az * (u + aside); out[p + 2] = u; out[p + 3] = time;
      out[p + 4] = half; out[p + 5] = depth; out[p + 6] = press.left; out[p + 7] = press.right;
      out[p + 8] = press.ridge; out[p + 9] = 1; out[p + 10] = now.powder;
    }
  }

  /** Copies an edge into the lists, or (`back`) out of them. @param {number} n the piece @param {number} end 0 = its old end, 1 = its new end @param {Float32Array} e @param {boolean} [back] */
  function copy(n, end, e, back) {
    for (let k = 0; k < 2; k++) {
      const c = (n % PIECES) * 4 + end * 2 + k, p = k * N;
      for (let i = 0; i < 4; i++) {
        if (back) { e[p + i] = place[c * 4 + i]; e[p + 4 + i] = shape[c * 4 + i]; } else { place[c * 4 + i] = e[p + i]; shape[c * 4 + i] = e[p + 4 + i]; }
      }
      for (let i = 0; i < 3; i++) if (back) e[p + 8 + i] = ridge[c * 3 + i]; else ridge[c * 3 + i] = e[p + 8 + i];
    }
  }

  /** Writes piece number n, from one edge to the next. @param {number} n @param {Float32Array} a @param {Float32Array} b */
  function piece(n, a, b) {
    const chunk = Math.floor(n / CHUNK), k = (chunk % CHUNKS) * 4;
    if (n % CHUNK === 0) {
      reaches[k] = reaches[k + 2] = Infinity; reaches[k + 1] = reaches[k + 3] = -Infinity;
      const gone = (chunk - CHUNKS + 1) * CHUNK;
      if (gone > oldest) { oldest = gone; full = true; }
    }
    for (const e of [a, b]) for (let i = 0; i < 2 * N; i += N) {
      reaches[k] = Math.min(reaches[k], e[i]); reaches[k + 1] = Math.max(reaches[k + 1], e[i]);
      reaches[k + 2] = Math.min(reaches[k + 2], e[i + 1]); reaches[k + 3] = Math.max(reaches[k + 3], e[i + 1]);
    }
    copy(n, 0, a);
    copy(n, 1, b);
  }

  /** A soft end: the same edge a little further along (`way` 1) or back (-1), with nothing left of it. @param {Float32Array} out @param {Float32Array} e @param {number} way */
  function fadeTo(out, e, way) {
    out.set(e);
    for (let p = 0; p < 2 * N; p += N) { out[p] += az * C.soft * way; out[p + 1] -= ax * C.soft * way; out[p + 9] = 0; } // forward is left of "across to the right": (az, -ax)
  }

  /** A soft end past the skier. @param {Float32Array} e the edge it starts from */
  function nose(e) {
    fadeTo(tip, e, 1);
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
     * @param {import('../../motion/state.js').SkierState} s @param {number} time @param {boolean} active false during Rewind's playback or a lift ride
     * @returns {number} how many pieces of the old ribbon had been laid by then, or -1
     */
    retrace(s, time, active) {
      if (active && !seeking) return -1;
      lift();
      const found = trail.find(s, time - (active && !rewinding ? JUMP_BACK : LOOK_BACK), marks);
      rewinding = !active && (rewinding || found);
      if (active) seeking = false; else seeking = true;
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
        wayX = ax; wayZ = az; wide = Infinity;
        fresher = true; // what they were doing just before doesn't count any more
        nose(ends);
        changed(head, head + live);
      }
      return marks.b;
    },

    /**
     * Lays track up to the skier, on the snow.
     * @param {{ x: number, z: number }} at the skier, as drawn @param {import('../../motion/state.js').SkierState} s
     * @param {number} time seconds @param {(x: number, z: number) => number} groundAt
     * @param {number} dent extra width left from a landing, metres @param {boolean} fallen the skier slides along without skis
     */
    lay(at, s, time, groundAt, dent, fallen) {
      if (open && Math.hypot(at.x - lastX, at.z - lastZ) > 3 + T.segmentLength * 4) lift(); // a teleport, not a slide
      const sp = Math.hypot(s.vx, s.vz);
      // Across the way you're going; standing still, the way you were (or the skis).
      if (sp > 0.3) { ax = -s.vz / sp; az = s.vx / sp; } else if (!open) { ax = Math.cos(s.heading); az = Math.sin(s.heading); }
      readMove(s, drop, dent, fallen, tuning, want);
      if (!open || fresher) Object.assign(now, want);
      else easeMove(now, want, 1 - Math.exp(-Math.hypot(at.x - beforeX, at.z - beforeZ) / Math.max(0.01, C.ease)));
      fresher = false;
      beforeX = at.x; beforeZ = at.z;
      live = 0;
      const start = head;
      edge(fresh, at.x, at.z, time);
      if (!open) {
        // A soft start, from a little way back.
        fadeTo(ends, fresh, -1);
        lastX = at.x - az * C.soft; lastZ = at.z + ax * C.soft;
        wide = Infinity;
        open = true;
      }
      piece(head, ends, fresh);
      // Longer pieces where nothing changes, so more of the run fits.
      const same = ax * wayX + az * wayZ > 0.9995 && Math.abs(now.width - wide) < 0.03 && !now.fallen;
      if (Math.hypot(at.x - lastX, at.z - lastZ) >= T.segmentLength * (same ? 2 : 1)) {
        head++;
        ends.set(fresh);
        lastX = at.x; lastZ = at.z; wayX = ax; wayZ = az; wide = now.width;
        const g = 0.5; // how the hill falls away across the track
        drop = groundAt(at.x - ax * g, at.z - az * g) - groundAt(at.x + ax * g, at.z + az * g);
      } else live = 1;
      nose(fresh);
      changed(start, head + live);
    },

    /**
     * After each frame of ordinary skiing: remembers it for Rewind.
     * @param {import('../../motion/state.js').SkierState} s @param {number} time @param {number} ribbon pieces of the old ribbon laid so far
     */
    note(s, time, ribbon) {
      // The half says the track goes on from there.
      trail.note(s, time, head + (open ? 0.5 : 0), ribbon);
    },

    /** Nothing left (back to the top). */
    clear() {
      lift();
      // On to a new chunk, so that every chunk is either wholly there or gone.
      head = oldest = Math.ceil(head / CHUNK) * CHUNK;
      full = false;
      trail.clear();
      from = Infinity; to = -Infinity;
      version++;
    },

    /**
     * The chunks to draw: still alive and reaching into the map, oldest first. The map's corner is (x0, z0).
     * @param {number} x0 @param {number} z0 @param {number} time
     * @param {{ chunks: Uint16Array, count: number, pieces: number }} out where they sit in the ring, how many, and how many pieces that is (the last chunk may not be full)
     */
    near(x0, z0, time, out) {
      const end = head + live;
      out.count = out.pieces = 0;
      for (let c = Math.floor(oldest / CHUNK); c * CHUNK < end; c++) {
        const slot = c % CHUNKS, k = slot * 4, last = Math.min(end, (c + 1) * CHUNK);
        if (reaches[k] > x0 + PRESS_SPAN || reaches[k + 1] < x0 || reaches[k + 2] > z0 + PRESS_SPAN || reaches[k + 3] < z0) continue;
        if (time - place[(((last - 1) % PIECES) * 4 + 2) * 4 + 3] >= T.fadeTime) continue;
        out.chunks[out.count++] = slot;
        out.pieces += last - c * CHUNK;
      }
      return out;
    },

    /** Laid before the first of these times: gone; after the second: untouched. Fades the oldest out before their place in the ring is needed. @param {{ x: number, y: number }} out */
    oldestFade(out) {
      const end = head + live, laidAt = (/** @type {number} */ n) => place[(n % PIECES) * 16 + 3];
      out.x = -2; out.y = -1;
      if (!full || end - oldest < 2 * FADE_OUT) return;
      const n = oldest + ((end - 1) % CHUNK) + 1;
      out.x = laidAt(n); out.y = Math.max(out.x + 1e-3, laidAt(n + FADE_OUT));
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

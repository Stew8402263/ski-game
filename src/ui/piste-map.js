// The piste map screen (map button, top right): GMA's tabletop model of the
// mountain. Drag to turn it, pinch to zoom, tap a place you've found and
// "Go here" to jump there. Runs, the gondola, places you've found and your
// records are labelled.
// Opening it pauses the run; the game draws the map instead.
import * as THREE from 'three';

/** @typedef {ReturnType<typeof import('../world/mountain/map-model.js').createMapModel>} MapModel */
/** @typedef {import('../world/mountain/explore.js').Explored} Explored */

/**
 * A name on the map. `cls` styles it (css: .map-tag). It sits at the first
 * of its spots that's free; if none is, zoom in to see it.
 * @typedef {{ text: string, cls: string, spots: { x: number, z: number }[], show?: () => boolean }} MapLabel
 */

/** Labels float this many metres above the ground, clear of the pins. */
const LABEL_RISE = 14, PIN_LABEL_RISE = 44;

/**
 * @param {object} o
 * @param {MapModel} o.model
 * @param {Explored} o.explored
 * @param {() => { x: number, z: number }} o.where the skier's spot
 * @param {() => import('../world/mountain/explore.js').Records} o.records
 * @param {MapLabel[]} o.labels names to show, most important first
 * @param {(x: number, z: number) => void} o.onGo jump to a spot
 * @param {(open: boolean) => void} o.onToggle
 * @param {() => void} o.onCredits
 */
export function createPisteMap(o) {
  const btn = /** @type {HTMLElement} */ (document.getElementById('map-btn'));
  const ui = /** @type {HTMLElement} */ (document.getElementById('map-ui'));
  const labels = /** @type {HTMLElement} */ (ui.querySelector('.map-labels'));
  const go = /** @type {HTMLElement} */ (ui.querySelector('.map-go'));
  const hint = /** @type {HTMLElement} */ (ui.querySelector('.map-hint'));
  const camera = new THREE.PerspectiveCamera(40, 1, 5, 12000);
  const ray = new THREE.Raycaster();
  let open = false;
  let yaw = 0, tilt = 0.95, dist = o.model.size * 1.25;
  /** @type {{ x: number, z: number } | null} */
  let target = null;
  /** @type {Map<number, { x: number, y: number }>} */
  const pointers = new Map();
  let pinch = 0, moved = 0, downTime = 0;

  /** @type {{ el: HTMLElement, spots: THREE.Vector3[], w: number, h: number, show: () => boolean }[]} */
  const tags = [];
  /** @param {string} text @param {string} cls @param {THREE.Vector3[]} spots @param {() => boolean} [show] */
  const tag = (text, cls, spots, show = () => true) => {
    const el = document.createElement('div');
    el.className = 'map-tag ' + cls;
    el.textContent = text;
    labels.appendChild(el);
    const t = { el, spots, w: 0, h: 0, show };
    tags.push(t);
    return t;
  };
  // Where labels would overlap, the first in the list wins.
  const youTag = tag('You', 'you', [new THREE.Vector3()]);
  const jumpTag = tag('', 'record', [new THREE.Vector3()], () => !!o.records().jump);
  const dropTag = tag('', 'record', [new THREE.Vector3()], () => !!o.records().drop);
  for (const l of o.labels) tag(l.text, l.cls, l.spots.map((p) => new THREE.Vector3(p.x, o.model.heightAt(p) + LABEL_RISE, p.z)), l.show);
  /** Puts a label over a pin. @param {typeof youTag} t @param {'you' | 'jump' | 'drop'} pin */
  const over = (t, pin) => t.spots[0].copy(o.model.markers[pin].position).setY(o.model.markers[pin].position.y + PIN_LABEL_RISE);

  function refresh() {
    o.model.paint(o.explored);
    o.model.place('you', o.where());
    youTag.el.textContent = 'You';
    over(youTag, 'you');
    const r = o.records();
    o.model.place('jump', r.jump);
    o.model.place('drop', r.drop);
    if (r.jump) { jumpTag.el.textContent = `Longest jump ${r.jump.value.toFixed(0)} m`; over(jumpTag, 'jump'); }
    if (r.drop) { dropTag.el.textContent = `Highest drop ${r.drop.value.toFixed(0)} m`; over(dropTag, 'drop'); }
    const pct = Math.round(o.explored.fraction() * 100);
    hint.textContent = `Found ${pct}% · drag to turn, pinch to zoom, tap a snowy spot to go there`;
    for (const t of tags) { t.w = t.el.offsetWidth; t.h = t.el.offsetHeight; }
  }

  /** @param {boolean} v */
  function setOpen(v) {
    open = v;
    ui.style.display = v ? 'block' : 'none';
    btn.classList.toggle('on', v);
    target = null;
    go.style.display = 'none';
    pointers.clear();
    if (v) {
      refresh();
      yaw = 0; // start looking up the mountain from the lodge, like GMA's map
    }
    o.onToggle(v);
  }
  btn.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); setOpen(!open); });
  /** @type {HTMLElement} */ (ui.querySelector('.map-close')).addEventListener('pointerdown', (e) => { e.stopPropagation(); setOpen(false); });
  /** @type {HTMLElement} */ (ui.querySelector('.map-credits')).addEventListener('pointerdown', (e) => { e.stopPropagation(); o.onCredits(); });
  go.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    if (!target) return;
    const t = target;
    setOpen(false);
    o.onGo(t.x, t.z);
  });

  const surface = /** @type {HTMLElement} */ (ui.querySelector('.map-surface'));
  surface.addEventListener('pointerdown', (e) => {
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { surface.setPointerCapture(e.pointerId); } catch { /* gone */ }
    if (pointers.size === 1) { moved = 0; downTime = performance.now(); }
    if (pointers.size === 2) pinch = spread();
  });
  surface.addEventListener('pointermove', (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    moved += Math.hypot(dx, dy);
    if (pointers.size === 1) {
      yaw -= dx * 0.006;
      tilt = Math.max(0.35, Math.min(1.45, tilt + dy * 0.004));
    } else if (pointers.size === 2) {
      const s = spread();
      if (pinch > 0 && s > 0) dist = Math.max(o.model.size * 0.25, Math.min(o.model.size * 2.5, dist * (pinch / s)));
      pinch = s;
    }
  });
  const up = (/** @type {PointerEvent} */ e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    if (pointers.size === 0 && moved < 10 && performance.now() - downTime < 400) pick(e.clientX, e.clientY);
  };
  surface.addEventListener('pointerup', up);
  surface.addEventListener('pointercancel', up);
  surface.addEventListener('wheel', (e) => { dist = Math.max(o.model.size * 0.25, Math.min(o.model.size * 2.5, dist * (1 + e.deltaY * 0.001))); }, { passive: true });

  function spread() {
    const [a, b] = [...pointers.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  }

  /** Tap: pick the spot under the finger. @param {number} x @param {number} y */
  function pick(x, y) {
    const w = window.innerWidth, h = window.innerHeight;
    ray.setFromCamera(new THREE.Vector2((x / w) * 2 - 1, -(y / h) * 2 + 1), camera);
    const hit = ray.intersectObject(o.model.top)[0];
    if (hit && o.explored.found(hit.point.x, hit.point.z)) {
      target = { x: hit.point.x, z: hit.point.z };
      go.style.display = 'block';
      o.model.place('you', target);
      youTag.el.textContent = 'Go here?';
      over(youTag, 'you');
      youTag.w = youTag.el.offsetWidth;
    } else {
      target = null;
      go.style.display = 'none';
      hint.textContent = hit ? 'You haven\'t found that spot yet. Ski there first!' : hint.textContent;
    }
  }

  const v = new THREE.Vector3();
  /** @type {number[][]} label boxes already shown this frame */
  const placed = [];
  return {
    get open() { return open; },
    setOpen,
    /** Forget fingers held on the map, e.g. when the phone is folded or rotated. */
    cancelTouches() { pointers.clear(); pinch = 0; moved = Infinity; },
    /** @param {THREE.WebGLRenderer} renderer @param {number} w @param {number} h */
    render(renderer, w, h) {
      camera.aspect = w / Math.max(1, h);
      // Tall and wide screens both need to stand farther back to fit the mountain in.
      const fit = camera.aspect < 1 ? 1 / Math.max(0.45, camera.aspect) : 1.25;
      const d = dist * fit;
      const c = o.model.center;
      camera.position.set(c.x + Math.sin(yaw) * Math.cos(tilt) * d, c.y + Math.sin(tilt) * d, c.z - Math.cos(yaw) * Math.cos(tilt) * d);
      camera.lookAt(c);
      camera.updateProjectionMatrix();
      renderer.render(o.model.scene, camera);
      placed.length = 0;
      for (const t of tags) {
        let vis = false, x = 0, y = 0;
        if (t.show()) {
          for (const at of t.spots) {
            v.copy(at).project(camera);
            x = ((v.x + 1) / 2) * w; y = ((1 - v.y) / 2) * h;
            if (v.z >= 1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1) continue;
            // The label's box: centred on x, sitting on y.
            const box = [x - t.w / 2 - 2, y - t.h - 2, x + t.w / 2 + 2, y + 2];
            vis = !placed.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1]);
            if (vis) { placed.push(box); break; }
          }
        }
        t.el.style.visibility = vis ? 'visible' : 'hidden';
        t.el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
      }
    },
  };
}

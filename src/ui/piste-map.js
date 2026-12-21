// The piste map screen (map button, top right): GMA's tabletop model of the
// mountain. Drag to turn it, pinch to zoom, tap a place you've found and
// "Go here" to jump there. Lift names and your records are labelled.
// Opening it pauses the run; the game draws the map instead.
import * as THREE from 'three';

/** @typedef {ReturnType<typeof import('../world/snowbird/map-model.js').createMapModel>} MapModel */
/** @typedef {import('../world/snowbird/explore.js').Explored} Explored */

/**
 * @param {object} o
 * @param {MapModel} o.model
 * @param {Explored} o.explored
 * @param {() => { x: number, z: number }} o.where the skier's spot
 * @param {() => import('../world/snowbird/explore.js').Records} o.records
 * @param {import('../world/snowbird/lift-line.js').LiftLine[]} o.lifts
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
  const camera = new THREE.PerspectiveCamera(40, 1, 10, 60000);
  const ray = new THREE.Raycaster();
  let open = false;
  const home = o.model.center.clone();
  let yaw = 0, tilt = 0.95, dist = o.model.size * 1.25;
  /** @type {{ x: number, z: number } | null} */
  let target = null;
  /** @type {Map<number, { x: number, y: number }>} */
  const pointers = new Map();
  let pinch = 0, moved = 0, downTime = 0;

  /** Labels: lift names at their top stations, plus markers. */
  /** @type {{ el: HTMLElement, pos: THREE.Vector3, w: number, h: number, lift: boolean, alt: THREE.Vector3[], side: string, len: number }[]} */
  const tags = [];
  /** @param {string} text @param {string} cls */
  const tag = (text, cls) => {
    const el = document.createElement('div');
    el.className = 'map-tag ' + cls;
    el.textContent = text;
    labels.appendChild(el);
    /** @type {THREE.Vector3[]} */
    const alt = [];
    const t = { el, pos: new THREE.Vector3(), w: 0, h: 0, lift: cls === 'lift', alt, side: '', len: 0 };
    tags.push(t);
    return t;
  };
  // Lifts on your side of the mountain first, then the longest. A cable lift is labelled at its top station, or
  // halfway down if that's crowded; carpets and the tunnel halfway along.
  // Where labels would still overlap, the bigger lift's wins (zoom in to see the rest).
  for (const l of [...o.lifts].sort((a, b) => b.length - a.length)) {
    const mid = new THREE.Vector3((l.bottom.x + l.top.x) / 2, Math.max(l.bottom.y, l.top.y) + 120, (l.bottom.z + l.top.z) / 2);
    if (l.style === 'cable') mid.y = (l.bottom.y + l.top.y) / 2 + 160;
    const t = tag(l.name, 'lift');
    t.side = l.side; t.len = l.length;
    if (l.style === 'cable') t.alt.push(new THREE.Vector3(l.top.x, l.top.y + 120, l.top.z), mid);
    else t.alt.push(mid);
    t.pos.copy(t.alt[0]);
  }
  const youTag = tag('You', 'you');
  const jumpTag = tag('', 'record');
  const dropTag = tag('', 'record');

  function refresh() {
    o.model.paint(o.explored);
    const me = o.where();
    o.model.place('you', me);
    youTag.pos.set(me.x, 0, me.z).setY(o.model.markers.you.position.y + 200);
    const r = o.records();
    o.model.place('jump', r.jump);
    o.model.place('drop', r.drop);
    jumpTag.el.style.display = r.jump ? '' : 'none';
    dropTag.el.style.display = r.drop ? '' : 'none';
    if (r.jump) { jumpTag.el.textContent = `Longest jump ${r.jump.value.toFixed(0)} m`; jumpTag.pos.copy(o.model.markers.jump.position).setY(o.model.markers.jump.position.y + 200); }
    if (r.drop) { dropTag.el.textContent = `Highest drop ${r.drop.value.toFixed(0)} m`; dropTag.pos.copy(o.model.markers.drop.position).setY(o.model.markers.drop.position.y + 200); }
    const pct = Math.round(o.explored.fraction() * 100);
    hint.textContent = `Found ${pct}% · drag to turn, pinch to zoom, tap a snowy spot to go there`;
    for (const t of tags) { t.w = t.el.offsetWidth; t.h = t.el.offsetHeight; }
  }

  /** Which side of the mountain you're on: the side of the nearest lift station. */
  function sideOf(/** @type {{ x: number, z: number }} */ me) {
    let best = Infinity, side = 'front';
    for (const l of o.lifts) {
      for (const st of [l.bottom, l.top]) {
        const d = Math.hypot(st.x - me.x, st.z - me.z);
        if (d < best) { best = d; side = l.side; }
      }
    }
    return side;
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
      const me = o.where();
      // Start looking up the mountain from the base, like GMA's map, or
      // across Mineral Basin from the south when you're on the back side.
      const side = sideOf(me);
      yaw = side === 'back' ? Math.PI : 0;
      const rank = (/** @type {typeof tags[number]} */ t) => (t.lift ? (t.side === side ? 0 : 1) : 2);
      tags.sort((a, b) => rank(a) - rank(b) || b.len - a.len);
      o.model.center.x = (home.x * 2 + me.x) / 3;
      o.model.center.z = (home.z * 2 + me.z) / 3;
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
      youTag.pos.copy(o.model.markers.you.position).setY(o.model.markers.you.position.y + 200);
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
      // Tall screens need to stand farther back to fit the mountain in.
      const fit = camera.aspect < 1 ? 1 / Math.max(0.45, camera.aspect) : 1;
      const d = dist * fit;
      const c = o.model.center;
      camera.position.set(c.x + Math.sin(yaw) * Math.cos(tilt) * d, c.y + Math.sin(tilt) * d, c.z - Math.cos(yaw) * Math.cos(tilt) * d);
      camera.lookAt(c);
      camera.updateProjectionMatrix();
      renderer.render(o.model.scene, camera);
      placed.length = 0;
      for (const t of tags) {
        let vis = false, x = 0, y = 0;
        for (const at of t.lift ? t.alt : [t.pos]) {
          v.copy(at).project(camera);
          x = ((v.x + 1) / 2) * w; y = ((1 - v.y) / 2) * h;
          vis = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1;
          if (!vis || !t.lift) break;
          // The label's box: centred on x, sitting on y.
          const box = [x - t.w / 2 - 2, y - t.h - 2, x + t.w / 2 + 2, y + 2];
          vis = !placed.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1]);
          if (vis) { placed.push(box); break; }
        }
        t.el.style.visibility = vis && t.el.style.display !== 'none' ? 'visible' : 'hidden';
        t.el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
      }
    },
  };
}

// Runs inside the game's page for perf.mjs (checks only): counts what the game
// asks of the graphics chip in each frame, and skis a line like a person would
// while timing the game's own code with the real clock.

/** Before the game loads: watches the calls that can hold a frame up. */
export function watchGl() {
  const w = /** @type {any} */ (window), gl = /** @type {any} */ (WebGL2RenderingContext.prototype);
  const c = w.__gl = { links: 0, bytes: 0, uploads: 0, made: 0, draws: 0, views: new Set() };
  w.__real = () => Performance.prototype.now.call(performance);
  const wrap = (/** @type {string} */ name, /** @type {(a: any[]) => void} */ note) => {
    const real = gl[name];
    gl[name] = function watched(/** @type {any[]} */ ...a) { note(a); return real.apply(this, a); };
  };
  const size = (/** @type {any[]} */ a) => {
    const d = a.find((v) => ArrayBuffer.isView(v));
    return d ? d.byteLength : 0;
  };
  wrap('linkProgram', () => { c.links++; });
  wrap('viewport', (a) => { if (c.views) c.views.add(`${a[2]}x${a[3]}`); });
  for (const n of ['texSubImage2D', 'texImage2D']) wrap(n, (a) => { c.uploads++; c.bytes += size(a); });
  wrap('bufferSubData', (a) => { c.uploads++; c.bytes += a[4] ? a[4] * a[2].BYTES_PER_ELEMENT : size(a); });
  wrap('bufferData', (a) => { c.made++; c.bytes += size(a) || (typeof a[1] === 'number' ? a[1] : 0); });
  for (const n of ['texStorage2D', 'renderbufferStorage', 'renderbufferStorageMultisample']) wrap(n, () => { c.made++; });
  for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
    const real = gl[n];
    gl[n] = function draw(/** @type {any[]} */ ...a) { c.draws++; if (!w.__skip) real.apply(this, a); };
  }
}

/** Once it has loaded: thumbs, and `__frame`, which runs one frame and notes what it cost. */
export function setUp() {
  const w = /** @type {any} */ (window), c = w.__gl, canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('game'));
  w.__touch = (/** @type {string} */ type, /** @type {number} */ side) => canvas.dispatchEvent(new PointerEvent(type, {
    pointerId: side < 0 ? 11 : 12, pointerType: 'touch', isPrimary: side < 0, bubbles: true, cancelable: true,
    clientX: innerWidth * (side < 0 ? 0.2 : 0.8), clientY: innerHeight * 0.75,
  }));
  w.__log = [];
  w.__skip = true; // the slow software drawing
  w.__frame = (/** @type {string} */ what, ms = 1000 / 60) => {
    const links = c.links, bytes = c.bytes, made = c.made, t = w.__real();
    w.__advance(ms, ms);
    const s = w.__probe();
    w.__log.push({ what, ms: w.__real() - t, links: c.links - links, kb: (c.bytes - bytes) / 1024, made: c.made - made, across: Math.round(-s.x), down: Math.round(-s.z) });
  };
}

/** Skis a line, a frame at a time. @param {{ src: string, line: { x: number, z: number }[], limit: number, what: string, from: boolean }} o */
export function ski(o) {
  const w = /** @type {any} */ (window), touch = w.__touch, dt = 1 / 60;
  const pilot = new Function(`return ${o.src}`)()(o.line);
  if (o.from) w.__probePlay.goTo(o.line[0].x, o.line[0].z);
  let side = 0, foot = 1, pushed = -9, jumped = -9, crashes = 0, was = false, flights = 0, fly = false;
  for (let time = 0; time < o.limit && !pilot.done && !w.__probePlay.riding.lift; time += dt) {
    const s = w.__probe();
    let want = pilot.steer(s);
    if (s.fallTimer > 0) want = 0;
    if (want !== side) {
      if (side) touch('pointerup', side);
      if (want) touch('pointerdown', want);
      side = want;
    }
    if (!side && s.speed < 5 && !s.airborne && s.fallTimer <= 0 && time - pushed > 0.35) {
      foot = -foot; pushed = time; touch('pointerdown', foot); touch('pointerup', foot);
    } else if (!side && !s.airborne && s.speed > 8 && time - jumped > 5) {
      jumped = time; touch('pointerdown', -1); touch('pointerdown', 1); w.__frame(o.what); touch('pointerup', -1); touch('pointerup', 1);
    }
    w.__frame(o.what);
    if (s.fallTimer > 0 && !was) crashes++;
    was = s.fallTimer > 0;
    if (s.airborne && !fly) flights++;
    fly = s.airborne;
  }
  if (side) touch('pointerup', side);
  return { crashes, flights, lift: !!w.__probePlay.riding.lift };
}

/** Before the game loads: keeps a list of everything held in graphics memory, with its size. */
export function watchMemory() {
  const w = /** @type {any} */ (window), gl = /** @type {any} */ (WebGL2RenderingContext.prototype);
  /** @type {Map<any, { kind: string, what: string, bytes: number }>} */ const held = w.__held = new Map();
  let unit = 0;
  /** @type {Record<string, any>} */ const bound = {};
  const G = WebGL2RenderingContext;
  /** @type {Record<number, [string, number]>} */
  const formats = {
    [G.RGBA8]: ['RGBA8', 4], [G.SRGB8_ALPHA8]: ['SRGB8', 4], [G.R32F]: ['R32F', 4], [G.RG16F]: ['RG16F', 4], [G.RGBA16F]: ['RGBA16F', 8],
    [G.DEPTH_COMPONENT24]: ['DEPTH24', 4], [G.DEPTH_COMPONENT16]: ['DEPTH16', 2], [G.DEPTH_COMPONENT32F]: ['DEPTH32F', 4], [G.DEPTH24_STENCIL8]: ['DEPTH24S8', 4], [G.R8]: ['R8', 1],
  };
  const wrap = (/** @type {string} */ name, /** @type {(a: any[]) => void} */ note) => { const real = gl[name]; gl[name] = function watched(/** @type {any[]} */ ...a) { const r = real.apply(this, a); if (this.canvas?.id === 'game') note(a); return r; }; };
  wrap('activeTexture', (a) => { unit = a[0]; });
  wrap('bindTexture', (a) => { bound[`${unit},${a[0]}`] = a[1]; });
  wrap('texStorage2D', ([target, levels, format, x, y]) => {
    const [name, size] = formats[format] || [`format ${format}`, 4], faces = target === G.TEXTURE_CUBE_MAP ? 6 : 1;
    let bytes = 0;
    for (let l = 0; l < levels; l++) bytes += Math.max(1, x >> l) * Math.max(1, y >> l) * size * faces;
    held.set(bound[`${unit},${target}`], { kind: 'texture', what: `${name} ${x} × ${y}${faces > 1 ? ' cube' : ''}${levels > 1 ? ', smaller copies' : ''}`, bytes });
  });
  wrap('texImage2D', (a) => { if (a.length >= 9) { const [name, size] = formats[a[2]] || [`format ${a[2]}`, 4]; held.set(bound[`${unit},${a[0]}`], { kind: 'texture', what: `${name} ${a[3]} × ${a[4]}`, bytes: a[3] * a[4] * size }); } });
  let rb = /** @type {any} */ (null);
  wrap('bindRenderbuffer', (a) => { rb = a[1]; });
  const store = (/** @type {number} */ n, /** @type {number} */ format, /** @type {number} */ x, /** @type {number} */ y) => { const [name, size] = formats[format] || [`format ${format}`, 4]; held.set(rb, { kind: 'picture', what: `${name} ${x} × ${y}${n ? `, ${n} samples` : ''}`, bytes: x * y * size * Math.max(1, n) }); };
  wrap('renderbufferStorage', (a) => store(0, a[1], a[2], a[3]));
  wrap('renderbufferStorageMultisample', (a) => store(a[1], a[2], a[3], a[4]));
  /** @type {Record<number, any>} */ const buffers = {};
  wrap('bindBuffer', (a) => { buffers[a[0]] = a[1]; });
  wrap('bufferData', (a) => { held.set(buffers[a[0]], { kind: 'buffer', what: 'buffers', bytes: typeof a[1] === 'number' ? a[1] : a[1].byteLength }); });
  for (const n of ['deleteTexture', 'deleteRenderbuffer', 'deleteBuffer']) wrap(n, (a) => { held.delete(a[0]); });
}

/**
 * One frame after the screen has changed: is everything the right size and shape?
 * @param {string} was the skier before it, as text @param {boolean} paused it should be waiting now
 * @param {boolean} resumed it was waiting before, so this is the first frame back and time hasn't moved yet
 * @param {boolean} riding on the gondola, which carries the skier along at its own speed
 */
export function checkScreen(was, paused, resumed, riding) {
  const w = /** @type {any} */ (window), bad = /** @type {string[]} */ ([]), want = (/** @type {boolean} */ ok, /** @type {string} */ what) => { if (!ok) bad.push(what); };
  const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('game')), r = w.__probeRenderer, cam = w.__probeCam();
  const ratio = r.getPixelRatio(), W = Math.floor(innerWidth * ratio), H = Math.floor(innerHeight * ratio), views = w.__gl.views;
  want(canvas.width === W && canvas.height === H, `the picture is ${canvas.width} × ${canvas.height}, not ${W} × ${H}`);
  want(Math.abs(cam.aspect - innerWidth / innerHeight) < 1e-6 && Math.abs(cam.projectionMatrix.elements[5] / cam.projectionMatrix.elements[0] - cam.aspect) < 1e-6, `the camera's shape is ${cam.aspect}`);
  want(views.has(`${W}x${H}`) && views.has(`${Math.round(W / 4)}x${Math.round(H / 4)}`), `drew at ${[...views]}`);
  want([...views].every((v) => [`${W}x${H}`, `${Math.round(W / 4)}x${Math.round(H / 4)}`].includes(v) || /^(1024|1536|2048)x/.test(v)), `drew at an old size: ${[...views]}`);
  // The sun's shadows cover the ground in view.
  let sun = /** @type {any} */ (null);
  w.__probeScene.traverse((/** @type {any} */ o) => { if (o.isDirectionalLight) sun = o; });
  const box = sun.shadow.camera;
  box.updateMatrixWorld();
  for (const [x, y] of [[-1, -1], [1, -1], [0, 0]]) {
    const d = cam.position.clone().set(x, y, 0.5).unproject(cam).sub(cam.position).normalize(), p = cam.position.clone();
    for (let i = 0; i < 1200 && p.y > w.__probeGround(p.x, p.z); i++) p.addScaledVector(d, 0.1);
    if (p.distanceTo(cam.position) > 110) continue; // past where shadows reach
    p.project(box);
    want(Math.abs(p.x) <= 1 && Math.abs(p.y) <= 1, `no shadows at the screen's ${x}, ${y}`);
  }
  // The skier carries on as if nothing had happened.
  const s = w.__probe(), b = JSON.parse(was), speed = Math.hypot(b.vx, b.vy, b.vz), moved = Math.hypot(s.x - b.x, s.y - b.y, s.z - b.z);
  if (paused) want(moved === 0, 'moved while the phone was sideways');
  else {
    want(resumed || moved > 0, 'stood still for a frame');
    want(moved < (riding ? 1 : speed / 60 * 1.5 + 0.15), `jumped ${moved.toFixed(2)} m`);
    want(Math.abs(Math.hypot(s.vx, s.vy, s.vz) - speed) < 1.5 || s.fallTimer > 0 || !s.airborne === b.airborne, `speed went from ${speed} to ${Math.hypot(s.vx, s.vy, s.vz)}`);
    if (b.airborne && s.airborne) {
      want(resumed ? s.airTime === b.airTime : s.airTime > b.airTime, `air time went from ${b.airTime} to ${s.airTime}`);
      const turned = 2 * Math.acos(Math.min(1, Math.abs(s.qx * b.qx + s.qy * b.qy + s.qz * b.qz + s.qw * b.qw)));
      want(turned < 0.5, `turned ${turned.toFixed(2)} at once in the air`);
    }
  }
  want(!w.__probePoles().held, 'a thumb was still held');
  return bad;
}

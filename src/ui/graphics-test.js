// The hidden Graphics Test panel: hold the pause button to open it. Shows how
// fast the game draws and has an on/off switch for each graphics technique.
// While the full panel is up the skier waits, so you can compare before and
// after from one spot. Two tabs share it: the deep powder upgrade's switches,
// and the rest. "Ski" shrinks it to a small counter that stays up.
import { TECHNIQUES, POWDER_SWITCHES, SKY_PRESETS, saveGraphics } from '../core/graphics.js';
import { QUALITY_LEVELS } from '../core/quality-steps.js';

/** Seconds between updates of the numbers. */
const REFRESH = 0.5;

/**
 * @param {object} o
 * @param {string} o.version
 * @param {import('../core/graphics.js').Graphics} o.graphics changed live
 * @param {ReturnType<typeof import('../core/frame-stats.js').createFrameStats>} o.stats
 * @param {() => string} o.describe lines about the quality level, for Copy results
 * @param {() => { layout: string, res: string, draws: number, tris: number, quality: string, ratio: number }} o.now
 * @param {() => void} o.onChange a live switch changed
 * @param {() => void} o.onRestart a switch changed that needs the world rebuilt
 * @param {() => void} o.onOpen
 */
export function createGraphicsTest(o) {
  const { graphics, stats } = o;
  const el = document.createElement('div');
  el.id = 'graphics-test';
  const yes = TECHNIQUES.map((t) => `<div class="gt-row" data-tab="${POWDER_SWITCHES.includes(t.id) ? 'powder' : 'base'}"><span>${t.label}${t.reload ? ' <i>restarts</i>' : t.id === 'rays' ? ' <i>needs Real sky</i>' : ''}</span>${t.ready
    ? `<button class="gt-switch" role="switch" data-tech="${t.id}" aria-label="${t.label}"><b></b></button>` : '<i>not built yet</i>'}</div>`).join('');
  el.innerHTML = `
    <div class="gt-head"><div class="gt-seg gt-tabs"><button data-show="powder">Powder</button><button data-show="base">Graphics</button></div><button data-act="ski">Ski</button><button data-act="close" aria-label="Close">✕</button></div>
    <div class="gt-nums"></div>
    <div class="gt-body">
      <div class="gt-row gt-quality" data-tab="base"><span>Quality</span><div class="gt-seg">${QUALITY_LEVELS.map((q) => `<button data-quality="${q.id}">${q.label}</button>`).join('')}</div></div>
      <div class="gt-row gt-sky"><span>Time of day</span><div class="gt-seg">${SKY_PRESETS.map((p) => `<button data-sky="${p.id}">${p.label}</button>`).join('')}</div></div>${yes}
    </div>
    <div class="gt-foot"><button data-act="copy">Copy results</button><button data-act="reset">Restart counting</button></div>`;
  document.body.appendChild(el);
  const body = /** @type {HTMLElement} */ (el.querySelector('.gt-body'));
  /** @param {string} tab 'powder' or 'base' */
  function show(tab) {
    for (const r of el.querySelectorAll('[data-tab]')) /** @type {HTMLElement} */ (r).hidden = /** @type {HTMLElement} */ (r).dataset.tab !== tab;
    for (const b of el.querySelectorAll('[data-show]')) b.classList.toggle('on', /** @type {HTMLElement} */ (b).dataset.show === tab);
    body.scrollTop = 0;
    more();
  }
  /** Fades the bottom edge while there's more to scroll to. */
  const more = () => body.classList.toggle('more', body.scrollTop + body.clientHeight < body.scrollHeight - 4);
  body.addEventListener('scroll', more, { passive: true });
  show('powder');
  const nums = /** @type {HTMLElement} */ (el.querySelector('.gt-nums'));
  const pill = document.createElement('button');
  pill.id = 'graphics-pill';
  document.body.appendChild(pill);

  /** @type {'closed' | 'open' | 'pill'} */
  let state = 'closed';
  let since = Infinity;

  /** @param {'closed' | 'open' | 'pill'} s */
  function set(s) {
    state = s;
    el.classList.toggle('open', s === 'open');
    pill.classList.toggle('open', s === 'pill');
    since = Infinity;
    if (s === 'open') { refresh(); draw(); o.onOpen(); }
  }
  function refresh() {
    for (const b of el.querySelectorAll('[data-tech]')) {
      const on = graphics[/** @type {import('../core/graphics.js').TechniqueId} */ (/** @type {HTMLElement} */ (b).dataset.tech)];
      b.classList.toggle('on', on);
      b.setAttribute('aria-checked', String(on));
    }
    for (const b of el.querySelectorAll('[data-sky]')) b.classList.toggle('on', /** @type {HTMLElement} */ (b).dataset.sky === graphics.skyPreset);
    for (const b of el.querySelectorAll('[data-quality]')) b.classList.toggle('on', /** @type {HTMLElement} */ (b).dataset.quality === graphics.quality);
    /** @type {HTMLElement} */ (el.querySelector('.gt-sky')).style.display = TECHNIQUES.some((t) => t.id === 'sky' && t.ready) ? '' : 'none';
  }
  function draw() {
    const n = o.now(), t = stats.totals(n.layout);
    pill.textContent = `${stats.fps.toFixed(0)} fps · ${stats.slow.toFixed(0)} ms`;
    if (state !== 'open') return;
    more();
    nums.textContent = `${stats.fps.toFixed(0)} fps   slowest frame ${t.slowest.toFixed(0)} ms\n${n.draws} draw calls   ${Math.round(n.tris / 1000)}k triangles\n${n.res}   ×${+n.ratio.toFixed(2)}`;
  }

  function results() {
    const n = o.now();
    const on = TECHNIQUES.filter((t) => t.ready).map((t) => `${t.id} ${graphics[t.id] ? 'on' : 'OFF'}`).join(', ');
    return [`Ski game graphics test, version ${o.version}`, `Switches: ${on || 'none built yet'}; sky ${graphics.skyPreset}`,
      ...stats.lines(), `Quality: ${n.quality}`, o.describe(), `Device ratio ${window.devicePixelRatio}, ${navigator.userAgent}`].join('\n');
  }
  function copy() {
    const text = results(), btn = /** @type {HTMLElement} */ (el.querySelector('[data-act="copy"]'));
    const byHand = () => { // the clipboard is blocked: show the text to copy by hand
      const box = /** @type {HTMLElement} */ (document.getElementById('copy-box'));
      const area = /** @type {HTMLTextAreaElement} */ (box.querySelector('textarea'));
      area.value = text;
      box.style.display = 'flex';
      area.focus();
      area.select();
    };
    if (!navigator.clipboard?.writeText) { byHand(); return; }
    navigator.clipboard.writeText(text).then(() => {
      btn.textContent = 'Copied!';
      setTimeout(() => { btn.textContent = 'Copy results'; }, 1500);
    }, byHand);
  }

  for (const e of [el, pill]) for (const type of ['pointerdown', 'touchmove']) e.addEventListener(type, (ev) => ev.stopPropagation());
  pill.addEventListener('click', () => set('open'));
  el.addEventListener('click', (e) => {
    const b = /** @type {HTMLElement | null} */ (/** @type {Element} */ (e.target).closest('button'));
    if (!b) return;
    const tech = TECHNIQUES.find((t) => t.id === b.dataset.tech);
    if (tech) graphics[tech.id] = !graphics[tech.id];
    if (b.dataset.sky) graphics.skyPreset = /** @type {import('../core/graphics.js').SkyPreset} */ (b.dataset.sky);
    if (b.dataset.quality) graphics.quality = /** @type {import('../core/quality-steps.js').QualityLevel} */ (b.dataset.quality);
    if (tech || b.dataset.sky || b.dataset.quality) {
      saveGraphics(graphics);
      stats.reset(); // numbers from before and after a change never mix
      refresh();
      if (tech?.reload) o.onRestart(); else o.onChange();
    }
    if (b.dataset.show) show(b.dataset.show);
    if (b.dataset.act === 'close') set('closed');
    if (b.dataset.act === 'ski') { stats.reset(); set('pill'); }
    if (b.dataset.act === 'copy') copy();
    if (b.dataset.act === 'reset') { stats.reset(); draw(); }
  });

  return {
    open() { set('open'); },
    /** The full panel is up: the skier waits. */
    get holding() { return state === 'open'; },
    results,
    /** Each drawn frame. @param {number} frameTime */
    update(frameTime) {
      if (state === 'closed') return;
      since += frameTime;
      if (since < REFRESH) return;
      since = 0;
      draw();
    },
  };
}

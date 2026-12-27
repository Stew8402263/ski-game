// The tuning panel: a lil-gui slider for every feel number, opened with the
// sliders button in the top-right corner. Changes apply live, are saved on
// the phone, and "Copy values" copies the changed numbers to paste to Claude.
// Folder names like "Look › Shadows" go inside an outer "Look" folder, and
// colours (step 0) get a colour picker.
import GUI from 'lil-gui';
import { getPath, setPath, changedValues, save, isColorRange, folderPath, valuesForCopy } from '../config/tuning-store.js';

/**
 * @param {object} opts
 * @param {typeof import('../config/tuning.js').tuning} opts.tuning
 * @param {typeof import('../config/tuning.js').tuning} opts.defaults
 * @param {Record<string, [number, number, number, string]>} opts.ranges
 * @param {Record<string, string>} opts.groupLabels
 * @param {string} opts.version
 * @param {() => void} opts.onSlopeChange called after a slope number changes
 * @param {() => void} opts.onBackToTop
 */
export function createTuningPanel(opts) {
  const { tuning, defaults, ranges, groupLabels, version } = opts;
  const btn = /** @type {HTMLElement} */ (document.getElementById('tune-btn'));
  const panel = /** @type {HTMLElement} */ (document.getElementById('tune-panel'));
  const copyBox = /** @type {HTMLElement} */ (document.getElementById('copy-box'));
  const copyText = /** @type {HTMLTextAreaElement} */ (copyBox.querySelector('textarea'));
  const copyClose = /** @type {HTMLElement} */ (copyBox.querySelector('button'));

  const gui = new GUI({ container: panel, title: `Tuning  v${version}` });

  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let slopeTimer;
  function slopeChanged() {
    clearTimeout(slopeTimer);
    slopeTimer = setTimeout(opts.onSlopeChange, 250);
  }
  const persist = () => save(changedValues(tuning, defaults, ranges));

  const actions = {
    copy() { copyValues(); },
    reset() {
      for (const path of Object.keys(ranges)) {
        const v = getPath(defaults, path);
        if (typeof v === 'number') setPath(tuning, path, v);
      }
      for (const c of gui.controllersRecursive()) c.updateDisplay();
      save({});
      opts.onSlopeChange();
    },
    top() { opts.onBackToTop(); },
    close() { setOpen(false); },
  };
  const copyCtl = gui.add(actions, 'copy').name('📋 Copy values');
  gui.add(actions, 'top').name('⬆️ Back to top');
  gui.add(actions, 'reset').name('↩️ Reset to defaults');

  /** @type {Record<string, GUI>} folders by label (groups with the same label share one) */
  const folders = {};
  /** @type {Record<string, GUI>} outer folders by name */
  const outer = {};
  /** @param {string} group */
  function folderFor(group) {
    const label = groupLabels[group] || group;
    if (folders[label]) return folders[label];
    const [parent, name] = folderPath(label);
    if (parent && !outer[parent]) {
      outer[parent] = gui.addFolder(parent);
      outer[parent].close();
    }
    const f = (parent ? outer[parent] : gui).addFolder(name);
    f.close();
    return (folders[label] = f);
  }
  for (const [path, range] of Object.entries(ranges)) {
    const [min, max, step, label] = range;
    const group = path.split('.')[0];
    const obj = /** @type {Record<string, any>} */ (tuning)[group];
    const key = path.split('.')[1];
    if (!obj || typeof obj[key] !== 'number') continue;
    const folder = folderFor(group);
    const ctl = (isColorRange(range) ? folder.addColor(obj, key) : folder.add(obj, key, min, max, step)).name(label);
    ctl.onChange(persist);
    if (group === 'slope' || group === 'jumps' || group === 'park') ctl.onFinishChange(slopeChanged);
  }
  gui.add(actions, 'close').name('✕ Close panel');

  /** @param {() => void} [copied] called when it worked */
  function copyValues(copied) {
    const text = JSON.stringify({ version, changed: valuesForCopy(changedValues(tuning, defaults, ranges), ranges) }, null, 2);
    const done = () => {
      copied?.();
      copyCtl.name('✅ Copied!');
      setTimeout(() => copyCtl.name('📋 Copy values'), 1500);
    };
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).then(done, () => showCopyBox(text));
    } else {
      showCopyBox(text);
    }
  }

  /** Fallback when the clipboard is blocked: show the text to copy by hand. @param {string} text */
  function showCopyBox(text) {
    copyText.value = text;
    copyBox.style.display = 'flex';
    copyText.focus();
    copyText.select();
  }
  copyClose.addEventListener('click', () => { copyBox.style.display = 'none'; });

  let open = false;
  /** @param {boolean} o */
  function setOpen(o) {
    open = o;
    panel.style.display = o ? 'block' : 'none';
    btn.classList.toggle('on', o);
  }
  btn.addEventListener('click', () => setOpen(!open));
  setOpen(false);

  return {
    get open() { return open; },
    setOpen,
    /** Shows values changed elsewhere (the big sliders in the pause menu). */
    refresh() { for (const c of gui.controllersRecursive()) c.updateDisplay(); },
    /** Copies every changed number, ready to paste. */
    copy: copyValues,
    /** Saves the changed values on the phone. */
    persist,
  };
}

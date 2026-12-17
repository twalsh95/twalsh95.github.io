/* Small DOM helpers shared by the Cocktail Lab views. */

/* h('div', { class: 'x', onclick: fn, 'aria-label': '...' }, child, 'text', [more]) */
export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else if (k === 'checked' || k === 'selected' || k === 'disabled' || k === 'hidden') el[k] = !!v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  append(el, children);
  return el;
}

function append(el, kids) {
  for (const c of kids) {
    if (c === null || c === undefined || c === false) continue;
    if (Array.isArray(c)) append(el, c);
    else el.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

export function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }

/* Parse "1.5", "3/4", "1 1/2", "1½", ".75". Returns NaN if it can't. */
const VULGAR = { '¼': 0.25, '½': 0.5, '¾': 0.75, '⅛': 0.125, '⅜': 0.375, '⅝': 0.625, '⅞': 0.875, '⅓': 1 / 3, '⅔': 2 / 3 };
export function parseAmount(str) {
  let s = String(str == null ? '' : str).trim().replace(',', '.');
  if (!s) return NaN;
  let extra = 0;
  const last = s.slice(-1);
  if (VULGAR[last] !== undefined) { extra = VULGAR[last]; s = s.slice(0, -1).trim(); if (!s) return extra; }
  const parts = s.split(/\s+/);
  let total = 0;
  for (const p of parts) {
    if (/^\d+\/\d+$/.test(p)) { const [a, b] = p.split('/').map(Number); if (!b) return NaN; total += a / b; }
    else if (/^\d*\.?\d+$/.test(p)) total += Number(p);
    else return NaN;
  }
  return total + extra;
}

export function uid(prefix = 'r') {
  return prefix + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
}

export function fmt(n, d = 1) {
  if (!isFinite(n)) return '–';
  return Number(n).toFixed(d);
}

let toastTimer = null;
export function toast(msg) {
  let el = document.getElementById('cl-toast');
  if (!el) {
    el = h('div', { id: 'cl-toast', class: 'cl-toast', role: 'status', 'aria-live': 'polite' });
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-on'), 2600);
}

/* Save a JSON object as a file. */
export function downloadJson(filename, obj) {
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: filename });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* Ask for a .json file and parse it. Resolves null if cancelled. */
export function pickJsonFile() {
  return new Promise((resolve, reject) => {
    const input = h('input', { type: 'file', accept: 'application/json,.json', hidden: true });
    input.addEventListener('change', () => {
      const f = input.files && input.files[0];
      input.remove();
      if (!f) return resolve(null);
      const reader = new FileReader();
      reader.onload = () => { try { resolve(JSON.parse(String(reader.result))); } catch (e) { reject(new Error('That file is not valid JSON.')); } };
      reader.onerror = () => reject(new Error('Could not read the file.'));
      reader.readAsText(f);
    });
    document.body.appendChild(input);
    input.click();
  });
}

/* Labelled form field. */
export function field(label, control, hint) {
  const id = control.id || uid('f');
  control.id = id;
  return h('div', { class: 'cl-field' },
    h('label', { for: id }, label),
    control,
    hint ? h('p', { class: 'cl-hint' }, hint) : null);
}

export function select(options, value, props = {}) {
  return h('select', props, Object.entries(options).map(([v, label]) =>
    h('option', { value: v, selected: v === value }, typeof label === 'string' ? label : label.label)));
}

export function slug(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'drink';
}

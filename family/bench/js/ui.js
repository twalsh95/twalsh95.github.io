/* Small DOM helpers for Bench. */

/* h('div', { class: 'x', onclick: fn, 'aria-label': '...' }, child, 'text', [more]) */
export function h(tag, props, ...children) {
  const el = tag === 'svg' || tag === 'path' ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.setAttribute('class', v);
    else if (k === 'text') el.textContent = v;
    else if (k === 'html') el.innerHTML = v;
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
    if (c === null || c === undefined || c === false || c === '') continue;
    if (Array.isArray(c)) append(el, c);
    else el.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

export function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }

export function uid(prefix = 'x') {
  return prefix + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
}

export function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function fmtDate(iso, opts = { month: 'short', day: 'numeric', year: 'numeric' }) {
  if (!iso) return '';
  const d = new Date(String(iso).length === 10 ? iso + 'T12:00:00' : iso);
  return isNaN(d) ? '' : d.toLocaleDateString(undefined, opts);
}

export function money(n, cur = '$') {
  if (!isFinite(n)) return '–';
  return cur + (Math.round(n * 100) / 100).toFixed(2);
}

let toastTimer = null;
export function toast(msg) {
  let el = document.getElementById('bn-toast');
  if (!el) {
    el = h('div', { id: 'bn-toast', class: 'bn-toast', role: 'status', 'aria-live': 'polite' });
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-on'), 2600);
}

/* A full-height sheet (a <dialog>). build(close) returns the body content.
 * Resolves with whatever close() is given (undefined when dismissed). */
export function sheet(title, build, opts = {}) {
  return new Promise((resolve) => {
    const dlg = h('dialog', { class: 'bn-sheet' + (opts.short ? ' bn-sheet--short' : '') + (opts.cls ? ' ' + opts.cls : ''), 'aria-label': title });
    let done = false;
    const close = (value) => {
      if (done) return; done = true;
      dlg.close(); dlg.remove(); resolve(value);
    };
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); close(undefined); });
    dlg.addEventListener('click', (e) => { if (e.target === dlg && opts.short) close(undefined); });
    dlg.append(
      h('div', { class: 'bn-sheet__head' },
        h('h2', { class: 'bn-sheet__title' }, title),
        h('button', { class: 'bn-icon-btn', type: 'button', 'aria-label': 'Close', onclick: () => close(undefined) }, '✕')),
      h('div', { class: 'bn-sheet__body' }, build(close)));
    document.body.appendChild(dlg);
    dlg.showModal();
  });
}

export function confirmSheet(title, message, okLabel = 'OK', danger = false) {
  return sheet(title, (close) => [
    h('p', null, message),
    h('div', { class: 'bn-actions' },
      h('button', { class: 'fam-btn' + (danger ? ' bn-btn--danger' : ''), type: 'button', onclick: () => close(true) }, okLabel),
      h('button', { class: 'fam-btn fam-btn--outline', type: 'button', onclick: () => close(false) }, 'Cancel'))
  ], { short: true });
}

/* Labelled form field. */
export function field(label, control, hint) {
  const id = control.id || uid('f');
  control.id = id;
  return h('div', { class: 'bn-field' },
    h('label', { for: id }, label),
    control,
    hint ? h('p', { class: 'bn-hint' }, hint) : null);
}

export function input(props = {}) {
  return h('input', { class: 'bn-input', type: 'text', ...props });
}

export function select(options, value, props = {}) {
  const list = Array.isArray(options) ? options : Object.entries(options);
  return h('select', { class: 'bn-input', ...props }, list.map(([v, label]) =>
    h('option', { value: v, selected: String(v) === String(value) }, label)));
}

/* Segmented control. options: [[value, label]]. onChange(value). */
export function segmented(options, value, onChange, label) {
  const wrap = h('div', { class: 'bn-seg', role: 'group', 'aria-label': label || null });
  const btns = options.map(([v, text]) => {
    const b = h('button', { type: 'button', 'aria-pressed': String(v === value) }, text);
    b.addEventListener('click', () => {
      btns.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      onChange(v);
    });
    return b;
  });
  wrap.append(...btns);
  return wrap;
}

/* Save a Blob or text as a file. */
export function download(filename, data, type = 'application/octet-stream') {
  const blob = data instanceof Blob ? data : new Blob([data], { type });
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: filename });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/* Ask for files. Resolves [] if cancelled. */
export function pickFiles(accept, multiple = false) {
  return new Promise((resolve) => {
    const inp = h('input', { type: 'file', accept, multiple: multiple || null, hidden: true });
    inp.addEventListener('change', () => { const files = [...(inp.files || [])]; inp.remove(); resolve(files); });
    inp.addEventListener('cancel', () => { inp.remove(); resolve([]); });
    document.body.appendChild(inp);
    inp.click();
  });
}

export function emptyState(title, text, action) {
  return h('div', { class: 'bn-empty' },
    h('p', { class: 'bn-empty__title' }, title),
    text ? h('p', null, text) : null,
    action || null);
}

/* Section label in the editorial style: small caps over a hairline. */
export function kicker(text) { return h('p', { class: 'bn-kicker' }, text); }

/* Line icons used by the tabs and buttons. */
const ICONS = {
  projects: '<path d="M4 7h16v12H4zM8 7V5h8v2"/><path d="M4 12h16"/>',
  sketch: '<path d="M4 20l4-1 11-11-3-3L5 16z"/><path d="M14 6l3 3"/>',
  measure: '<path d="M3 15c0-4 4-7 9-7s9 3 9 7v3H3z"/><path d="M7 18v-2M11 18v-3M15 18v-2M19 18v-3"/><circle cx="12" cy="12.5" r="1.6"/>',
  calc: '<path d="M4 18L18 4l2 2L6 20z"/><path d="M8 14l1.5 1.5M10.5 11.5l1.5 1.5M13 9l1.5 1.5M15.5 6.5l1.5 1.5"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 010 12h-3"/>',
  redo: '<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 000 12h3"/>',
  pen: '<path d="M4 20l4-1 11-11-3-3L5 16z"/>',
  marker: '<path d="M6 21l2-6 8-8 3 3-8 8z"/><path d="M4 21h6"/>',
  eraser: '<path d="M8 20l-4-4 10-10 6 6-8 8z"/><path d="M8 20h12"/>',
  figure: '<circle cx="12" cy="4.5" r="2"/><path d="M8 9h8l-1 6h-6zM10 15l-1 6M14 15l1 6"/>',
  more: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
  camera: '<path d="M4 8h3l2-2h6l2 2h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  trash: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>',
  share: '<path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 13v7h14v-7"/>',
  check: '<path d="M5 12l4 4 10-10"/>',
  fit: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'
};
export function icon(name, size = 22) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('width', size); s.setAttribute('height', size);
  s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor');
  s.setAttribute('stroke-width', '1.6'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round');
  s.setAttribute('aria-hidden', 'true'); s.setAttribute('focusable', 'false');
  s.innerHTML = ICONS[name] || '';
  return s;
}

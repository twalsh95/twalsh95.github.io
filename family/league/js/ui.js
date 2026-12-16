/* DOM helpers. Text always goes in through textContent, never innerHTML, so nothing typed into the
 * app (names, notes, rules) can inject markup. */

/** h('div', { class: 'x', onclick: fn, 'aria-label': '…' }, child, 'text', [more]) */
export function h(tag, attrs, ...children) {
  const node = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'class') node.className = v;
      else if (k === 'text') node.textContent = v;
      else if (k === 'dataset') Object.assign(node.dataset, v);
      else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
      else if (k === 'value') node.value = v;
      else if (k === 'checked' || k === 'selected' || k === 'disabled' || k === 'hidden') node[k] = !!v;
      else node.setAttribute(k, v === true ? '' : String(v));
    }
  }
  append(node, children);
  return node;
}

function append(node, children) {
  for (const c of children) {
    if (c == null || c === false) continue;
    if (Array.isArray(c)) append(node, c);
    else if (c instanceof Node) node.appendChild(c);
    else node.appendChild(document.createTextNode(String(c)));
  }
}

export function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); return node; }

/* ---------- Dates ---------- */

export function todayISO(d) {
  const x = d || new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}`;
}

function parseISO(date) {
  const [y, m, d] = String(date).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function fmtDate(date, opts) {
  if (!date) return '';
  return parseISO(date).toLocaleDateString(undefined, opts || { weekday: 'short', month: 'short', day: 'numeric' });
}

export function fmtDateLong(date) {
  return fmtDate(date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
}

export function fmtTime(time) {
  if (!time) return '';
  const [hh, mm] = time.split(':').map(Number);
  const d = new Date(2000, 0, 1, hh, mm);
  return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

export function daysUntil(date, today) {
  const a = parseISO(today || todayISO()), b = parseISO(date);
  return Math.round((b - a) / 86400000);
}

export function fmtPoints(p) {
  return Number.isInteger(p) ? String(p) : p.toFixed(2).replace(/0$/, '');
}

/* ---------- Toasts and dialogs ---------- */

let toastTimer;
export function toast(msg) {
  let t = document.getElementById('lg-toast');
  if (!t) {
    t = h('div', { id: 'lg-toast', class: 'lg-toast', role: 'status', 'aria-live': 'polite' });
    document.body.appendChild(t);
  }
  t.textContent = msg;
  t.classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('is-on'), 3200);
}

/** Open a modal sheet. build(close) returns the body content. Resolves when closed. */
export function sheet(title, build) {
  return new Promise(resolve => {
    const dlg = h('dialog', { class: 'lg-sheet', 'aria-label': title });
    const close = (value) => { dlg.close(); dlg.remove(); resolve(value); };
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); close(undefined); });
    dlg.append(
      h('div', { class: 'lg-sheet__head' },
        h('h2', { class: 'lg-sheet__title', text: title }),
        h('button', { class: 'fam-btn fam-btn--quiet', type: 'button', 'aria-label': 'Close', onclick: () => close(undefined) }, '✕')),
      h('div', { class: 'lg-sheet__body' }, build(close))
    );
    document.body.appendChild(dlg);
    dlg.showModal();
  });
}

export function confirmSheet(title, message, okLabel, danger) {
  return sheet(title, (close) => [
    h('p', { text: message }),
    h('div', { class: 'lg-actions' },
      h('button', { class: 'fam-btn fam-btn--outline', type: 'button', onclick: () => close(false) }, 'Cancel'),
      h('button', { class: 'fam-btn' + (danger ? ' lg-btn--danger' : ''), type: 'button', onclick: () => close(true) }, okLabel || 'OK'))
  ]);
}

/** Labelled form field. */
export function field(label, input, hint) {
  const id = input.id || ('f' + Math.random().toString(36).slice(2, 9));
  input.id = id;
  return h('div', { class: 'lg-field' },
    h('label', { for: id, text: label }),
    input,
    hint ? h('p', { class: 'lg-hint', text: hint }) : null);
}

export function download(filename, text, type) {
  const blob = new Blob([text], { type: type || 'text/plain' });
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: filename });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function emptyState(text) {
  return h('p', { class: 'lg-empty', text });
}

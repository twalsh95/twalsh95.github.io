/* Bench: app controller. Loads saved work, owns state, routes between views.
 *   #projects[/id]  #sketch[/id]  #measure[/id[/take]]  #calc[/name]  #settings  #help[/section] */
import * as db from './db.js';
import { h, icon, toast } from './ui.js';
import { mountProjects } from './projects.js';
import { mountSketch } from './sketch.js';
import { mountMeasure } from './measure.js';
import { mountCalc } from './view-calc.js';
import { mountSettings } from './settings.js';
import { mountHelp } from './help.js';

const VIEWS = ['projects', 'sketch', 'measure', 'calc', 'settings', 'help'];
const SETTINGS_KEY = 'bench:settings';
const DEFAULTS = { unit: 'in', clients: false, theme: 'dark', sa: 1.5875, currency: '$', rate: 0 };

const listeners = {};
const app = {
  state: { people: [], projects: [], sketches: [], settings: { ...DEFAULTS } },

  on(evt, fn) { (listeners[evt] = listeners[evt] || []).push(fn); },
  emit(evt, data) { (listeners[evt] || []).forEach((fn) => fn(data)); },
  go(hash) { if (location.hash.slice(1) === hash) route(); else location.hash = hash; },

  person(id) { return app.state.people.find((p) => p.id === id) || null; },
  project(id) { return app.state.projects.find((p) => p.id === id) || null; },
  sketch(id) { return app.state.sketches.find((s) => s.id === id) || null; },
  people() {
    return [...app.state.people].sort((a, b) => (b.isMe ? 1 : 0) - (a.isMe ? 1 : 0) || a.name.localeCompare(b.name));
  },

  async save(kind, rec) {
    rec.updatedAt = Date.now();
    if (!rec.createdAt) rec.createdAt = rec.updatedAt;
    const list = app.state[kind];
    const i = list.findIndex((x) => x.id === rec.id);
    if (i === -1) list.push(rec); else list[i] = rec;
    try { await db.put(kind, rec); }
    catch (e) { toast(e.message || 'Could not save.'); }
    app.emit('change', kind);
    return rec;
  },
  async remove(kind, id) {
    app.state[kind] = app.state[kind].filter((x) => x.id !== id);
    await db.del(kind, id);
    app.emit('change', kind);
  },

  saveSettings() {
    if (window.Family) window.Family.store.set(SETTINGS_KEY, app.state.settings);
    document.documentElement.dataset.theme = app.state.settings.theme === 'light' ? 'light' : 'dark';
    app.emit('settings');
  },
  get unit() { return app.state.settings.unit; }
};

function showView(name) {
  for (const s of document.querySelectorAll('[data-view]')) s.hidden = s.dataset.view !== name;
  for (const a of document.querySelectorAll('[data-tab]')) {
    if (a.dataset.tab === name || (name === 'help' && false)) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
}

let lastView = null;
function route() {
  const hash = location.hash.slice(1) || 'projects';
  const parts = hash.split('/');
  const view = VIEWS.includes(parts[0]) ? parts[0] : 'projects';
  if (!(view === 'sketch' && parts[1])) app.returnTo = hash;
  showView(view);
  app.emit('route', { view, parts, hash });
  // Scroll to the top on a new page, but not when only a sub-route detail changes the same page.
  if (hash !== lastView && !(view === 'help' && parts[1])) window.scrollTo(0, 0);
  lastView = hash;
}

/* Keep --bn-head-h equal to the sticky header's height. */
function trackHeader() {
  const head = document.querySelector('.fam-header');
  if (!head) return;
  const set = () => document.documentElement.style.setProperty('--bn-head-h', Math.round(head.getBoundingClientRect().height) + 'px');
  set();
  if ('ResizeObserver' in window) new ResizeObserver(set).observe(head);
}

async function boot() {
  trackHeader();
  for (const el of document.querySelectorAll('[data-icon]')) el.append(icon(el.dataset.icon));
  const root = document.getElementById('app');

  const saved = window.Family ? window.Family.store.get(SETTINGS_KEY, {}) : {};
  app.state.settings = { ...DEFAULTS, ...(saved || {}) };
  document.documentElement.dataset.theme = app.state.settings.theme === 'light' ? 'light' : 'dark';

  const persistent = await db.ready();
  [app.state.people, app.state.projects, app.state.sketches] = await Promise.all(['people', 'projects', 'sketches'].map((s) => db.all(s)));
  if (!app.state.people.some((p) => p.isMe)) {
    await app.save('people', { id: 'me', name: 'Me', isMe: true, base: 'feminine', history: [], notes: '' });
  }
  if (!persistent) root.prepend(h('p', { class: 'bn-warn' }, 'This browser isn\'t letting Bench save (private browsing?). Work will be lost when the tab closes; use Settings > Export everything to keep it.'));

  mountProjects(document.getElementById('view-projects'), app);
  mountSketch(document.getElementById('view-sketch'), app);
  mountMeasure(document.getElementById('view-measure'), app);
  mountCalc(document.getElementById('view-calc'), app);
  mountSettings(document.getElementById('view-settings'), app);
  mountHelp(document.getElementById('view-help'), app);

  window.addEventListener('hashchange', route);
  route();
  registerOffline();
  keepSafe(root);
}

/* Her work lives only on this device. Ask the browser to keep it, and nudge a backup once there's
 * work and it's been 30 days since a backup (a week, if she's never made one). "Later" snoozes it a week. */
function keepSafe(root) {
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch (e) { /* ignore */ }
  const fam = window.Family && window.Family.store;
  if (!fam) return;
  const meta = fam.get('bench:backupMeta', {}) || {};
  const day = 86400000, now = Date.now();
  const hasWork = app.state.projects.length + app.state.sketches.length > 0 || app.state.people.some((p) => (p.history || []).length);
  if (!meta.since) { meta.since = now; fam.set('bench:backupMeta', meta); }
  // First nudge a week after she starts; after a backup, every 30 days.
  const stale = meta.lastBackup ? now - meta.lastBackup > 30 * day : now - meta.since > 7 * day;
  const snoozed = meta.snoozeUntil && now < meta.snoozeUntil;
  if (!hasWork || !stale || snoozed) return;
  const bar = h('div', { class: 'bn-backup-nudge', role: 'status' },
    h('p', null, meta.lastBackup ? 'It\'s been over a month since your last backup.' : 'Your work is saved only on this device.',
      ' A backup file keeps it safe if the device is lost or the browser clears its data.'),
    h('div', { class: 'bn-row' },
      h('a', { class: 'fam-btn fam-btn--small', href: '#settings', onclick: () => bar.remove() }, 'Back up now'),
      h('button', { type: 'button', class: 'fam-btn fam-btn--quiet fam-btn--small', onclick: () => {
        fam.set('bench:backupMeta', { ...meta, snoozeUntil: now + 7 * day }); bar.remove();
      } }, 'Later')));
  root.prepend(bar);
}

/* Offline support: sw.js caches the app once it has loaded (https or localhost only). */
function registerOffline() {
  if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').catch(() => { /* offline mode is a bonus */ });
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController) toast('Bench was updated. Reload to use the new version.');
  });
}

export default app;

boot();

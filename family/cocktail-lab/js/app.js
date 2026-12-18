/* Cocktail Lab: app controller. Loads data, owns state, routes between views. */
import * as store from './store.js';
import { indexInventory } from './engine.js';
import { analyze, verdict } from './balance.js';
import { mountBuilder, blankRecipe } from './builder.js';
import { mountSettings } from './settings.js';
import { mountHelp } from './help.js';
import { mountInventory } from './inventory.js';
import { mountRecipes } from './recipes.js';
import { decodeHash } from './share.js';
import { seedBaseFor } from './data.js';
import { mountOrdering } from './ordering.js';
import { cleanStock } from './order.js';
import { h, uid, toast } from './ui.js';

const VIEWS = ['build', 'recipes', 'inventory', 'order', 'settings', 'help'];

const listeners = {};
const app = {
  state: {
    inventory: [], seed: null, seedBase: {}, stock: { items: {}, countedAt: null }, classics: [], recipes: [], menus: [], costs: {},
    settings: { unitPref: 'oz', showKcal: false, strictZero: false, showCost: false, currency: '$', batchN: 8, assumptions: {} },
    draft: blankRecipe()
  },
  invIndex: new Map(),

  on(evt, fn) { (listeners[evt] = listeners[evt] || []).push(fn); },
  emit(evt, data) { (listeners[evt] || []).forEach((fn) => fn(data)); },

  ingredient(id) { return app.invIndex.get(id) || null; },

  analyze(recipe) {
    // Shared recipes may carry ingredient snapshots; the engine falls back to them.
    return analyze(recipe, app.invIndex, app.state.settings.assumptions, {
      strictZero: app.state.settings.strictZero, pref: app.state.settings.unitPref
    });
  },

  /* The shaker's color and tips for the Build screen (balance.js verdict). */
  verdict(recipe, a) {
    return verdict(a, recipe, app.invIndex, app.state.settings.assumptions, {
      strictZero: app.state.settings.strictZero, pref: app.state.settings.unitPref
    });
  },

  draftChanged() {
    store.save('draft', app.state.draft);
    app.emit('draft:change');
  },
  replaceDraft(recipe) {
    app.state.draft = Object.assign(blankRecipe(), JSON.parse(JSON.stringify(recipe)));
    store.save('draft', app.state.draft);
    app.emit('draft:replace');
    app.go('build');
    window.scrollTo(0, 0);
  },

  /* Store a recipe (a copy) and return it. */
  addRecipe(recipe) {
    const now = Date.now();
    const r = Object.assign(blankRecipe(), JSON.parse(JSON.stringify(recipe)), { id: uid('r'), createdAt: now, updatedAt: now });
    app.state.recipes.push(r);
    app.saveRecipes();
    return r;
  },

  /* Save the draft: update its saved recipe if it has one, else create one.
   * asVariation: always a new recipe, linked to the one it came from. */
  saveDraft(asVariation) {
    const d = app.state.draft;
    const existing = d.id && app.state.recipes.find((r) => r.id === d.id);
    if (existing && !asVariation) {
      Object.assign(existing, JSON.parse(JSON.stringify(d)), { updatedAt: Date.now() });
      app.saveRecipes();
      toast('Saved');
    } else {
      const copy = JSON.parse(JSON.stringify(d));
      if (asVariation) { copy.parentId = existing ? existing.id : undefined; copy.name = (d.name || 'Untitled') + ' (variation)'; }
      const r = app.addRecipe(copy);
      app.state.draft = JSON.parse(JSON.stringify(r));
      app.draftChanged();
      app.emit('draft:replace');
      toast(asVariation ? 'Saved as a variation' : 'Saved to Recipes');
    }
  },

  saveRecipes() { store.save('recipes', app.state.recipes); store.save('menus', app.state.menus); app.emit('recipes'); },
  saveCosts() { store.save('costs', app.state.costs); app.emit('costs'); },
  saveStock() { store.save('stock', app.state.stock); app.emit('stock'); },

  saveSettings() {
    store.save('settings', app.state.settings);
    app.emit('settings');
  },

  setInventory(list, opts = {}) {
    app.state.inventory = list;
    app.invIndex = indexInventory(list);
    if (opts.persist !== false) store.save('inventory', { seedVersion: app.state.seedVersion, ingredients: list });
    app.emit('inventory');
  },

  /* Remember the seed's values for items that came from it (see seedUpdates in data.js). */
  setSeedBase(base) {
    app.state.seedBase = base;
    store.save('seedBase', base);
  },

  go(view) {
    if (!VIEWS.includes(view)) view = 'build';
    if (location.hash !== '#' + view && !location.hash.startsWith('#r=')) history.replaceState(null, '', '#' + view);
    showView(view);
  }
};
window.CocktailLab = app; // handy for debugging in the console

function showView(view) {
  for (const v of VIEWS) {
    const sec = document.getElementById('view-' + v);
    if (sec) sec.hidden = v !== view;
  }
  document.querySelectorAll('[data-tab]').forEach((a) => {
    if (a.dataset.tab === view) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
}

/* A shared recipe link (#r=...): offer to open or save it. */
function handleShared(hash) {
  let r;
  try { r = decodeHash(hash); }
  catch (e) { toast(e.message); history.replaceState(null, '', '#build'); return; }
  history.replaceState(null, '', '#build');
  const missing = r.lines.filter((l) => !app.ingredient(l.ingredientId) && l.snapshot);
  const dlg = h('dialog', { class: 'fam-gift cl-shared', 'aria-labelledby': 'sh-h' });
  const close = () => { dlg.close(); dlg.remove(); };
  dlg.append(h('div', { class: 'fam-gift__body' },
    h('h2', { id: 'sh-h' }, 'Shared recipe'),
    h('p', { class: 'cl-label' }, r.name || 'Untitled'),
    h('p', { class: 'cl-muted' }, r.lines.length + ' ingredients' + (missing.length ? `, ${missing.length} not in your inventory (their values came with the link)` : '') + '.'),
    h('button', { type: 'button', class: 'fam-btn', onclick: () => { close(); app.replaceDraft(r); } }, 'Open in builder'),
    h('button', { type: 'button', class: 'fam-btn fam-btn--outline', onclick: () => { close(); const s = app.addRecipe(r); app.replaceDraft(s); toast('Saved to Recipes'); } }, 'Save to my recipes'),
    missing.length ? h('button', { type: 'button', class: 'fam-btn fam-btn--quiet', onclick: () => {
      const add = missing.map((l) => Object.assign({ inStock: false, estimated: true, verified: false, notes: 'Added from a shared recipe.' }, l.snapshot));
      const seen = new Set(app.state.inventory.map((i) => i.id));
      app.setInventory(app.state.inventory.concat(add.filter((i) => !seen.has(i.id) && seen.add(i.id))));
      toast(`Added ${add.length} to inventory (out of stock)`);
    } }, 'Add missing ingredients to inventory') : null,
    h('button', { type: 'button', class: 'fam-btn fam-btn--quiet', onclick: close }, 'Not now')));
  document.body.append(dlg);
  if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', '');
}

function route() {
  const hash = location.hash.slice(1);
  if (hash.startsWith('r=')) { handleShared(hash); showView('build'); return; }
  if (hash === 'results') return; // in-page jump to the results panel
  const view = hash.split('/')[0];
  showView(VIEWS.includes(view) ? view : 'build');
  app.emit('route', hash);
}

async function fetchJson(url) {
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) throw new Error(url + ' ' + res.status);
  return res.json();
}

/* Keep --cl-head-h equal to the sticky header's height so the results strip sits right under it. */
function trackHeader() {
  const head = document.querySelector('.fam-header');
  if (!head) return;
  const set = () => document.documentElement.style.setProperty('--cl-head-h', Math.round(head.getBoundingClientRect().height) + 'px');
  set();
  if ('ResizeObserver' in window) new ResizeObserver(set).observe(head);
}

async function boot() {
  trackHeader();
  const root = document.getElementById('app');
  let seed, classics;
  try {
    [seed, classics] = await Promise.all([fetchJson('data/inventory.seed.json'), fetchJson('data/classics.json')]);
  } catch (e) {
    root.prepend(h('p', { class: 'cl-warn' }, 'Could not load the ingredient library. Check the connection and reload.'));
    return;
  }
  app.state.seed = seed;
  app.state.seedVersion = seed.seedVersion;
  app.state.classics = classics.recipes || [];

  const saved = store.load('inventory', null);
  const list = saved && Array.isArray(saved.ingredients) ? saved.ingredients : seed.ingredients;
  app.state.seedVersion = saved && saved.seedVersion ? saved.seedVersion : seed.seedVersion;
  app.setInventory(list, { persist: false });

  // Seed base: what each seed item looked like when it reached her inventory.
  // No saved inventory (she is using the seed as is): the whole current seed. Inventory saved
  // before this existed: only safe to rebuild if the seed hasn't changed since her install
  // (same seedVersion); otherwise leave it empty, so nothing is offered for those items.
  const savedBase = store.load('seedBase', null);
  if (!saved) app.setSeedBase(seedBaseFor(seed.ingredients));
  else if (savedBase && typeof savedBase === 'object') app.state.seedBase = savedBase;
  else if (saved.seedVersion === seed.seedVersion) app.setSeedBase(seedBaseFor(seed.ingredients));

  app.state.settings = Object.assign(app.state.settings, store.load('settings', {}));
  app.state.recipes = store.load('recipes', []);
  app.state.menus = store.load('menus', []);
  app.state.costs = store.load('costs', {});
  app.state.stock = cleanStock(store.load('stock', null));
  const draft = store.load('draft', null);
  if (draft && Array.isArray(draft.lines)) app.state.draft = Object.assign(blankRecipe(), draft);

  if (!store.available()) {
    root.prepend(h('p', { class: 'cl-warn' }, 'This browser is not letting the app save (private mode?). Your work will be lost when you close the tab; use Export to keep it.'));
  }

  mountBuilder(document.getElementById('view-build'), app);
  mountRecipes(document.getElementById('view-recipes'), app);
  mountInventory(document.getElementById('view-inventory'), app);
  mountOrdering(document.getElementById('view-order'), app);
  mountSettings(document.getElementById('view-settings'), app);
  mountHelp(document.getElementById('view-help'), app);

  window.addEventListener('hashchange', route);
  route();
  registerOffline();
  keepSafe(root);
}

/* Her work lives only in this browser. Two guards:
 *   1. Ask the browser to treat the storage as persistent, so it isn't cleared to free space
 *      (Safari can also clear a site's data after ~7 days unused unless it's on the Home Screen).
 *   2. Once she has saved work, a gentle nudge to export a backup if it's been 30 days (or never),
 *      with "Later" snoozing it for a week. Settings > Export everything records the date. */
function keepSafe(root) {
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch (e) { /* ignore */ }
  const meta = store.load('backupMeta', {}) || {};
  const day = 86400000, now = Date.now();
  const hasWork = app.state.recipes.length > 0 || app.state.menus.length > 0 || Object.keys(app.state.costs || {}).length > 0;
  const stale = !meta.lastBackup || now - meta.lastBackup > 30 * day;
  const snoozed = meta.snoozeUntil && now < meta.snoozeUntil;
  if (!hasWork || !stale || snoozed) return;
  const bar = h('div', { class: 'cl-backup-nudge', role: 'status' },
    h('p', null, meta.lastBackup ? 'It\'s been over a month since your last backup.' : 'Your recipes are saved only on this device.',
      ' A backup file keeps them safe if the device is lost or the browser clears its data.'),
    h('div', { class: 'cl-row' },
      h('a', { class: 'fam-btn fam-btn--small', href: '#settings', onclick: () => bar.remove() }, 'Back up now'),
      h('button', { type: 'button', class: 'fam-btn fam-btn--quiet fam-btn--small', onclick: () => {
        store.save('backupMeta', { ...meta, snoozeUntil: now + 7 * day }); bar.remove();
      } }, 'Later')));
  root.prepend(bar);
}


/* Offline support: sw.js caches the app once it has loaded (https or localhost only). */
function registerOffline() {
  if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').catch(() => { /* offline mode is a bonus; ignore */ });
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController) toast('Cocktail Lab was updated. Reload to use the new version.');
  });
}

export default app;

boot();

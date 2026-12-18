/* League hub controller: starts the data layer, keeps the derived standings, routes between tabs. */

import { createDataLayer } from './data.js';
import { computeStandings } from './scoring.js';
import { h, clear, toast } from './ui.js';
import * as standingsView from './view-standings.js';
import * as calendarView from './view-calendar.js';
import * as nightView from './view-night.js';
import * as moneyView from './view-money.js';
import * as rulesView from './view-rules.js';
import * as settingsView from './view-settings.js';

const VIEWS = {
  standings: standingsView, player: standingsView, season: standingsView, calendar: calendarView,
  night: nightView, money: moneyView, rules: rulesView, settings: settingsView
};

const app = {
  api: null,
  state: null,
  derived: null,
  route: { name: 'standings', arg: '' }
};

function parseRoute() {
  const raw = decodeURIComponent((location.hash || '').replace(/^#\/?/, ''));
  const [name, arg = ''] = raw.split('/');
  return VIEWS[name] ? { name, arg } : { name: 'standings', arg: '' };
}

function derive(state) {
  const settings = state.league ? state.league.settings : null;
  const standings = settings ? computeStandings(state.players, state.nights, settings) : { rows: [], nights: [] };
  return { settings, standings };
}

function statusBar(state) {
  const bar = document.getElementById('lg-status');
  clear(bar);
  const bits = [];
  if (state.mode === 'demo') bits.push(h('span', { class: 'fam-badge lg-badge--demo', title: 'Sample data on this device only' }, 'Demo data'));
  if (!state.online) bits.push(h('span', { class: 'fam-badge lg-badge--offline' }, 'Offline: showing saved data'));
  if (state.pendingWrites) bits.push(h('span', { class: 'fam-badge lg-badge--sync' }, 'Waiting to sync'));
  if (state.role === 'admin') bits.push(h('span', { class: 'fam-badge' }, 'Commissioner'));
  if (state.role === 'scorekeeper') bits.push(h('span', { class: 'fam-badge' }, 'Scorekeeper'));
  bar.append(...bits);
  bar.hidden = !bits.length;
}

function setTitle(state) {
  const name = state.league && state.league.settings ? state.league.settings.name : 'League';
  document.querySelector('.fam-header__title').textContent = name;
}

function renderNav() {
  const active = app.route.name === 'player' || app.route.name === 'season' ? 'standings' : app.route.name;
  document.querySelectorAll('.lg-tabbar a').forEach(a => {
    if (a.dataset.tab === active) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  const gear = document.getElementById('lg-gear');
  if (gear) {
    if (active === 'settings') gear.setAttribute('aria-current', 'page'); else gear.removeAttribute('aria-current');
  }
}

function renderJoin(root, state) {
  document.body.classList.add('lg-joining');
  const input = h('input', { type: 'text', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', inputmode: 'text', placeholder: 'e.g. ABCD-1234', 'aria-describedby': 'join-hint' });
  const err = h('p', { class: 'lg-error', role: 'alert' });
  const form = h('form', { class: 'fam-card lg-join', onsubmit: async (e) => {
    e.preventDefault();
    err.textContent = '';
    btn.disabled = true;
    try { await app.api.join(input.value); }
    catch (ex) { err.textContent = ex.message || 'That code didn\'t work.'; }
    finally { btn.disabled = false; }
  } },
    h('h2', { text: 'Join your league' }),
    h('p', { id: 'join-hint', text: 'Enter the join code from the commissioner. You only need to do this once. Afterwards you can make an account (the gear, top right) to follow the league on your other devices too.' }),
    h('label', { class: 'lg-field' }, h('span', { text: 'Join code' }), input),
    err);
  const btn = h('button', { class: 'fam-btn lg-wide', type: 'submit' }, 'Join');
  form.append(btn, h('p', { class: 'lg-hint' }, 'Already have an account? ', h('a', { href: '#settings', onclick: (e) => { e.preventDefault(); renderSignInOnly(root); } }, 'Sign in instead'), '.'));
  root.append(form);
}

function renderSignInOnly(root) {
  clear(root);
  settingsView.renderSignIn(root, { api: app.api, state: app.state, toast }, { signInOnly: true });
  root.append(h('p', { class: 'lg-hint' }, h('a', { href: '#', onclick: (e) => { e.preventDefault(); render(); } }, '← Back to the join code')));
}

function render() {
  const state = app.state;
  const root = document.getElementById('lg-view');
  if (!state) return;
  statusBar(state);
  setTitle(state);
  if (state.status === 'loading') {
    clear(root).append(h('p', { class: 'lg-empty', text: 'Loading the league…' }));
    return;
  }
  if (state.status === 'error') {
    clear(root).append(h('div', { class: 'fam-card' }, h('h2', { text: 'Something went wrong' }), h('p', { text: state.error || 'Please try again.' }),
      h('button', { class: 'fam-btn', type: 'button', onclick: () => location.reload() }, 'Reload')));
    return;
  }
  if (state.status === 'needsJoin') {
    clear(root);
    renderJoin(root, state);
    return;
  }
  document.body.classList.remove('lg-joining');
  if (root.hasAttribute('data-dirty')) return;   // don't wipe a form someone is typing in
  renderNav();
  const view = VIEWS[app.route.name];
  const ctx = {
    state, api: app.api, ...app.derived, route: app.route, toast,
    go: (hash) => { location.hash = hash; },
    refresh: () => { root.removeAttribute('data-dirty'); render(); }
  };
  const y = window.scrollY;
  clear(root);
  view.render(root, ctx);
  if (app.keepScroll) window.scrollTo(0, y);
  app.keepScroll = true;
}

function onRoute() {
  const next = parseRoute();
  const root = document.getElementById('lg-view');
  root.removeAttribute('data-dirty');
  app.route = next;
  app.keepScroll = false;
  render();
  window.scrollTo(0, 0);
  const heading = root.querySelector('h2');
  if (heading) { heading.setAttribute('tabindex', '-1'); heading.focus({ preventScroll: true }); }
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
  // keep the dev preview uncached (localhost); ?sw=1 tests it anyway
  const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  if (local && !/[?&]sw=1/.test(location.search)) return;
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (had) toast('The league app was updated. Reload to use the new version.');
  });
}

export async function start() {
  window.Family.giftCard();
  app.route = parseRoute();
  window.addEventListener('hashchange', onRoute);
  try {
    app.api = await createDataLayer();
  } catch (err) {
    app.state = { status: 'error', error: 'The app couldn\'t start: ' + (err.message || err), online: navigator.onLine };
    render();
    return;
  }
  document.body.dataset.mode = app.api.mode;
  app.api.start((state) => {
    app.state = state;
    app.derived = derive(state);
    render();
  });
  registerServiceWorker();
}

export default app;

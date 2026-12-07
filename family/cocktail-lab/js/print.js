/* Print: staff spec cards and a guest-facing menu. Builds a print-only block, prints, clears. */
import { h, clear } from './ui.js';
import { formatAmount, formatVolume, METHODS, ICE, SERVES } from './engine.js';

function root() {
  let el = document.getElementById('cl-print');
  if (!el) { el = h('div', { id: 'cl-print', class: 'cl-print' }); document.body.append(el); }
  return clear(el);
}

function go(el) {
  const done = () => { clear(el); window.removeEventListener('afterprint', done); };
  window.addEventListener('afterprint', done);
  window.print();
}

export function specCard(recipe, app) {
  const a = app.analyze(recipe);
  const d = a.result;
  const pref = app.state.settings.unitPref;
  const method = METHODS[recipe.method] ? METHODS[recipe.method].label : '';
  const ice = recipe.method !== 'none' && ICE[recipe.ice] ? ICE[recipe.ice].label : '';
  return h('article', { class: 'cl-spec' },
    h('h2', { class: 'cl-spec__name' }, recipe.name || 'Untitled'),
    h('p', { class: 'cl-spec__meta' }, [method, ice && ice.toLowerCase(), SERVES[recipe.serve] && SERVES[recipe.serve].toLowerCase(), recipe.glass].filter(Boolean).join(' · ')),
    h('table', { class: 'cl-spec__lines' }, h('tbody', null, recipe.lines.map((l) => {
      const ing = app.ingredient(l.ingredientId) || l.snapshot;
      return h('tr', null, h('td', { class: 'cl-spec__amt' }, formatAmount(l.amount, l.unit)), h('td', null, ing ? ing.name : l.ingredientId));
    }))),
    recipe.garnish ? h('p', null, h('b', null, 'Garnish: '), recipe.garnish) : null,
    recipe.notes ? h('p', { class: 'cl-spec__notes' }, recipe.notes) : null,
    h('p', { class: 'cl-spec__nums' }, a.zeroProof
      ? `Zero-proof · ${formatVolume(d.finalVolumeMl, pref)} · sugar ${d.sugarPer100.toFixed(1)} g/100 ml · acid ${d.acidPct.toFixed(2)}%`
      : `${d.abvPct.toFixed(1)}% ABV · ${formatVolume(d.finalVolumeMl, pref)} · ${d.stdDrinks.toFixed(1)} std drinks · est.`));
}

export function printSpecCards(recipes, app, title) {
  const el = root();
  if (title) el.append(h('h1', { class: 'cl-print__title' }, title + ' · specs'));
  el.append(h('div', { class: 'cl-spec-grid' }, recipes.map((r) => specCard(r, app))));
  go(el);
}

/* Guest-facing menu: names, what's in it (no amounts), and a zero-proof marker. */
export function menuView(menu, recipes, app) {
  return h('div', { class: 'cl-menu-print' },
    h('h1', { class: 'cl-menu-print__title' }, menu.name || 'Menu'),
    recipes.map((r) => {
      const a = app.analyze(r);
      const names = r.lines.filter((l) => l.unit !== 'drop')
        .map((l) => (app.ingredient(l.ingredientId) || l.snapshot || {}).name).filter(Boolean)
        .map((n) => n.replace(/\s*\(.*?\)\s*/g, ' ').trim().toLowerCase());
      return h('section', { class: 'cl-menu-print__item' },
        h('h2', null, r.name || 'Untitled', a.zeroProof ? h('span', { class: 'cl-menu-print__zero' }, ' zero-proof') : null),
        h('p', null, names.join(', ')),
        r.garnish ? h('p', { class: 'cl-menu-print__garnish' }, r.garnish.toLowerCase()) : null);
    }));
}

export function printMenu(menu, recipes, app) {
  const el = root();
  el.append(menuView(menu, recipes, app));
  go(el);
}

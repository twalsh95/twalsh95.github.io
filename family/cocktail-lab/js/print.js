/* Print: staff spec cards and a guest-facing menu. Builds a print-only block, prints, clears. */
import { h, clear } from './ui.js';
import { formatAmount, formatVolume, formatBatchVolume, formatBatchLine, batchPlan, serviceSteps, METHODS, ICE, SERVES, CATEGORIES } from './engine.js';
import { sizeLabel } from './order.js';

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
    batchSection(recipe, app),
    recipe.notes ? h('p', { class: 'cl-spec__notes' }, recipe.notes) : null,
    h('p', { class: 'cl-spec__nums' }, a.zeroProof
      ? `Zero-proof · ${formatVolume(d.finalVolumeMl, pref)} · sugar ${d.sugarPer100.toFixed(1)} g/100 ml · acid ${d.acidPct.toFixed(2)}%`
      : `${d.abvPct.toFixed(1)}% ABV · ${formatVolume(d.finalVolumeMl, pref)} · ${d.stdDrinks.toFixed(1)} std drinks · est.`));
}

/* For a batched recipe: what goes in the container and the per-drink steps. */
function isBatched(r) { return !!(r.batch && r.batch.enabled); }

function batchTable(p, pref) {
  const rows = p.lines.map((l) => h('tr', null, h('td', { class: 'cl-spec__amt' }, formatBatchLine(l.ml, l.unit, pref)), h('td', null, l.name)));
  if (p.waterMl > 0) rows.push(h('tr', null, h('td', { class: 'cl-spec__amt' }, formatBatchLine(p.waterMl, 'oz', pref)), h('td', null, 'Water')));
  return h('table', { class: 'cl-spec__lines' }, h('tbody', null, rows));
}

function yieldLine(p, pref) {
  return `${formatBatchVolume(p.totalMl, pref)} · ${p.servings} drink${p.servings === 1 ? '' : 's'}`;
}

function batchSection(recipe, app) {
  if (!isBatched(recipe)) return null;
  const pref = app.state.settings.unitPref;
  const p = batchPlan(recipe, app.invIndex, app.state.settings.assumptions);
  return h('div', { class: 'cl-spec__batch' },
    h('h3', null, 'Batch: ', yieldLine(p, pref)),
    batchTable(p, pref),
    h('h3', null, 'Per drink'),
    h('ol', { class: 'cl-steps' }, serviceSteps(p, recipe, pref).map((t) => h('li', null, t))));
}

/* Prep list for a menu: each batched drink's batch recipe, then what's made to order
 * and what to have ready at the well (juice, egg, tops). */
export function printPrepList(menu, recipes, app) {
  const pref = app.state.settings.unitPref;
  const el = root();
  el.append(h('h1', { class: 'cl-print__title' }, (menu.name || 'Menu') + ' · prep list'));
  const batched = recipes.filter(isBatched);
  const toOrder = recipes.filter((r) => !isBatched(r));
  const atWell = new Set();
  const grid = h('div', { class: 'cl-spec-grid' });
  for (const r of batched) {
    const p = batchPlan(r, app.invIndex, app.state.settings.assumptions);
    p.atService.forEach((x) => atWell.add(x.name));
    grid.append(h('article', { class: 'cl-spec' },
      h('h2', { class: 'cl-spec__name' }, r.name || 'Untitled'),
      h('p', { class: 'cl-spec__meta' }, 'Batch: ' + yieldLine(p, pref)),
      batchTable(p, pref),
      p.warnings.length ? h('p', { class: 'cl-spec__notes' }, p.warnings.join(' ')) : null,
      h('p', { class: 'cl-spec__notes' }, h('b', null, 'Per drink: '), serviceSteps(p, r, pref).join('. ') + '.')));
  }
  if (!batched.length) grid.append(h('p', null, 'No batched drinks on this menu. Mark a drink as Batched in its spec.'));
  el.append(grid);
  if (atWell.size) el.append(h('p', null, h('b', null, 'At the well for service: '), [...atWell].join(', ') + '.'));
  if (toOrder.length) el.append(h('p', null, h('b', null, 'Made to order: '), toOrder.map((r) => r.name || 'Untitled').join(', ') + '.'));
  go(el);
}

/* An order sheet: what to buy, grouped by shelf, with a box to tick when it arrives. */
export function printOrder(title, lines) {
  const el = root();
  el.append(h('h1', { class: 'cl-print__title' }, title));
  const rows = [];
  let cat = '';
  for (const l of lines.filter((x) => x.order > 0)) {
    if (l.category !== cat) { cat = l.category; rows.push(h('tr', null, h('th', { colspan: 4, class: 'cl-order-print__cat' }, CATEGORIES[cat] || 'Other'))); }
    rows.push(h('tr', null,
      h('td', { class: 'cl-order-print__tick' }, '☐'),
      h('td', { class: 'cl-spec__amt' }, `${l.order} ×`),
      h('td', null, l.name + (l.brand ? ` (${l.brand})` : '')),
      h('td', null, sizeLabel(l.sizeMl))));
  }
  el.append(h('table', { class: 'cl-order-print' }, h('tbody', null, rows)));
  go(el);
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

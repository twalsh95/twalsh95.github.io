/* Results: the sticky summary strip and the full results panel. */
import { h, clear, fmt } from './ui.js';
import { formatVolume, METHODS, ICE } from './engine.js';
import { radar, topNotes } from './radar.js';

function stat(label, value, sub) {
  return h('div', { class: 'cl-stat' },
    h('dt', null, label),
    h('dd', null, value, sub ? h('span', { class: 'cl-stat__sub' }, sub) : null));
}

export function renderStrip(el, a, app) {
  clear(el);
  const d = a.result;
  if (a.empty) { el.append(h('span', { class: 'cl-strip__empty' }, 'Add ingredients to see strength and balance.')); return; }
  const pref = app.state.settings.unitPref;
  el.append(
    h('a', { href: '#results', class: 'cl-strip__link', 'aria-label': 'Jump to full results' },
      h('span', { class: 'cl-strip__item' }, h('b', null, fmt(d.abvPct, 1) + '%'), ' ABV'),
      h('span', { class: 'cl-strip__item' }, h('b', null, formatVolume(d.finalVolumeMl, pref))),
      h('span', { class: 'cl-strip__item' }, h('b', null, fmt(d.stdDrinks, 1)), ' std')));
}

export function renderResults(el, a, app) {
  clear(el);
  const d = a.result;
  const s = app.state.settings;
  const pref = s.unitPref;
  const card = h('section', { class: 'fam-card cl-card', 'aria-labelledby': 'res-h' },
    h('div', { class: 'cl-row cl-row--between' },
      h('h2', { id: 'res-h', class: 'cl-h2' }, 'Projected'),
      h('span', { class: 'fam-badge' }, 'Estimate')));
  el.append(card);

  if (a.empty) {
    card.append(h('p', { class: 'cl-muted' }, 'Strength, sugar, acidity and a flavor profile show up here as you build.'));
    return;
  }

  const stats = h('dl', { class: 'cl-stats' },
    stat('ABV', fmt(d.abvPct, 1) + '%', `${fmt(d.preAbvPct, 1)}% before ice`),
    stat('Final volume', formatVolume(d.finalVolumeMl, pref), `${formatVolume(d.waterMl, pref)} water`),
    stat('Standard drinks', fmt(d.stdDrinks, 2), 'US, 14 g ethanol'),
    stat('Sugar', fmt(d.sugarPer100, 1), 'g per 100 ml'),
    stat('Acidity', fmt(d.acidPct, 2) + '%', 'citric equivalent'),
    stat('Dilution', Math.round(d.dilution * 100) + '%', 'water added'));
  if (s.showKcal) stats.append(stat('Calories', Math.round(d.kcal) + ' kcal', 'alcohol + sugar'));
  card.append(stats);

  const method = METHODS[app.state.draft.method];
  const ice = ICE[app.state.draft.ice];
  card.append(h('p', { class: 'cl-hint' },
    `Assumes ${Math.round(d.dilution * 100)}% dilution for ${method ? method.label.toLowerCase() : 'this method'}`,
    app.state.draft.method !== 'none' && ice ? ` with ${ice.label.toLowerCase()}` : '',
    '. Real dilution depends on your ice and technique. ',
    h('a', { href: '#settings' }, 'Edit assumptions'), '.'));

  if (d.missing.length) {
    card.append(h('p', { class: 'cl-warn' }, `Not counted (not in inventory): ${d.missing.join(', ')}.`));
  }

  const notes = topNotes(d.flavor);
  const flavorCard = h('section', { class: 'fam-card cl-card', 'aria-labelledby': 'flv-h' },
    h('h2', { id: 'flv-h', class: 'cl-h2' }, 'Flavor profile'),
    radar([{ flavor: d.flavor, className: 'is-main' }], { label: 'Flavor profile: ' + (notes.length ? notes.join(', ') : 'mild') }),
    h('p', { class: 'cl-center' }, notes.length ? 'Leads with ' + listJoin(notes) + '.' : 'Mild across the board.'),
    h('p', { class: 'cl-hint' }, 'A heuristic: a volume-weighted blend of each ingredient\'s 0-5 flavor scores. Your palate wins. Adjust any ingredient\'s scores in ',
      h('a', { href: '#inventory' }, 'Inventory'), '.'));
  el.append(flavorCard);
}

export function listJoin(arr) {
  if (arr.length <= 1) return arr.join('');
  return arr.slice(0, -1).join(', ') + ' and ' + arr[arr.length - 1];
}

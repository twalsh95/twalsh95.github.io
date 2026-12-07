/* Results: the sticky summary strip and the full results panel (balance, numbers, flavor). */
import { h, clear, fmt, toast } from './ui.js';
import { formatVolume, formatAmount, METHODS, ICE, batch, pourCost, fromMl, round } from './engine.js';
import { applyFix } from './balance.js';
import { radar, topNotes } from './radar.js';

function stat(label, value, sub) {
  return h('div', { class: 'cl-stat' },
    h('dt', null, label),
    h('dd', null, value, sub ? h('span', { class: 'cl-stat__sub' }, sub) : null));
}

/* Badge for the drink's state: Zero-proof / Balanced / n tips. */
export function statusBadges(a) {
  const out = [];
  if (a.zeroProof) out.push(h('span', { class: 'fam-badge cl-badge--zero' }, a.result.traceAlcohol ? 'Zero-proof (<0.5%)' : 'Zero-proof 0.0%'));
  const n = a.flags.length;
  out.push(n ? h('span', { class: 'fam-badge cl-badge--warn' }, n === 1 ? '1 tip' : `${n} tips`)
    : h('span', { class: 'fam-badge cl-badge--ok' }, 'Balanced'));
  return out;
}

function abvText(d, zero) {
  if (!zero) return fmt(d.abvPct, 1) + '%';
  return d.abvPct > 0 ? fmt(d.abvPct, 2) + '%' : '0.0%';
}

export function renderStrip(el, a, app) {
  clear(el);
  const d = a.result;
  if (a.empty) { el.append(h('span', { class: 'cl-strip__empty' }, 'Add ingredients to see strength and balance.')); return; }
  const pref = app.state.settings.unitPref;
  el.append(
    h('a', { href: '#results', class: 'cl-strip__link', 'aria-label': 'Jump to full results' },
      a.zeroProof ? null : h('span', { class: 'cl-strip__item' }, h('b', null, abvText(d, false)), ' ABV'),
      h('span', { class: 'cl-strip__item' }, h('b', null, formatVolume(d.finalVolumeMl, pref))),
      a.zeroProof ? null : h('span', { class: 'cl-strip__item' }, h('b', null, fmt(d.stdDrinks, 1)), ' std'),
      statusBadges(a)));
}

export function renderResults(el, a, app) {
  clear(el);
  const d = a.result;
  const s = app.state.settings;
  const pref = s.unitPref;

  if (a.empty) {
    el.append(h('section', { class: 'fam-card cl-card' },
      h('h2', { class: 'cl-h2' }, 'Projected'),
      h('p', { class: 'cl-muted' }, 'Strength, sugar, acidity, balance tips and a flavor profile show up here as you build.')));
    return;
  }

  el.append(balanceCard(a, app));

  // Numbers
  const card = h('section', { class: 'fam-card cl-card', 'aria-labelledby': 'res-h' },
    h('div', { class: 'cl-row cl-row--between' },
      h('h2', { id: 'res-h', class: 'cl-h2' }, 'Projected'),
      h('span', { class: 'fam-badge' }, 'Estimate')));
  const stats = h('dl', { class: 'cl-stats' });
  if (a.zeroProof) {
    stats.append(
      stat('ABV', abvText(d, true), d.traceAlcohol ? 'trace, from bitters etc.' : 'no alcohol'),
      stat('Final volume', formatVolume(d.finalVolumeMl, pref), `${formatVolume(d.waterMl, pref)} water`),
      stat('Sugar', fmt(d.sugarPer100, 1), 'g per 100 ml'),
      stat('Acidity', fmt(d.acidPct, 2) + '%', 'citric equivalent'),
      stat('Structure', fmt(a.metrics.structure, 1), `target ${a.bands.structure}+`),
      stat('Concentration', fmt(a.metrics.concentration, 1), `target ${a.bands.concentration}+`),
      stat('Dilution', Math.round(d.dilution * 100) + '%', 'water added'));
  } else {
    stats.append(
      stat('ABV', abvText(d, false), `${fmt(d.preAbvPct, 1)}% before ice`),
      stat('Final volume', formatVolume(d.finalVolumeMl, pref), `${formatVolume(d.waterMl, pref)} water`),
      stat('Standard drinks', fmt(d.stdDrinks, 2), 'US, 14 g ethanol'),
      stat('Sugar', fmt(d.sugarPer100, 1), 'g per 100 ml'),
      stat('Acidity', fmt(d.acidPct, 2) + '%', 'citric equivalent'),
      stat('Dilution', Math.round(d.dilution * 100) + '%', 'water added'));
  }
  if (s.showKcal) stats.append(stat('Calories', Math.round(d.kcal) + ' kcal', 'alcohol + sugar'));
  card.append(stats);

  const method = METHODS[app.state.draft.method];
  const ice = ICE[app.state.draft.ice];
  card.append(h('p', { class: 'cl-hint' },
    `Assumes ${Math.round(d.dilution * 100)}% dilution for ${method ? method.label.toLowerCase() : 'this method'}`,
    app.state.draft.method !== 'none' && ice ? ` with ${ice.label.toLowerCase()}` : '',
    '. Real dilution depends on your ice and technique. ',
    h('a', { href: '#settings' }, 'Edit assumptions'), '.'));
  el.append(card);

  if (s.showCost) el.append(costCard(a, app));
  el.append(batchCard(a, app));

  // Flavor
  const notes = topNotes(d.flavor);
  el.append(h('section', { class: 'fam-card cl-card', 'aria-labelledby': 'flv-h' },
    h('h2', { id: 'flv-h', class: 'cl-h2' }, 'Flavor profile'),
    radar([{ flavor: d.flavor, className: 'is-main' }], { label: 'Flavor profile: ' + (notes.length ? notes.join(', ') : 'mild') }),
    h('p', { class: 'cl-center' }, notes.length ? 'Leads with ' + listJoin(notes) + '.' : 'Mild across the board.'),
    h('p', { class: 'cl-hint' }, 'A heuristic: a volume-weighted blend of each ingredient\'s 0-5 flavor scores. Your palate wins. Adjust any ingredient\'s scores in ',
      h('a', { href: '#inventory' }, 'Inventory'), '.')));
}

function balanceCard(a, app) {
  const card = h('section', { class: 'fam-card cl-card', 'aria-labelledby': 'bal-h' },
    h('div', { class: 'cl-row cl-row--between cl-row--wrap' },
      h('h2', { id: 'bal-h', class: 'cl-h2' }, 'Balance'),
      h('div', { class: 'cl-row' }, statusBadges(a))),
    h('p', { class: 'cl-muted cl-family' }, `Reads as: `, h('b', null, a.familyLabel.toLowerCase()), familyHint(a)));

  if (a.zeroProof) {
    const id = 'strict-' + Math.random().toString(36).slice(2, 6);
    const cb = h('input', { type: 'checkbox', id, checked: !!app.state.settings.strictZero });
    cb.addEventListener('change', () => { app.state.settings.strictZero = cb.checked; app.saveSettings(); });
    card.append(h('label', { class: 'cl-check', for: id }, cb, ' Strictly 0.0% (no bitters or kombucha with alcohol)'));
  }

  if (!a.flags.length) {
    card.append(h('p', { class: 'cl-ok' }, a.zeroProof
      ? 'Sweetness, acidity and structure sit where the zero-proof calibration drinks do.'
      : 'Sweetness, acidity, strength and dilution sit where the classics in this family do.'));
  }

  const list = h('ul', { class: 'cl-flags' });
  for (const f of a.flags) {
    const fixes = h('ol', { class: 'cl-fixes' });
    for (const fx of f.fixes) {
      fixes.append(h('li', { class: 'cl-fix' },
        h('div', { class: 'cl-fix__text' }, h('b', null, fx.text), h('span', { class: 'cl-fix__why' }, fx.why)),
        h('button', { type: 'button', class: 'fam-btn fam-btn--outline fam-btn--small', 'aria-label': `Apply: ${fx.text}`,
          onclick: () => {
            app.state.draft = applyFix(app.state.draft, fx.patch);
            app.draftChanged();
            app.emit('draft:replace');
            toast('Applied: ' + fx.text);
          } }, 'Apply')));
    }
    list.append(h('li', { class: 'cl-flag' },
      h('h3', { class: 'cl-flag__title' }, f.label),
      h('p', { class: 'cl-flag__detail' }, f.detail),
      f.fixes.length ? fixes : (f.id === 'missing' ? null : h('p', { class: 'cl-hint' }, 'No single in-stock change fixes this cleanly. Try rebalancing two ingredients, or check the inventory.'))));
  }
  if (a.flags.length) card.append(list);
  for (const n of a.notes) card.append(h('p', { class: 'cl-hint' }, n));
  card.append(h('p', { class: 'cl-hint' }, 'Targets come from where classic specs land. A tip is a starting point, not a rule. ',
    h('a', { href: '#settings' }, 'How this works'), '.'));
  return card;
}

function costCard(a, app) {
  const c = pourCost(app.state.draft, app.state.costs);
  const sym = (app.state.settings.currency || '$').slice(0, 3);
  return h('section', { class: 'fam-card cl-card', 'aria-labelledby': 'cost-h' },
    h('h2', { id: 'cost-h', class: 'cl-h2' }, 'Pour cost'),
    c.known
      ? h('p', null, h('b', { class: 'cl-big' }, sym + c.total.toFixed(2)), c.unknown ? ` for ${c.known} priced ingredient${c.known === 1 ? '' : 's'}; ${c.unknown} not priced yet.` : ' per drink.')
      : h('p', { class: 'cl-muted' }, 'No prices yet. Add bottle size and price to an ingredient in Inventory.'),
    h('p', { class: 'cl-hint' }, 'Prices stay in this browser only.'));
}

/* Batch: N servings, amounts in the user's unit (dashes and drops stay as they are), plus water. */
function batchCard(a, app) {
  const s = app.state.settings;
  const pref = s.unitPref;
  const n = Math.max(1, Math.min(500, Math.floor(Number(s.batchN) || 8)));
  const b = batch(app.state.draft, n, app.invIndex, s.assumptions);
  const input = h('input', { class: 'cl-input cl-num', type: 'number', inputmode: 'numeric', min: 1, max: 500, step: 1, value: String(n), id: 'batch-n' });
  input.addEventListener('change', () => { s.batchN = Math.max(1, Math.floor(Number(input.value) || 1)); app.saveSettings(); });
  const show = (ml, unit) => {
    if (unit === 'dash' || unit === 'drop' || unit === 'barspoon') return `${formatAmount(round(fromMl(ml, unit), 1), unit)} (${round(ml, 0)} ml)`;
    return pref === 'ml' ? `${round(ml, 0)} ml` : `${round(fromMl(ml, 'oz'), 2)} oz (${round(ml, 0)} ml)`;
  };
  const rows = b.lines.map((l) => h('tr', null, h('td', null, l.name), h('td', { class: 'cl-r' }, show(l.ml, l.unit))));
  rows.push(h('tr', { class: 'cl-batch__water' }, h('td', null, b.shaken ? 'Water (only if not shaking to order)' : 'Water (dilution)'), h('td', { class: 'cl-r' }, show(b.waterMl, 'oz'))));
  const det = h('details', { class: 'fam-card cl-card cl-details', open: batchOpen },
    h('summary', null, h('span', { class: 'cl-h2' }, 'Batch')),
    h('div', { class: 'cl-row' }, h('label', { for: 'batch-n', class: 'cl-label' }, 'Servings'), input),
    h('table', { class: 'cl-table' }, h('tbody', null, rows)),
    h('p', null, h('b', null, 'Yield: '), `${formatVolume(b.totalMl, pref)} with water, ${formatVolume(b.preVolumeMl, pref)} without.`),
    h('p', { class: 'cl-hint' }, b.shaken
      ? 'Shaken drinks: batch without water and shake each serving to order. Keep citrus out of a batch you hold for more than a shift.'
      : 'Stirred and built drinks: add the water to the bottle and chill, then pour straight into the glass.'));
  det.addEventListener('toggle', () => { batchOpen = det.open; });
  return det;
}
let batchOpen = false;

function familyHint(a) {
  const b = a.bands;
  if (a.zeroProof) return '. Checked for sweetness, acidity, structure and flavor concentration.';
  return `. Target ${b.abv[0]}-${b.abv[1]}% ABV, ${b.sugar[0]}-${b.sugar[1]} g/100 ml sugar.`;
}

export function listJoin(arr) {
  if (arr.length <= 1) return arr.join('');
  return arr.slice(0, -1).join(', ') + ' and ' + arr[arr.length - 1];
}

/* Results: the sticky summary strip and the full results panel (balance, numbers, flavor). */
import { h, clear, fmt, toast } from './ui.js';
import { formatVolume, METHODS, ICE } from './engine.js';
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

function familyHint(a) {
  const b = a.bands;
  if (a.zeroProof) return '. Checked for sweetness, acidity, structure and flavor concentration.';
  return `. Target ${b.abv[0]}-${b.abv[1]}% ABV, ${b.sugar[0]}-${b.sugar[1]} g/100 ml sugar.`;
}

export function listJoin(arr) {
  if (arr.length <= 1) return arr.join('');
  return arr.slice(0, -1).join(', ') + ' and ' + arr[arr.length - 1];
}

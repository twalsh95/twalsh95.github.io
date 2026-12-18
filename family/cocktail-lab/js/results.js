/* Results: the sticky summary strip and the full results panel (balance, numbers, flavor). */
import { h, clear, fmt, toast, select } from './ui.js';
import { formatVolume, formatAmount, METHODS, ICE, pourCost, fromMl, round, ML_PER_OZ, CONTAINERS, BATCH_DEFAULTS, batchPlan, serviceSteps, formatBatchVolume, formatBatchLine } from './engine.js';
import { applyFix, VERDICTS } from './balance.js';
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

/* A small cobbler shaker drawn in SVG. Its color is the drink's balance (VERDICTS in balance.js);
 * builder.js adds .is-shaking to give it a quick shake whenever the mix changes. */
export function shaker(color) {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 32 48');
  svg.setAttribute('class', 'cl-shaker cl-shaker--' + (color || 'none'));
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.innerHTML =
    '<g class="cl-shaker__drops"><circle cx="3" cy="10" r="1.6"/><circle cx="29" cy="7" r="1.3"/><circle cx="27" cy="15" r="1.1"/></g>' +
    '<g class="cl-shaker__body">' +
      '<rect x="13" y="1.5" width="6" height="4" rx="1.5"/>' +                       // cap
      '<path d="M10.5 6.5h11l1.5 8h-14z"/>' +                                       // strainer top
      '<path d="M8 15.5h16l-2.6 28a2 2 0 0 1-2 1.8h-6.8a2 2 0 0 1-2-1.8z"/>' +        // tin
      '<path class="cl-shaker__shine" d="M11.5 19l1.6 21"/>' +
    '</g>';
  return svg;
}

/* Tips stay hidden until she taps a shaker; a second tap hides them again. */
let tipsOpen = false;
export function tipsShown() { return tipsOpen; }

function shakerButton(v, app, where) {
  const info = VERDICTS[v.level] || VERDICTS.none;
  const hasTips = v.tips.length > 0;
  const b = h('button', { type: 'button', class: 'cl-shaker-btn cl-shaker-btn--' + where,
    'aria-label': `${info.label || 'Balance'}. ${hasTips ? (tipsOpen ? 'Hide tips' : 'Show tips') : 'Give it a shake'}`,
    'aria-expanded': hasTips ? String(tipsOpen) : null,
    'aria-controls': hasTips ? 'bal-tips' : null });
  b.append(shaker(info.color));
  b.addEventListener('click', () => {
    if (!hasTips) { shake([b.firstChild]); return; }
    tipsOpen = !tipsOpen;
    app.emit('tips', { open: tipsOpen, scroll: where === 'strip' && tipsOpen });
  });
  return b;
}

function verdictBadge(v) {
  const info = VERDICTS[v.level];
  if (!info || !info.label) return null;
  return h('span', { class: 'fam-badge cl-verdict cl-verdict--' + info.color }, info.label);
}

/* The nudge that tells her tips are waiting. */
function promptText(v) {
  if (v.level === 'polish') return 'Press the shaker for a tip to make it even better.';
  if (v.level === 'close') return 'Press the shaker for ways to bring it into range.';
  if (v.level === 'easy' || v.level === 'off') return 'Press the shaker for tips on this drink.';
  return '';
}

/** Restart the shake animation on the given shaker SVGs. */
export function shake(nodes) {
  nodes.forEach((n) => {
    if (!n || !n.classList) return;
    n.classList.remove('is-shaking');
    void n.getBoundingClientRect();   // restart the animation
    n.classList.add('is-shaking');
    // the inner parts' animations bubble up too: wait for the shaker's own one to end
    const done = (e) => { if (e.target !== n) return; n.classList.remove('is-shaking'); n.removeEventListener('animationend', done); };
    n.removeEventListener('animationend', n._clDone || done);
    n._clDone = done;
    n.addEventListener('animationend', done);
  });
}

export function renderStrip(el, a, app, v) {
  clear(el);
  const d = a.result;
  if (a.empty) { el.append(h('span', { class: 'cl-strip__empty' }, 'Add ingredients to see strength and balance.')); return; }
  const pref = app.state.settings.unitPref;
  el.append(h('div', { class: 'cl-strip__row' },
    shakerButton(v, app, 'strip'),
    h('a', { href: '#results', class: 'cl-strip__link', 'aria-label': 'Jump to full results' },
      a.zeroProof ? null : h('span', { class: 'cl-strip__item' }, h('b', null, abvText(d, false)), ' ABV'),
      h('span', { class: 'cl-strip__item' }, h('b', null, formatVolume(d.finalVolumeMl, pref))),
      a.zeroProof ? null : h('span', { class: 'cl-strip__item' }, h('b', null, fmt(d.stdDrinks, 1)), ' std'),
      a.zeroProof ? h('span', { class: 'fam-badge cl-badge--zero' }, 'Zero-proof') : null,
      verdictBadge(v))));
}

export function renderResults(el, a, app, v) {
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

  el.append(balanceCard(a, app, v));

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

function balanceCard(a, app, v) {
  const info = VERDICTS[v.level] || VERDICTS.none;
  const card = h('section', { class: 'fam-card cl-card cl-balance cl-balance--' + info.color, id: 'balance', 'aria-labelledby': 'bal-h' },
    h('div', { class: 'cl-row cl-row--between cl-row--wrap' },
      h('div', { class: 'cl-shaker-head' }, shakerButton(v, app, 'card'), h('h2', { id: 'bal-h', class: 'cl-h2' }, 'Balance')),
      verdictBadge(v)),
    h('p', { class: 'cl-muted cl-family' }, `Reads as: `, h('b', null, a.familyLabel.toLowerCase()), familyHint(a)));

  if (a.zeroProof) {
    const id = 'strict-' + Math.random().toString(36).slice(2, 6);
    const cb = h('input', { type: 'checkbox', id, checked: !!app.state.settings.strictZero });
    cb.addEventListener('change', () => { app.state.settings.strictZero = cb.checked; app.saveSettings(); });
    card.append(h('label', { class: 'cl-check', for: id }, cb, ' Strictly 0.0% (no bitters or kombucha with alcohol)'));
  }

  if (v.level === 'balanced') {
    card.append(h('p', { class: 'cl-ok' }, a.zeroProof
      ? 'Sweetness, acidity and structure sit where the zero-proof calibration drinks do.'
      : 'Sweetness, acidity, strength and dilution sit where the classics in this family do.'));
  } else {
    card.append(h('p', { class: 'cl-verdict-say' }, info.say));
  }

  const prompt = promptText(v);
  if (prompt && !tipsOpen) card.append(h('p', { class: 'cl-shake-prompt' }, prompt));

  if (tipsOpen && v.tips.length) {
    const box = h('div', { id: 'bal-tips', class: 'cl-tips' });
    if (v.level === 'easy' && v.oneFix) box.append(h('p', { class: 'cl-onefix' }, 'One change balances it: ', h('b', null, v.oneFix.text), '.'));
    const list = h('ul', { class: 'cl-flags' });
    for (const f of v.tips) {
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
    box.append(list);
    for (const n of a.notes) box.append(h('p', { class: 'cl-hint' }, n));
    box.append(h('p', { class: 'cl-hint' }, 'Targets come from where classic specs land. A tip is a starting point, not a rule. ',
      h('a', { href: '#settings' }, 'How this works'), '.'));
    card.append(box);
  } else {
    for (const n of a.notes) card.append(h('p', { class: 'cl-hint' }, n));
  }

  card.append(h('details', { class: 'cl-colorkey' },
    h('summary', null, 'What the shaker colors mean'),
    h('ul', null, ['green', 'purple', 'blue', 'yellow', 'red'].map((c) => {
      const k = Object.keys(VERDICTS).find((x) => VERDICTS[x].color === c);
      return h('li', null, h('span', { class: 'cl-dot cl-dot--' + c, 'aria-hidden': 'true' }), h('span', null, h('b', null, VERDICTS[k].label), ' · ', VERDICTS[k].say));
    }))));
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

/* Batch plan. Not batched: a collapsed card offering to make it one.
 * Batched: size (container or servings), water in the batch, the batch recipe,
 * and the per-drink service steps. Number fields commit on 'change' because the
 * whole panel re-renders on every edit. */
function batchCard(a, app) {
  const d = app.state.draft;
  const pref = app.state.settings.unitPref;
  if (!(d.batch && d.batch.enabled)) {
    const det = h('details', { class: 'fam-card cl-card cl-details', open: batchOpen },
      h('summary', null, h('span', { class: 'cl-h2' }, 'Batch')),
      h('p', null, 'Pre-make this drink in a bottle and finish it at service: juice, egg and tops are added per drink.'),
      h('button', { type: 'button', class: 'fam-btn fam-btn--outline', disabled: !d.lines.length,
        onclick: () => { d.batch = Object.assign({}, BATCH_DEFAULTS, d.batch || {}, { enabled: true }); batchOpen = true; app.draftChanged(); app.emit('draft:replace'); } }, 'Make it a batched drink'));
    det.addEventListener('toggle', () => { batchOpen = det.open; });
    return det;
  }

  const p = batchPlan(d, app.invIndex, app.state.settings.assumptions);
  const bs = p.settings;
  const set = (patch) => { d.batch = Object.assign({}, bs, patch, { enabled: true }); app.draftChanged(); };

  // Size
  const modeSeg = h('div', { class: 'cl-seg', role: 'group', 'aria-label': 'Batch size by' },
    h('button', { type: 'button', 'aria-pressed': String(bs.mode === 'volume'), onclick: () => set({ mode: 'volume' }) }, 'Container'),
    h('button', { type: 'button', 'aria-pressed': String(bs.mode === 'servings'), onclick: () => set({ mode: 'servings' }) }, 'Servings'));
  let sizeRow;
  if (bs.mode === 'volume') {
    const match = CONTAINERS.find((c) => Math.abs(c.ml - bs.volumeMl) < 0.5);
    const opts = Object.fromEntries(CONTAINERS.map((c) => [c.id, c.label]).concat([['custom', 'Custom size']]));
    const sel = select(opts, match ? match.id : 'custom', { class: 'cl-input', id: 'batch-container', 'aria-label': 'Container' });
    const inOz = pref !== 'ml';
    const custom = h('input', { class: 'cl-input cl-num', type: 'number', inputmode: 'decimal', min: 1, step: 'any', id: 'batch-vol',
      value: String(inOz ? round(bs.volumeMl / ML_PER_OZ, 1) : Math.round(bs.volumeMl)), 'aria-label': `Batch size in ${inOz ? 'oz' : 'ml'}` });
    sel.addEventListener('change', () => { const c = CONTAINERS.find((x) => x.id === sel.value); if (c) set({ volumeMl: c.ml }); else { custom.hidden = false; customUnit.hidden = false; custom.focus(); } });
    custom.addEventListener('change', () => { const v = Number(custom.value); if (v > 0) set({ volumeMl: inOz ? v * ML_PER_OZ : v }); });
    const customUnit = h('span', { class: 'cl-muted', hidden: !!match }, inOz ? 'oz' : 'ml');
    custom.hidden = !!match;
    sizeRow = h('div', { class: 'cl-row' }, sel, custom, customUnit);
  } else {
    const n = h('input', { class: 'cl-input cl-num', type: 'number', inputmode: 'numeric', min: 1, max: 2000, step: 1, id: 'batch-n', value: String(bs.servings) });
    n.addEventListener('change', () => { const v = Math.floor(Number(n.value)); if (v >= 1) set({ servings: v }); });
    sizeRow = h('div', { class: 'cl-row' }, h('label', { for: 'batch-n', class: 'cl-label' }, 'Drinks'), n);
  }

  // Water in the batch
  const waterCb = h('input', { type: 'checkbox', id: 'batch-water', checked: bs.preDilute > 0 });
  waterCb.addEventListener('change', () => set({ preDilute: waterCb.checked ? 0.2 : 0 }));
  const waterPct = h('input', { class: 'cl-input cl-num', type: 'number', inputmode: 'numeric', min: 1, max: 100, step: 1, id: 'batch-water-pct',
    value: String(Math.round(bs.preDilute * 100)), 'aria-label': 'Water as a percent of the batched ingredients' });
  waterPct.addEventListener('change', () => { const v = Number(waterPct.value); if (v >= 0 && v <= 100) set({ preDilute: v / 100 }); });

  // Batch recipe
  const show = (ml, unit) => formatBatchLine(ml, unit, pref);
  const rows = p.lines.map((l) => h('tr', null, h('td', null, l.name), h('td', { class: 'cl-r' }, show(l.ml, l.unit))));
  if (p.waterMl > 0) rows.push(h('tr', { class: 'cl-batch__water' }, h('td', null, 'Water'), h('td', { class: 'cl-r' }, show(p.waterMl, 'oz'))));

  const yieldText = !p.pourMl ? 'Nothing in the batch yet.'
    : bs.mode === 'volume'
      ? `Fills ${formatBatchVolume(p.totalMl, pref)}: ${p.servings} drink${p.servings === 1 ? '' : 's'}` + (p.leftoverMl >= 5 ? `, about ${formatBatchVolume(p.leftoverMl, pref)} left over.` : '.')
      : `${p.servings} drinks: ${formatBatchVolume(p.totalMl, pref)} of batch.`;

  return h('section', { class: 'fam-card cl-card', 'aria-labelledby': 'batch-h' },
    h('div', { class: 'cl-row cl-row--between' }, h('h2', { id: 'batch-h', class: 'cl-h2' }, 'Batch plan'), modeSeg),
    h('div', { class: 'cl-batch-size' }, sizeRow,
      h('label', { class: 'cl-check', for: 'batch-water' }, waterCb, ' Water in the batch (pre-diluted)'),
      bs.preDilute > 0 ? h('div', { class: 'cl-row' }, h('label', { for: 'batch-water-pct', class: 'cl-label' }, 'Water %'), waterPct,
        h('span', { class: 'cl-muted' }, 'of the batched ingredients')) : null),
    rows.length ? h('table', { class: 'cl-table' }, h('caption', { class: 'cl-label cl-left' }, 'In the batch'), h('tbody', null, rows)) : null,
    h('p', null, h('b', null, yieldText)),
    p.warnings.map((w) => h('p', { class: 'cl-warn' }, w)),
    h('h3', { class: 'cl-label' }, 'Per drink'),
    h('ol', { class: 'cl-steps' }, serviceSteps(p, d, pref).map((t) => h('li', null, t))),
    h('p', { class: 'cl-hint' }, bs.preDilute > 0
      ? 'The numbers above count the batch water plus the ice at service.'
      : 'No water in the batch, so the drink comes out the same as made to order. Set each line to "In batch" or "At service" in the spec.'));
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

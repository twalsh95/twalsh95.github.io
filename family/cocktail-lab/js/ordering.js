/* Order view: count what's on the shelf, set pars, get an order list; order for an event from a menu.
 * Counts, pars and bottle sizes stay in this browser (key "stock"); math is in order.js. */
import { h, clear, toast } from './ui.js';
import { CATEGORIES, ML_PER_OZ } from './engine.js';
import { SIZES, DEFAULT_SIZE_ML, cleanEntry, sizeFor, sizeLabel, parOrder, eventUsage, eventOrder, splitDrinks, orderText, fmtBottles } from './order.js';
import { printOrder } from './print.js';

export function mountOrdering(root, app) {
  const orderBox = h('div');
  const countBox = h('div');
  const eventBox = h('div');
  root.append(orderBox, eventBox, countBox);

  const stock = () => app.state.stock;
  const entry = (id) => stock().items[id] || {};
  const today = () => new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

  function setEntry(id, patch, counted) {
    const next = cleanEntry(Object.assign({}, entry(id), patch));
    if (Object.keys(next).length) stock().items[id] = next; else delete stock().items[id];
    if (counted) stock().countedAt = new Date().toISOString();
    app.saveStock();
  }

  /* ---------- Sending an order: copy, share sheet, print ---------- */
  function sendButtons(title, lines) {
    const text = () => orderText(title, lines);
    const none = !lines.some((l) => l.order > 0);
    const copy = async () => {
      try { await navigator.clipboard.writeText(text()); toast('Copied. Paste it into a text or email.'); }
      catch (e) {
        const t = h('textarea', { class: 'cl-input', rows: 8, readonly: true }); t.value = text();
        copyBox.replaceChildren(h('p', { class: 'cl-hint' }, 'Copy this:'), t); t.select();
      }
    };
    const copyBox = h('div');
    return h('div', null,
      h('div', { class: 'cl-actions cl-actions--top' },
        typeof navigator.share === 'function' ? h('button', { type: 'button', class: 'fam-btn', disabled: none,
          onclick: () => navigator.share({ title, text: text() }).catch(() => {}) }, 'Send…') : null,
        h('button', { type: 'button', class: 'fam-btn fam-btn--outline', disabled: none, onclick: copy }, 'Copy as text'),
        h('button', { type: 'button', class: 'fam-btn fam-btn--outline', disabled: none, onclick: () => printOrder(title, lines) }, 'Print')),
      copyBox);
  }

  function orderList(lines, meta) {
    const ul = h('ul', { class: 'cl-inv' });
    let cat = '';
    for (const l of lines) {
      if (l.category !== cat) { cat = l.category; ul.append(h('li', { class: 'cl-inv__cat' }, CATEGORIES[cat] || 'Other')); }
      ul.append(h('li', { class: 'cl-inv__row cl-order__row' + (l.order > 0 ? '' : ' is-out') },
        h('span', { class: 'cl-order__qty', 'aria-label': `Order ${l.order}` }, l.order > 0 ? `${l.order}×` : '–'),
        h('span', { class: 'cl-order__main' },
          h('span', { class: 'cl-inv__name' }, l.name, l.brand ? h('span', { class: 'cl-pick-brand' }, ' · ' + l.brand) : null),
          h('span', { class: 'cl-inv__meta' }, meta(l)))));
    }
    return ul;
  }

  /* ---------- Restock to par ---------- */
  function renderOrder() {
    clear(orderBox);
    const lines = parOrder(app.state.inventory, stock());
    const tracked = Object.values(stock().items).filter((e) => e.par > 0).length;
    const card = h('section', { class: 'fam-card cl-card', 'aria-labelledby': 'ord-h' },
      h('h2', { id: 'ord-h', class: 'cl-h2' }, 'Order list'),
      h('p', { class: 'cl-muted' }, tracked
        ? (lines.length ? `${lines.length} item${lines.length === 1 ? ' is' : 's are'} below par.` : 'Everything is at or above par.')
          + (stock().countedAt ? ` Last count: ${new Date(stock().countedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}.` : ' Nothing counted yet, so everything with a par counts as empty.')
        : 'Set a par (how many bottles you want on hand) for each bottle you reorder, under Count below. Anything under par shows up here.'));
    if (lines.length) {
      card.append(orderList(lines, (l) => `${l.counted ? fmtBottles(l.onHand) + ' on hand' : 'not counted'} · par ${fmtBottles(l.par)} · ${sizeLabel(l.sizeMl)}`));
      card.append(sendButtons(`Order · ${today()}`, lines));
    }
    orderBox.append(card);
  }

  /* ---------- Count ---------- */
  const filters = { show: 'in', q: '' };
  const countList = h('ul', { class: 'cl-inv' });
  const search = h('input', { class: 'cl-input', type: 'search', placeholder: 'Search', 'aria-label': 'Search bottles', autocomplete: 'off' });
  search.addEventListener('input', () => { filters.q = search.value.trim().toLowerCase(); renderCountList(); });
  const showSel = h('select', { class: 'cl-input', 'aria-label': 'Which bottles' },
    h('option', { value: 'in' }, 'In stock'), h('option', { value: 'tracked' }, 'With a par'), h('option', { value: 'all' }, 'Everything'));
  showSel.addEventListener('change', () => { filters.show = showSel.value; renderCountList(); });

  function renderCount() {
    clear(countBox);
    countBox.append(h('section', { class: 'fam-card cl-card', 'aria-labelledby': 'cnt-h' },
      h('h2', { id: 'cnt-h', class: 'cl-h2' }, 'Count'),
      h('p', { class: 'cl-muted' }, 'On hand is in bottles; use tenths for an open one (0.5 is half). Par is how many you want after an order. Leave par empty for things you don\'t reorder.'),
      h('div', { class: 'cl-grid2 cl-gap' }, search, showSel),
      h('div', { class: 'cl-actions' },
        h('button', { type: 'button', class: 'fam-btn fam-btn--quiet', onclick: () => {
          if (!confirm('Start a new count? This clears every on-hand number (pars and bottle sizes stay).')) return;
          for (const id of Object.keys(stock().items)) setEntry(id, { onHand: undefined });
          stock().countedAt = null; app.saveStock(); renderCountList();
          toast('Counts cleared');
        } }, 'Start a new count'))),
      countList);
    renderCountList();
  }

  function matches(i) {
    if (filters.show === 'in' && !i.inStock) return false;
    if (filters.show === 'tracked' && !(entry(i.id).par > 0)) return false;
    if (filters.q && !(i.name + ' ' + (i.brand || '')).toLowerCase().includes(filters.q)) return false;
    return true;
  }

  function countRow(i) {
    const e = entry(i.id);
    const onHand = h('input', { class: 'cl-input cl-amount', type: 'number', inputmode: 'decimal', min: 0, step: 0.1,
      value: e.onHand === undefined ? '' : String(e.onHand), placeholder: '–', 'aria-label': `${i.name}: bottles on hand` });
    onHand.addEventListener('change', () => setEntry(i.id, { onHand: onHand.value === '' ? undefined : onHand.value }, true));
    const step = (d) => {
      const v = Math.max(0, Math.round(((Number(onHand.value) || 0) + d) * 10) / 10);
      onHand.value = String(v);
      setEntry(i.id, { onHand: v }, true);
    };
    const par = h('input', { class: 'cl-input cl-amount', type: 'number', inputmode: 'decimal', min: 0, step: 1,
      value: e.par ? String(e.par) : '', placeholder: '–', 'aria-label': `${i.name}: par` });
    par.addEventListener('change', () => setEntry(i.id, { par: par.value }));
    const defMl = DEFAULT_SIZE_ML[i.category] || 750;
    const opts = SIZES.slice();
    if (e.sizeMl && !opts.some((s) => Math.abs(s.ml - e.sizeMl) < 1)) opts.push({ ml: e.sizeMl, label: sizeLabel(e.sizeMl) });
    const size = h('select', { class: 'cl-input cl-order__size', 'aria-label': `${i.name}: bottle size` },
      opts.map((s) => h('option', { value: String(s.ml), selected: Math.abs(sizeFor(i, e) - s.ml) < 1 }, s.label)));
    size.addEventListener('change', () => setEntry(i.id, { sizeMl: Number(size.value) === defMl ? undefined : size.value }));
    return h('li', { class: 'cl-inv__row cl-count' + (i.inStock ? '' : ' is-out') },
      h('span', { class: 'cl-inv__name' }, i.name, i.brand ? h('span', { class: 'cl-pick-brand' }, ' · ' + i.brand) : null),
      h('div', { class: 'cl-count__fields' },
        h('div', { class: 'cl-count__field' }, h('span', { class: 'cl-count__label' }, 'On hand'),
          h('div', { class: 'cl-line__controls' },
            h('button', { type: 'button', class: 'cl-step', 'aria-label': `One less ${i.name}`, onclick: () => step(-1) }, '−'),
            onHand,
            h('button', { type: 'button', class: 'cl-step', 'aria-label': `One more ${i.name}`, onclick: () => step(1) }, '+'))),
        h('div', { class: 'cl-count__field' }, h('span', { class: 'cl-count__label' }, 'Par'), par),
        h('div', { class: 'cl-count__field' }, h('span', { class: 'cl-count__label' }, 'Bottle'), size)));
  }

  function renderCountList() {
    clear(countList);
    const items = app.state.inventory.filter(matches).sort((a, b) =>
      Object.keys(CATEGORIES).indexOf(a.category) - Object.keys(CATEGORIES).indexOf(b.category) || a.name.localeCompare(b.name));
    let cat = '';
    for (const i of items) {
      if (i.category !== cat) { cat = i.category; countList.append(h('li', { class: 'cl-inv__cat' }, CATEGORIES[cat])); }
      countList.append(countRow(i));
    }
    if (!items.length) countList.append(h('li', { class: 'cl-empty' }, 'Nothing matches.'));
  }

  /* ---------- Event ---------- */
  const ev = { menuId: '', guests: 20, perGuest: 2, keepPar: false, counts: {} };
  function menuRecipes(m) { return m ? m.recipeIds.map((id) => app.state.recipes.find((r) => r.id === id)).filter(Boolean) : []; }
  function resplit() {
    const m = app.state.menus.find((x) => x.id === ev.menuId);
    ev.counts = splitDrinks(menuRecipes(m).map((r) => r.id), ev.guests * ev.perGuest);
  }

  function renderEvent() {
    clear(eventBox);
    const card = h('section', { class: 'fam-card cl-card', 'aria-labelledby': 'ev-h' }, h('h2', { id: 'ev-h', class: 'cl-h2' }, 'Order for an event'));
    eventBox.append(card);
    const menus = app.state.menus.filter((m) => menuRecipes(m).length);
    if (!menus.length) { card.append(h('p', { class: 'cl-muted' }, 'Make a menu under Recipes first. Then pick it here with a guest count to see how many bottles the event needs.')); return; }
    if (!menus.some((m) => m.id === ev.menuId)) { ev.menuId = menus[0].id; resplit(); }
    const m = menus.find((x) => x.id === ev.menuId);
    const recipes = menuRecipes(m);

    const menuSel = h('select', { class: 'cl-input', id: 'ev-menu' }, menus.map((x) => h('option', { value: x.id, selected: x.id === ev.menuId }, x.name)));
    menuSel.addEventListener('change', () => { ev.menuId = menuSel.value; resplit(); renderEvent(); });
    const numIn = (id, v, label, onSet) => {
      const el = h('input', { class: 'cl-input cl-num', type: 'number', inputmode: 'numeric', min: 0, step: 1, id, value: String(v), 'aria-label': label });
      el.addEventListener('change', () => { onSet(Math.max(0, Math.floor(Number(el.value) || 0))); resplit(); renderEvent(); });
      return el;
    };
    const keep = h('input', { type: 'checkbox', id: 'ev-keep', checked: ev.keepPar });
    keep.addEventListener('change', () => { ev.keepPar = keep.checked; renderEvent(); });

    const drinks = h('table', { class: 'cl-table' },
      h('thead', null, h('tr', null, h('th', null, 'Drink'), h('th', { class: 'cl-r' }, 'How many'))),
      h('tbody', null, recipes.map((r) => {
        const n = h('input', { class: 'cl-input cl-num', type: 'number', inputmode: 'numeric', min: 0, step: 1, value: String(ev.counts[r.id] || 0), 'aria-label': `${r.name || 'Untitled'}: how many` });
        n.addEventListener('change', () => { ev.counts[r.id] = Math.max(0, Math.floor(Number(n.value) || 0)); renderEvent(); });
        return h('tr', null, h('td', null, r.name || 'Untitled'), h('td', { class: 'cl-r' }, n));
      })));
    const total = recipes.reduce((s, r) => s + (ev.counts[r.id] || 0), 0);

    const names = {};
    for (const r of recipes) for (const l of r.lines) if (l.snapshot && l.snapshot.name) names[l.ingredientId] = l.snapshot.name;
    const usage = eventUsage(recipes, ev.counts, app.invIndex, app.state.settings.assumptions);
    const lines = eventOrder(usage, app.state.inventory, stock(), { keepPar: ev.keepPar, names });
    const pref = app.state.settings.unitPref;
    const amount = (ml) => pref === 'ml' ? `${Math.round(ml)} ml` : `${Math.round(ml / ML_PER_OZ * 10) / 10} oz`;
    const notStocked = lines.filter((l) => !l.inStock).map((l) => l.name);
    const uncounted = lines.filter((l) => l.inStock && !l.counted).length;

    card.append(
      h('div', { class: 'cl-field' }, h('label', { for: 'ev-menu' }, 'Menu'), menuSel),
      h('div', { class: 'cl-grid2' },
        h('div', { class: 'cl-field' }, h('label', { for: 'ev-guests' }, 'Guests'), numIn('ev-guests', ev.guests, 'Guests', (v) => { ev.guests = v; })),
        h('div', { class: 'cl-field' }, h('label', { for: 'ev-per' }, 'Drinks per guest'), numIn('ev-per', ev.perGuest, 'Drinks per guest', (v) => { ev.perGuest = v; }))),
      h('p', { class: 'cl-hint' }, `Split evenly across the menu. Change any count; changing guests or drinks per guest splits it again.`),
      drinks,
      h('p', { class: 'cl-label' }, `${total} drink${total === 1 ? '' : 's'}`),
      h('label', { class: 'cl-check', for: 'ev-keep' }, keep, ' Also bring everything back up to par afterwards'),
      lines.length ? orderList(lines, (l) =>
        `uses ${amount(l.ml)} (${fmtBottles(l.need)} × ${sizeLabel(l.sizeMl)})` +
        (l.counted ? ` · ${fmtBottles(l.onHand)} on hand` : ' · not counted') +
        (ev.keepPar && l.par ? ` · par ${fmtBottles(l.par)}` : '') +
        (l.inStock ? '' : ' · not on your shelf')) : h('p', { class: 'cl-hint' }, 'Set some drink counts to see what the event needs.'),
      notStocked.length ? h('p', { class: 'cl-warn' }, `Not in your stock: ${notStocked.join(', ')}. Swap them in the recipe or buy them for this.`) : null,
      uncounted ? h('p', { class: 'cl-hint' }, `${uncounted} bottle${uncounted === 1 ? ' hasn\'t' : 's haven\'t'} been counted, so ${uncounted === 1 ? 'it counts' : 'they count'} as empty. Count ${uncounted === 1 ? 'it' : 'them'} below for a smaller order.`) : null,
      h('p', { class: 'cl-hint' }, 'Amounts are straight from the specs, with no spill or extra. Ice and dilution water are not included.'),
      lines.length ? sendButtons(`${m.name} · ${ev.guests} guests · order`, lines) : null);
  }

  function renderAll() { renderOrder(); renderEvent(); renderCount(); }
  app.on('stock', () => { renderOrder(); renderEvent(); });
  app.on('inventory', renderAll);
  app.on('recipes', renderEvent);
  app.on('settings', renderEvent);
  renderAll();
}

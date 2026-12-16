/* Inventory view: list, filters, editor with flavor sliders, import/export, seed merge, reset. */
import { h, clear, field, select, toast, downloadJson, pickJsonFile } from './ui.js';
import { CATEGORIES, FLAVOR_KEYS } from './engine.js';
import { FLAVOR_LABELS } from './radar.js';
import { normalizeIngredient, extractIngredients, mergeIngredients, newSeedItems, makeId,
  seedBaseFor, seedUpdates, applySeedUpdates, describeUpdate } from './data.js';

export function mountInventory(root, app) {
  const filters = { q: '', cat: '', stock: 'all', verify: false };

  const search = h('input', { class: 'cl-input', type: 'search', placeholder: 'Search', 'aria-label': 'Search inventory', autocomplete: 'off' });
  search.addEventListener('input', () => { filters.q = search.value.trim().toLowerCase(); renderList(); });
  const cat = select(Object.assign({ '': 'All categories' }, CATEGORIES), '', { class: 'cl-input', 'aria-label': 'Category' });
  cat.addEventListener('change', () => { filters.cat = cat.value; renderList(); });
  const stock = select({ all: 'All stock', in: 'In stock', out: 'Out of stock' }, 'all', { class: 'cl-input', 'aria-label': 'Stock filter' });
  stock.addEventListener('change', () => { filters.stock = stock.value; renderList(); });
  const verifyBox = h('input', { type: 'checkbox', id: 'inv-verify' });
  verifyBox.addEventListener('change', () => { filters.verify = verifyBox.checked; renderList(); });

  const count = h('p', { class: 'cl-hint', 'aria-live': 'polite' });
  const list = h('ul', { class: 'cl-inv' });
  const seedBox = h('div');

  root.append(
    h('section', { class: 'fam-card cl-card', 'aria-labelledby': 'inv-h' },
      h('div', { class: 'cl-row cl-row--between' },
        h('h2', { id: 'inv-h', class: 'cl-h2' }, 'Inventory'),
        h('button', { type: 'button', class: 'fam-btn fam-btn--small', onclick: () => edit(null) }, '+ Add')),
      h('p', { class: 'cl-muted' }, 'Only in-stock items are suggested as fixes. Values are typical for each style until you check the bottle and mark it verified.'),
      search,
      h('div', { class: 'cl-grid2 cl-gap' }, cat, stock),
      h('label', { class: 'cl-check', for: 'inv-verify' }, verifyBox, ' Only items that still need verifying'),
      count),
    list,
    h('section', { class: 'fam-card cl-card', 'aria-labelledby': 'inv-data-h' },
      h('h2', { id: 'inv-data-h', class: 'cl-h2' }, 'Inventory file'),
      h('p', { class: 'cl-muted' }, 'Export to back up or to move to another device. Import merges by id: matching items are replaced, new ones are added.'),
      h('div', { class: 'cl-actions' },
        h('button', { type: 'button', class: 'fam-btn fam-btn--outline', onclick: exportInv }, 'Export JSON'),
        h('button', { type: 'button', class: 'fam-btn fam-btn--outline', onclick: importInv }, 'Import JSON')),
      seedBox,
      h('button', { type: 'button', class: 'fam-btn fam-btn--quiet cl-danger', onclick: resetInv }, 'Reset to bar list')));

  function matches(i) {
    if (filters.cat && i.category !== filters.cat) return false;
    if (filters.stock === 'in' && !i.inStock) return false;
    if (filters.stock === 'out' && i.inStock) return false;
    if (filters.verify && i.verified) return false;
    if (filters.q && !(i.name + ' ' + (i.brand || '') + ' ' + i.notes).toLowerCase().includes(filters.q)) return false;
    return true;
  }

  function update(id, patch) {
    app.setInventory(app.state.inventory.map((i) => (i.id === id ? Object.assign({}, i, patch) : i)));
  }

  function row(i) {
    const stockId = 'stk-' + i.id;
    const cb = h('input', { type: 'checkbox', id: stockId, checked: i.inStock });
    cb.addEventListener('change', () => update(i.id, { inStock: cb.checked }));
    return h('li', { class: 'cl-inv__row' + (i.inStock ? '' : ' is-out') },
      h('button', { type: 'button', class: 'cl-inv__main', onclick: () => edit(i), 'aria-label': `Edit ${i.name}` },
        h('span', { class: 'cl-inv__name' }, i.name, i.brand ? h('span', { class: 'cl-pick-brand' }, ' · ' + i.brand) : null),
        h('span', { class: 'cl-inv__meta' },
          `${CATEGORIES[i.category]} · ${i.abv}% · ${i.sugarGPer100ml} g sugar · ${i.acidPct}% acid`,
          i.verified ? h('span', { class: 'fam-badge cl-badge--ok' }, 'Verified') : (i.estimated ? h('span', { class: 'fam-badge' }, 'Estimated') : null))),
      h('label', { class: 'cl-inv__stock', for: stockId }, cb, h('span', null, 'In stock')));
  }

  function renderList() {
    clear(list);
    const items = app.state.inventory.filter(matches).sort((a, b) =>
      Object.keys(CATEGORIES).indexOf(a.category) - Object.keys(CATEGORIES).indexOf(b.category) || a.name.localeCompare(b.name));
    const total = app.state.inventory.length;
    const inStock = app.state.inventory.filter((i) => i.inStock).length;
    const toVerify = app.state.inventory.filter((i) => !i.verified).length;
    count.textContent = `${items.length} shown · ${total} total · ${inStock} in stock · ${toVerify} to verify`;
    let lastCat = '';
    for (const i of items) {
      if (i.category !== lastCat) { lastCat = i.category; list.append(h('li', { class: 'cl-inv__cat' }, CATEGORIES[i.category])); }
      list.append(row(i));
    }
    if (!items.length) list.append(h('li', { class: 'cl-empty' }, 'Nothing matches these filters.'));
    renderSeed();
  }

  function renderSeed() {
    clear(seedBox);
    if (!app.state.seed) return;
    const seed = app.state.seed.ingredients;
    const fresh = newSeedItems(app.state.inventory, seed);
    if (fresh.length) {
      seedBox.append(h('p', { class: 'cl-muted' }, `The library has ${fresh.length} item${fresh.length === 1 ? '' : 's'} you don't have yet (new ones, or ones you deleted).`),
        h('button', { type: 'button', class: 'fam-btn fam-btn--outline', onclick: () => {
          app.setSeedBase(Object.assign({}, app.state.seedBase, seedBaseFor(fresh)));
          app.setInventory(app.state.inventory.concat(fresh.map((i) => JSON.parse(JSON.stringify(i)))));
          toast(`Added ${fresh.length} item${fresh.length === 1 ? '' : 's'}`);
        } }, `Add ${fresh.length} from library`));
    }
    // Corrections to bottles she hasn't edited (fields she changed are kept; verified items are left alone).
    const updates = seedUpdates(app.state.inventory, seed, app.state.seedBase);
    if (updates.length) {
      const n = updates.length, s = n === 1 ? '' : 's';
      seedBox.append(
        h('p', { class: 'cl-muted' }, `The library has corrected values for ${n} item${s}. Anything you changed yourself stays as you set it.`),
        h('details', { class: 'cl-details' }, h('summary', null, 'What changes'),
          h('ul', { class: 'cl-hint' }, updates.map((u) => h('li', null, describeUpdate(u))))),
        h('button', { type: 'button', class: 'fam-btn fam-btn--outline', onclick: () => {
          const r = applySeedUpdates(app.state.inventory, updates, seed, app.state.seedBase);
          app.setSeedBase(r.base);
          app.setInventory(r.list);
          toast(`Updated ${n} item${s}`);
        } }, `Update ${n} item${s}`));
    }
  }

  function exportInv() {
    const date = new Date().toISOString().slice(0, 10);
    downloadJson(`cocktail-lab-inventory-${date}.json`, { schema: 1, seedVersion: 'export-' + date, ingredients: app.state.inventory });
  }

  async function importInv() {
    try {
      const data = await pickJsonFile();
      if (!data) return;
      const incoming = extractIngredients(data);
      if (!incoming) throw new Error('No ingredient list found in that file.');
      const r = mergeIngredients(app.state.inventory, incoming);
      app.setInventory(r.list);
      toast(`Imported: ${r.added} added, ${r.updated} updated${r.skipped ? `, ${r.skipped} skipped` : ''}`);
    } catch (e) { toast(e.message || 'Import failed'); }
  }

  function resetInv() {
    if (!confirm('Replace your whole inventory with the starter library? Your edits, added items and stock settings will be lost. (Export first if you want a copy.)')) return;
    app.setSeedBase(seedBaseFor(app.state.seed.ingredients));
    app.setInventory(JSON.parse(JSON.stringify(app.state.seed.ingredients)));
    toast('Inventory reset');
  }

  /* ---------- Editor ---------- */
  let dlg = null;
  function edit(item) {
    const isNew = !item;
    const ing = item ? JSON.parse(JSON.stringify(item)) : {
      name: '', brand: '', category: 'spirit', abv: 40, sugarGPer100ml: 0, acidPct: 0,
      flavor: Object.fromEntries(FLAVOR_KEYS.map((k) => [k, 0])), inStock: true, estimated: true, verified: false, notes: ''
    };
    if (!dlg) { dlg = h('dialog', { class: 'cl-sheet', 'aria-labelledby': 'ed-title' }); document.body.append(dlg); }
    clear(dlg);

    const text = (k, props = {}) => {
      const el = h('input', Object.assign({ class: 'cl-input', type: 'text', value: ing[k] || '', autocomplete: 'off' }, props));
      el.addEventListener('input', () => { ing[k] = el.value; });
      return el;
    };
    const number = (k, props = {}) => {
      const el = h('input', Object.assign({ class: 'cl-input', type: 'number', inputmode: 'decimal', step: 'any', min: 0, value: String(ing[k] ?? 0) }, props));
      el.addEventListener('input', () => { ing[k] = el.value === '' ? 0 : Number(el.value); });
      return el;
    };
    const check = (k, label) => {
      const id = 'ed-' + k;
      const el = h('input', { type: 'checkbox', id, checked: !!ing[k] });
      el.addEventListener('change', () => { ing[k] = el.checked; });
      return h('label', { class: 'cl-check', for: id }, el, ' ' + label);
    };
    const tag = (t, label) => {
      const id = 'ed-tag-' + t;
      const has = Array.isArray(ing.tags) && ing.tags.includes(t);
      const el = h('input', { type: 'checkbox', id, checked: has });
      el.addEventListener('change', () => {
        const set = new Set(ing.tags || []);
        if (el.checked) set.add(t); else set.delete(t);
        ing.tags = [...set];
      });
      return h('label', { class: 'cl-check', for: id }, el, ' ' + label);
    };
    const catSel = select(CATEGORIES, ing.category, { class: 'cl-input' });
    catSel.addEventListener('change', () => { ing.category = catSel.value; });

    const sliders = h('div', { class: 'cl-sliders' }, FLAVOR_KEYS.map((k) => {
      const id = 'ed-fl-' + k;
      const out = h('output', { for: id, class: 'cl-slider__val' }, String(ing.flavor[k] || 0));
      const r = h('input', { type: 'range', id, min: 0, max: 5, step: 0.5, value: String(ing.flavor[k] || 0), class: 'cl-slider' });
      r.addEventListener('input', () => { ing.flavor[k] = Number(r.value); out.textContent = r.value; });
      return h('div', { class: 'cl-slider__row' }, h('label', { for: id }, FLAVOR_LABELS[k]), r, out);
    }));

    const close = () => dlg.close();
    const saveBtn = h('button', { type: 'button', class: 'fam-btn', onclick: () => {
      const ids = new Set(app.state.inventory.map((i) => i.id));
      if (isNew) ing.id = makeId(ing.name, ids);
      const clean = normalizeIngredient(ing, ids);
      if (!clean) { toast('Give it a name first'); return; }
      const list = isNew ? app.state.inventory.concat(clean) : app.state.inventory.map((i) => (i.id === clean.id ? clean : i));
      saveCost(clean.id);
      app.setInventory(list);
      toast(isNew ? `Added ${clean.name}` : `Saved ${clean.name}`);
      close();
    } }, isNew ? 'Add ingredient' : 'Save');

    const del = isNew ? null : h('button', { type: 'button', class: 'fam-btn fam-btn--quiet cl-danger', onclick: () => {
      const used = app.state.recipes.filter((r) => r.lines.some((l) => l.ingredientId === ing.id)).map((r) => r.name || 'Untitled');
      const msg = used.length
        ? `Delete ${ing.name}? It is used in: ${used.slice(0, 5).join(', ')}${used.length > 5 ? '…' : ''}. Those recipes keep a copy of its values.`
        : `Delete ${ing.name}?`;
      if (!confirm(msg)) return;
      // Recipes that use it keep a snapshot so their numbers still work.
      for (const r of app.state.recipes) for (const l of r.lines) if (l.ingredientId === ing.id && !l.snapshot) l.snapshot = item;
      app.saveRecipes && app.saveRecipes();
      app.setInventory(app.state.inventory.filter((i) => i.id !== ing.id));
      toast(`Deleted ${ing.name}`);
      close();
    } }, 'Delete');

    // Pour cost: stored separately in localStorage (never in the inventory file or exports of it).
    const cost = Object.assign({ bottleMl: '', price: '' }, (!isNew && app.state.costs[ing.id]) || {});
    const costInput = (k, label, props) => {
      const el = h('input', Object.assign({ class: 'cl-input', type: 'number', inputmode: 'decimal', step: 'any', min: 0, value: cost[k] === '' ? '' : String(cost[k]) }, props));
      el.addEventListener('input', () => { cost[k] = el.value; });
      return field(label, el);
    };
    const extra = app.state.settings.showCost ? h('div', null,
      h('h3', { class: 'cl-h3' }, 'Pour cost'),
      h('div', { class: 'cl-grid2' }, costInput('bottleMl', 'Bottle size (ml)', { placeholder: '750' }), costInput('price', 'Bottle price', { placeholder: '0.00' })),
      h('p', { class: 'cl-hint' }, 'Kept in this browser only. Not included in inventory exports or share links.')) : null;
    const saveCost = (id) => {
      if (!app.state.settings.showCost) return;
      const ml = Number(cost.bottleMl), price = Number(cost.price);
      if (cost.bottleMl !== '' && cost.price !== '' && ml > 0 && price >= 0) app.state.costs[id] = { bottleMl: ml, price };
      else delete app.state.costs[id];
      app.saveCosts();
    };

    dlg.append(
      h('div', { class: 'cl-sheet__head' },
        h('h2', { id: 'ed-title', class: 'cl-sheet__title' }, isNew ? 'New ingredient' : 'Edit ingredient'),
        h('button', { type: 'button', class: 'fam-btn fam-btn--quiet', 'aria-label': 'Close without saving', onclick: close }, '✕')),
      h('div', { class: 'cl-sheet__body' },
        field('Name', text('name', { placeholder: 'Blanco tequila' })),
        field('Brand', text('brand', { placeholder: 'Optional' })),
        field('Category', catSel),
        h('div', { class: 'cl-grid3' },
          field('ABV %', number('abv', { max: 100 })),
          field('Sugar g/100 ml', number('sugarGPer100ml', { max: 100 })),
          field('Acid %', number('acidPct', { max: 20 }))),
        h('p', { class: 'cl-hint' }, 'Sugar from the nutrition label: grams per serving ÷ serving ml × 100. Acid is citric-equivalent; fresh lime and lemon are about 6.'),
        check('inStock', 'In stock'),
        check('verified', 'Verified against the bottle'),
        check('estimated', 'Values are estimates'),
        h('h3', { class: 'cl-h3' }, 'Flavor (0-5)'),
        h('p', { class: 'cl-hint' }, 'Your palate overrides the defaults. These feed the radar chart and the bitterness and structure checks.'),
        sliders,
        field('Intensity', (() => {
          const el = h('input', { class: 'cl-input cl-num', type: 'number', inputmode: 'decimal', step: 'any', min: 0, value: String(ing.intensity || 1) });
          el.addEventListener('input', () => { ing.intensity = Number(el.value) || 1; });
          return el;
        })(), 'How much a small pour counts in the flavor profile. 1 for most things; bitters 15.'),
        tag('carbonated', 'Carbonated (counts as a top, adds structure)'),
        tag('salt', 'Salt / saline'),
        extra,
        field('Notes', (() => { const t = h('textarea', { class: 'cl-input', rows: 3 }); t.value = ing.notes || ''; t.addEventListener('input', () => { ing.notes = t.value; }); return t; })()),
        h('div', { class: 'cl-actions' }, saveBtn, del)));
    if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', '');
  }

  app.on('inventory', renderList);
  renderList();
  return { edit };
}

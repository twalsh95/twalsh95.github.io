/* Build view: the recipe editor plus the live results panel. */
import { h, clear, parseAmount, field, select, toast } from './ui.js';
import { UNITS, METHODS, ICE, SERVES, ML_PER_OZ, round, hasTag, BATCH_DEFAULTS, isAtService, defaultAtService } from './engine.js';
import { pickIngredient } from './picker.js';
import { renderResults, renderStrip, shake } from './results.js';
import { shareRecipe, exportRecipe } from './recipes.js';
import { printSpecCards } from './print.js';

const STEPS = { oz: 0.25, ml: 5, dash: 1, barspoon: 1, drop: 1, top: 0.5 };

export function blankRecipe() {
  return { name: '', lines: [], method: 'shake', ice: 'standard', serve: 'up', glass: '', garnish: '', notes: '' };
}

/* Sensible starting unit and amount for a new line. */
function defaultsFor(ing, pref) {
  if (ing.category === 'bitters') return { unit: 'dash', amount: 2 };
  if (hasTag(ing, 'salt')) return { unit: 'drop', amount: 3 };
  if (ing.category === 'mixer' || hasTag(ing, 'carbonated')) return { unit: 'top', amount: 4 };
  if ((ing.intensity || 1) >= 8) return { unit: 'dash', amount: 1 };
  const oz = ing.category === 'spirit' || ing.category === 'na_spirit' ? 2 : 0.75;
  return pref === 'ml' ? { unit: 'ml', amount: round(oz * ML_PER_OZ, 0) } : { unit: 'oz', amount: oz };
}

export function mountBuilder(root, app) {
  const els = {};

  const nameInput = h('input', { class: 'cl-input cl-input--title', type: 'text', placeholder: 'Untitled drink', 'aria-label': 'Drink name', autocomplete: 'off' });
  nameInput.addEventListener('input', () => { app.state.draft.name = nameInput.value; app.draftChanged(); });

  const unitToggle = h('div', { class: 'cl-seg', role: 'group', 'aria-label': 'Measure in' },
    ['oz', 'ml'].map((u) => h('button', { type: 'button', 'data-unit': u, 'aria-pressed': 'false', onclick: () => setUnitPref(u) }, u)));

  els.lines = h('ol', { class: 'cl-lines', 'aria-label': 'Ingredients' });

  // Batched: the drink is pre-made in a bottle and finished at service.
  els.batched = h('input', { type: 'checkbox', id: 'batched' });
  els.batched.addEventListener('change', () => {
    const d = app.state.draft;
    d.batch = Object.assign({}, BATCH_DEFAULTS, d.batch || {}, { enabled: els.batched.checked });
    app.draftChanged();
    renderLines();
  });
  const batchedRow = h('label', { class: 'cl-check cl-batched', for: 'batched' }, els.batched,
    h('span', null, h('strong', null, 'Batched'), h('span', { class: 'cl-muted' }, ' Pre-made, finished at service')));
  const addBtn = h('button', { type: 'button', class: 'fam-btn fam-btn--outline cl-add', onclick: addLine }, '+ Add ingredient');

  els.method = select(Object.fromEntries(Object.entries(METHODS).map(([k, v]) => [k, v.label])), 'shake', { class: 'cl-input' });
  els.ice = select(Object.fromEntries(Object.entries(ICE).map(([k, v]) => [k, v.label])), 'standard', { class: 'cl-input' });
  els.serve = select(SERVES, 'up', { class: 'cl-input' });
  els.glass = h('input', { class: 'cl-input', type: 'text', placeholder: 'Coupe', autocomplete: 'off' });
  els.garnish = h('input', { class: 'cl-input', type: 'text', placeholder: 'Lemon twist', autocomplete: 'off' });
  els.notes = h('textarea', { class: 'cl-input', rows: 3, placeholder: 'Prep notes, house syrups, ideas' });
  for (const k of ['method', 'ice', 'serve']) els[k].addEventListener('change', () => { app.state.draft[k] = els[k].value; syncIce(); app.draftChanged(); });
  for (const k of ['glass', 'garnish', 'notes']) els[k].addEventListener('input', () => { app.state.draft[k] = els[k].value; app.draftChanged(); });

  els.strip = h('div', { class: 'cl-strip', 'aria-live': 'polite' });
  els.results = h('div', { class: 'cl-results' });
  els.actions = h('div', { class: 'cl-actions' });

  const examples = h('select', { class: 'cl-input', 'aria-label': 'Load an example recipe' });
  examples.addEventListener('change', () => {
    const r = app.state.classics.find((c) => c.id === examples.value);
    examples.value = '';
    if (r) { app.replaceDraft(stripIds(r)); toast(`Loaded ${r.name}`); }
  });

  root.append(
    els.strip,
    h('div', { class: 'cl-build' },
      h('div', { class: 'cl-build__edit' },
        h('section', { class: 'fam-card cl-card', 'aria-labelledby': 'spec-h' },
          h('div', { class: 'cl-card__head' },
            h('h2', { id: 'spec-h', class: 'fam-visually-hidden' }, 'Spec'),
            nameInput),
          h('div', { class: 'cl-row cl-row--between' },
            h('span', { class: 'cl-label' }, 'Ingredients'), unitToggle),
          els.lines, addBtn, batchedRow),
        h('section', { class: 'fam-card cl-card', 'aria-labelledby': 'method-h' },
          h('h2', { id: 'method-h', class: 'cl-h2' }, 'Method & service'),
          h('div', { class: 'cl-grid2' },
            field('Method', els.method), field('Ice', els.ice),
            field('Serve', els.serve), field('Glass', els.glass)),
          field('Garnish', els.garnish),
          field('Notes', els.notes)),
        els.actions,
        h('div', { class: 'cl-row cl-row--wrap' },
          h('button', { type: 'button', class: 'fam-btn fam-btn--quiet', onclick: () => { if (!app.state.draft.lines.length || confirm('Start a new drink? The current one is not saved.')) app.replaceDraft(blankRecipe()); } }, 'New drink'),
          examples)),
      h('div', { class: 'cl-build__results', id: 'results' }, els.results)));

  function fillExamples() {
    clear(examples);
    examples.append(h('option', { value: '' }, 'Load an example…'));
    const groups = [['Classics', app.state.classics.filter((r) => !r.zeroProof)], ['Zero-proof', app.state.classics.filter((r) => r.zeroProof)]];
    for (const [label, list] of groups) examples.append(h('optgroup', { label }, list.map((r) => h('option', { value: r.id }, r.name))));
  }

  function stripIds(r) {
    const c = JSON.parse(JSON.stringify(r));
    delete c.id; delete c.zeroProof;
    return Object.assign(blankRecipe(), c);
  }

  function setUnitPref(u) {
    if (app.state.settings.unitPref === u) return;
    app.state.settings.unitPref = u;
    app.saveSettings();
    // Convert oz <-> ml lines; dashes, spoons, drops and tops stay as they are.
    for (const l of app.state.draft.lines) {
      if (u === 'ml' && l.unit === 'oz') { l.unit = 'ml'; l.amount = round(l.amount * ML_PER_OZ, 1); }
      else if (u === 'oz' && l.unit === 'ml') { l.unit = 'oz'; l.amount = round(l.amount / ML_PER_OZ, 3); }
    }
    app.draftChanged();
    renderLines();
  }

  async function addLine() {
    const id = await pickIngredient(app.state.inventory, { title: 'Add an ingredient' });
    if (!id) return;
    const ing = app.ingredient(id);
    app.state.draft.lines.push(Object.assign({ ingredientId: id }, defaultsFor(ing, app.state.settings.unitPref)));
    app.draftChanged();
    renderLines();
    const last = els.lines.lastElementChild;
    if (last) last.querySelector('.cl-amount').focus({ preventScroll: false });
  }

  function lineEl(line, idx) {
    const ing = app.ingredient(line.ingredientId) || line.snapshot;
    const amount = h('input', { class: 'cl-input cl-amount', type: 'text', inputmode: 'decimal', value: String(line.amount),
      'aria-label': `Amount of ${ing ? ing.name : 'ingredient'}`, autocomplete: 'off' });
    amount.addEventListener('input', () => {
      const v = parseAmount(amount.value);
      amount.setAttribute('aria-invalid', isFinite(v) ? 'false' : 'true');
      if (isFinite(v)) { line.amount = v; app.draftChanged(); }
    });
    amount.addEventListener('blur', () => { amount.value = String(round(line.amount, 3)); amount.removeAttribute('aria-invalid'); });
    const step = (dir) => {
      const s = STEPS[line.unit] || 0.25;
      line.amount = Math.max(0, round(Number(line.amount) + dir * s, 3));
      amount.value = String(line.amount);
      app.draftChanged();
    };
    const unit = select(Object.fromEntries(Object.entries(UNITS).map(([k, v]) => [k, v.label])), line.unit || 'oz',
      { class: 'cl-input cl-unit', 'aria-label': 'Unit' });
    unit.addEventListener('change', () => { line.unit = unit.value; app.draftChanged(); });

    const missing = !ing;
    let where = null;
    if (app.state.draft.batch && app.state.draft.batch.enabled) {
      const svc = isAtService(line, ing);
      const setWhere = (atService) => {
        if (atService === defaultAtService(ing, line)) delete line.atService; else line.atService = atService;
        app.draftChanged(); renderLines();
      };
      where = h('div', { class: 'cl-seg cl-where', role: 'group', 'aria-label': `Where ${ing ? ing.name : 'this'} goes` },
        h('button', { type: 'button', 'aria-pressed': String(!svc), onclick: () => setWhere(false) }, 'In batch'),
        h('button', { type: 'button', 'aria-pressed': String(svc), onclick: () => setWhere(true) }, 'At service'));
    }
    return h('li', { class: 'cl-line' + (missing ? ' is-missing' : '') },
      h('button', { type: 'button', class: 'cl-line__name', 'aria-label': `Change ingredient: ${ing ? ing.name : line.ingredientId}`,
        onclick: async () => {
          const id = await pickIngredient(app.state.inventory, { current: line.ingredientId, title: 'Swap ingredient' });
          if (!id) return;
          line.ingredientId = id; delete line.snapshot; app.draftChanged(); renderLines();
        } },
        h('span', null, ing ? ing.name : `Missing: ${line.ingredientId}`),
        ing && ing.inStock === false ? h('span', { class: 'fam-badge cl-badge--warn' }, 'Out') : null,
        ing && line.snapshot && !app.ingredient(line.ingredientId) ? h('span', { class: 'fam-badge' }, 'Shared') : null),
      h('div', { class: 'cl-line__controls' },
        h('button', { type: 'button', class: 'cl-step', 'aria-label': 'Less', onclick: () => step(-1) }, '−'),
        amount,
        h('button', { type: 'button', class: 'cl-step', 'aria-label': 'More', onclick: () => step(1) }, '+'),
        unit,
        h('button', { type: 'button', class: 'cl-step cl-step--remove', 'aria-label': `Remove ${ing ? ing.name : 'line'}`,
          onclick: () => { app.state.draft.lines.splice(idx, 1); app.draftChanged(); renderLines(); } }, '✕')),
      where);
  }

  function renderLines() {
    clear(els.lines);
    const lines = app.state.draft.lines;
    if (!lines.length) els.lines.append(h('li', { class: 'cl-empty' }, 'No ingredients yet. Add one, or load an example below.'));
    lines.forEach((l, i) => els.lines.append(lineEl(l, i)));
    unitToggle.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.unit === app.state.settings.unitPref)));
  }

  function syncIce() {
    const noIce = app.state.draft.method === 'none';
    els.ice.disabled = noIce;
  }

  function renderFields() {
    const d = app.state.draft;
    nameInput.value = d.name || '';
    els.method.value = d.method || 'shake';
    els.ice.value = d.ice || 'standard';
    els.serve.value = d.serve || 'up';
    els.glass.value = d.glass || '';
    els.garnish.value = d.garnish || '';
    els.notes.value = d.notes || '';
    els.batched.checked = !!(d.batch && d.batch.enabled);
    syncIce();
  }

  function renderActions() {
    clear(els.actions);
    const d = app.state.draft;
    const saved = d.id && app.state.recipes.some((r) => r.id === d.id);
    const has = d.lines.length > 0;
    els.actions.append(
      h('button', { type: 'button', class: 'fam-btn', disabled: !has, onclick: () => app.saveDraft(false) }, saved ? 'Save changes' : 'Save'),
      saved ? h('button', { type: 'button', class: 'fam-btn fam-btn--outline', onclick: () => app.saveDraft(true) }, 'Save as variation') : '',
      h('button', { type: 'button', class: 'fam-btn fam-btn--outline', disabled: !has, onclick: () => shareRecipe(d, app) }, 'Share'),
      h('button', { type: 'button', class: 'fam-btn fam-btn--outline', disabled: !has, onclick: () => printSpecCards([d], app) }, 'Print card'),
      h('button', { type: 'button', class: 'fam-btn fam-btn--quiet', disabled: !has, onclick: () => exportRecipe(d, app) }, 'Export JSON'));
  }

  function update() {
    const a = app.analyze(app.state.draft);
    const v = app.verdict(app.state.draft, a);
    renderStrip(els.strip, a, app, v);
    renderResults(els.results, a, app, v);
  }

  // A shaker was tapped: show or hide the tips, shake, and bring the tips into view from the top bar.
  app.on('tips', ({ scroll } = {}) => {
    update();
    shake([...root.querySelectorAll('.cl-shaker')]);
    if (scroll) {
      const card = root.querySelector('#balance');
      if (card) card.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    }
  });

  // Give the shakers a quick shake once the mix stops changing (not on every keystroke).
  let shakeTimer = 0;
  function shakeSoon() {
    clearTimeout(shakeTimer);
    shakeTimer = setTimeout(() => {
      if (app.state.draft.lines.length) shake([...root.querySelectorAll('.cl-shaker')]);
    }, 350);
  }

  app.on('draft:replace', () => { renderFields(); renderLines(); update(); renderActions(); shakeSoon(); });
  app.on('recipes', renderActions);
  app.on('draft:change', () => { update(); renderActions(); shakeSoon(); });
  app.on('inventory', () => { renderLines(); update(); fillExamples(); });
  app.on('settings', () => { renderLines(); update(); });

  fillExamples();
  renderFields();
  renderLines();
  update();
  renderActions();
  return { els, renderLines };
}

/* Recipes view: saved recipes, compare two versions, seasonal menus, import/share. */
import { h, clear, select, toast, uid, downloadJson, pickJsonFile, slug, fmt } from './ui.js';
import { formatAmount, formatVolume, pourCost } from './engine.js';
import { packRecipe, unpackRecipe, encodeHash } from './share.js';
import { radar } from './radar.js';
import { printSpecCards, printMenu, printPrepList } from './print.js';

export function money(n, app) {
  const sym = (app.state.settings.currency || '$').slice(0, 3);
  return sym + (Math.round(n * 100) / 100).toFixed(2);
}

/* Share a recipe: native share sheet if there is one, otherwise copy the link. */
export async function shareRecipe(recipe, app) {
  const url = location.origin + location.pathname + '#' + encodeHash(recipe, app.state.inventory);
  const title = recipe.name || 'Cocktail Lab recipe';
  try {
    if (navigator.share) { await navigator.share({ title, url }); return; }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(url); toast('Link copied'); }
  catch (e) { prompt('Copy this link:', url); }
}

export function exportRecipe(recipe, app) {
  downloadJson(`${slug(recipe.name)}.cocktail.json`, packRecipe(recipe, app.state.inventory));
}

export function mountRecipes(root, app) {
  const listBox = h('div');
  const compareBox = h('div');
  const menusBox = h('div');
  root.append(listBox, compareBox, menusBox);
  const cmp = { a: '', b: '' };

  const byId = (id) => app.state.recipes.find((r) => r.id === id);

  function summary(r) {
    const a = app.analyze(r);
    const bits = [a.familyLabel, a.zeroProof ? 'zero-proof' : `${fmt(a.result.abvPct, 1)}% ABV`,
      formatVolume(a.result.finalVolumeMl, app.state.settings.unitPref)];
    if (app.state.settings.showCost) {
      const c = pourCost(r, app.state.costs);
      if (c.known) bits.push(money(c.total, app) + (c.unknown ? '+' : ''));
    }
    return { a, text: bits.join(' · ') };
  }

  /* ---------- Saved list ---------- */
  function renderList() {
    clear(listBox);
    const recipes = app.state.recipes.slice().sort((x, y) => (y.updatedAt || 0) - (x.updatedAt || 0));
    const ul = h('ul', { class: 'cl-inv' });
    for (const r of recipes) {
      const { a, text } = summary(r);
      const parent = r.parentId && byId(r.parentId);
      ul.append(h('li', { class: 'cl-inv__row' },
        h('button', { type: 'button', class: 'cl-inv__main', onclick: () => actions(r), 'aria-label': `${r.name || 'Untitled'}: actions` },
          h('span', { class: 'cl-inv__name' }, r.name || 'Untitled'),
          h('span', { class: 'cl-inv__meta' }, text,
            r.batch && r.batch.enabled ? h('span', { class: 'fam-badge' }, 'Batched') : null,
            a.flags.length ? h('span', { class: 'fam-badge cl-badge--warn' }, a.flags.length + (a.flags.length === 1 ? ' tip' : ' tips')) : h('span', { class: 'fam-badge cl-badge--ok' }, 'Balanced')),
          parent ? h('span', { class: 'cl-inv__meta' }, 'Variation of ' + (parent.name || 'Untitled')) : null)));
    }
    listBox.append(h('section', { class: 'fam-card cl-card', 'aria-labelledby': 'rec-h' },
      h('div', { class: 'cl-row cl-row--between' },
        h('h2', { id: 'rec-h', class: 'cl-h2' }, 'Saved recipes'),
        h('button', { type: 'button', class: 'fam-btn fam-btn--quiet fam-btn--small', onclick: importRecipe }, 'Import')),
      recipes.length ? null : h('p', { class: 'cl-muted' }, 'Nothing saved yet. Build a drink and tap Save; it shows up here.')),
    recipes.length ? ul : null);
  }

  async function importRecipe() {
    try {
      const data = await pickJsonFile();
      if (!data) return;
      const r = unpackRecipe(data);
      app.addRecipe(r);
      toast(`Imported ${r.name || 'recipe'}`);
    } catch (e) { toast(e.message || 'Import failed'); }
  }

  /* Action sheet for one recipe */
  let sheet = null;
  function actions(r) {
    if (!sheet) { sheet = h('dialog', { class: 'cl-sheet cl-sheet--short', 'aria-labelledby': 'act-title' }); document.body.append(sheet); }
    clear(sheet);
    const close = () => sheet.close();
    const btn = (label, fn, cls = 'fam-btn--outline') => h('button', { type: 'button', class: 'fam-btn ' + cls, onclick: () => { close(); fn(); } }, label);
    const menuSel = h('select', { class: 'cl-input', 'aria-label': 'Add to menu' },
      h('option', { value: '' }, 'Add to a menu…'),
      app.state.menus.map((m) => h('option', { value: m.id, disabled: m.recipeIds.includes(r.id) }, m.name)),
      h('option', { value: '__new' }, '+ New menu'));
    menuSel.addEventListener('change', () => {
      let m = app.state.menus.find((x) => x.id === menuSel.value);
      if (menuSel.value === '__new') {
        const name = prompt('Menu name', seasonName());
        if (!name) { menuSel.value = ''; return; }
        m = { id: uid('m'), name: name.slice(0, 80), recipeIds: [] };
        app.state.menus.push(m);
      }
      if (!m) return;
      m.recipeIds.push(r.id);
      app.saveRecipes();
      toast(`Added to ${m.name}`);
      close();
    });
    sheet.append(
      h('div', { class: 'cl-sheet__head' },
        h('h2', { id: 'act-title', class: 'cl-sheet__title' }, r.name || 'Untitled'),
        h('button', { type: 'button', class: 'fam-btn fam-btn--quiet', 'aria-label': 'Close', onclick: close }, '✕')),
      h('div', { class: 'cl-sheet__body cl-stack' },
        btn('Open in builder', () => app.replaceDraft(r), ''),
        btn('Duplicate as a variation', () => {
          const v = app.addRecipe(Object.assign(JSON.parse(JSON.stringify(r)), { name: (r.name || 'Untitled') + ' (variation)', parentId: r.id }));
          app.replaceDraft(v);
          toast('Variation created');
        }),
        btn('Compare…', () => { cmp.a = r.id; cmp.b = cmp.b && cmp.b !== r.id ? cmp.b : ''; renderCompare(); compareBox.scrollIntoView({ behavior: 'smooth' }); }),
        menuSel,
        btn('Print spec card', () => printSpecCards([r], app)),
        btn('Share link', () => shareRecipe(r, app)),
        btn('Export JSON', () => exportRecipe(r, app)),
        btn('Delete', () => {
          if (!confirm(`Delete ${r.name || 'this recipe'}? This can't be undone.`)) return;
          app.state.recipes = app.state.recipes.filter((x) => x.id !== r.id);
          for (const m of app.state.menus) m.recipeIds = m.recipeIds.filter((id) => id !== r.id);
          for (const x of app.state.recipes) if (x.parentId === r.id) delete x.parentId;
          app.saveRecipes();
          toast('Deleted');
        }, 'fam-btn--quiet cl-danger')));
    if (typeof sheet.showModal === 'function') sheet.showModal(); else sheet.setAttribute('open', '');
  }

  /* ---------- Compare ---------- */
  function renderCompare() {
    clear(compareBox);
    const opts = { '': 'Choose…', __draft: 'Current draft' };
    for (const r of app.state.recipes) opts[r.id] = r.name || 'Untitled';
    const pick = (k) => {
      const s = select(opts, cmp[k], { class: 'cl-input', 'aria-label': k === 'a' ? 'First recipe' : 'Second recipe' });
      s.addEventListener('change', () => { cmp[k] = s.value; renderCompare(); });
      return s;
    };
    const get = (k) => (cmp[k] === '__draft' ? app.state.draft : byId(cmp[k]));
    const A = get('a'), B = get('b');
    const card = h('section', { class: 'fam-card cl-card', 'aria-labelledby': 'cmp-h' },
      h('h2', { id: 'cmp-h', class: 'cl-h2' }, 'Compare'),
      h('div', { class: 'cl-grid2' }, pick('a'), pick('b')));
    compareBox.append(card);
    if (!A || !B) { card.append(h('p', { class: 'cl-hint' }, 'Pick two saved recipes (or the current draft) to see them side by side.')); return; }

    const aa = app.analyze(A), bb = app.analyze(B);
    const pref = app.state.settings.unitPref;
    const ids = [...new Set([...A.lines, ...B.lines].map((l) => l.ingredientId))];
    const amt = (r, id) => r.lines.filter((l) => l.ingredientId === id).map((l) => formatAmount(l.amount, l.unit)).join(' + ') || '–';
    const ingName = (id) => { const i = app.ingredient(id) || [...A.lines, ...B.lines].find((l) => l.ingredientId === id).snapshot; return i ? i.name : id; };
    const row = (label, x, y) => h('tr', { class: x !== y ? 'is-diff' : '' }, h('th', { scope: 'row' }, label), h('td', null, x), h('td', null, y));
    const num = (r, k, d, unit = '') => (r.zeroProof && (k === 'abvPct' || k === 'stdDrinks') ? '–' : fmt(r.result[k], d) + unit);
    card.append(
      h('div', { class: 'cl-scroll' }, h('table', { class: 'cl-table cl-compare' },
        h('thead', null, h('tr', null, h('th', null, ''), h('th', { scope: 'col' }, A.name || 'A'), h('th', { scope: 'col' }, B.name || 'B'))),
        h('tbody', null,
          ids.map((id) => row(ingName(id), amt(A, id), amt(B, id))),
          row('Method', A.method, B.method), row('Ice', A.ice, B.ice),
          row('Family', aa.familyLabel, bb.familyLabel),
          row('ABV', num(aa, 'abvPct', 1, '%'), num(bb, 'abvPct', 1, '%')),
          row('Volume', formatVolume(aa.result.finalVolumeMl, pref), formatVolume(bb.result.finalVolumeMl, pref)),
          row('Std drinks', num(aa, 'stdDrinks', 2), num(bb, 'stdDrinks', 2)),
          row('Sugar g/100 ml', fmt(aa.result.sugarPer100, 1), fmt(bb.result.sugarPer100, 1)),
          row('Acidity', fmt(aa.result.acidPct, 2) + '%', fmt(bb.result.acidPct, 2) + '%'),
          row('Tips', aa.flags.map((f) => f.label).join(', ') || 'Balanced', bb.flags.map((f) => f.label).join(', ') || 'Balanced')))),
      radar([{ flavor: aa.result.flavor, className: 'is-main' }, { flavor: bb.result.flavor, className: 'is-compare' }], { label: `Flavor: ${A.name || 'A'} vs ${B.name || 'B'}` }),
      h('p', { class: 'cl-legend' }, h('span', null, A.name || 'A'), h('span', { class: 'is-compare' }, B.name || 'B')));
  }

  /* ---------- Menus ---------- */
  function seasonName() {
    const m = new Date().getMonth();
    const season = m < 2 || m === 11 ? 'Winter' : m < 5 ? 'Spring' : m < 8 ? 'Summer' : 'Fall';
    return `${season} ${new Date().getFullYear() + (m === 11 ? 1 : 0)}`;
  }

  function renderMenus() {
    clear(menusBox);
    const card = h('section', { class: 'fam-card cl-card', 'aria-labelledby': 'menu-h' },
      h('div', { class: 'cl-row cl-row--between' },
        h('h2', { id: 'menu-h', class: 'cl-h2' }, 'Menus'),
        h('button', { type: 'button', class: 'fam-btn fam-btn--small', onclick: () => {
          const name = prompt('Menu name', seasonName());
          if (!name) return;
          app.state.menus.push({ id: uid('m'), name: name.slice(0, 80), recipeIds: [] });
          app.saveRecipes();
        } }, '+ New menu')));
    menusBox.append(card);
    if (!app.state.menus.length) { card.append(h('p', { class: 'cl-muted' }, 'Group saved recipes into a seasonal menu, put them in order, and print the menu or the spec cards.')); return; }

    for (const m of app.state.menus) {
      const items = m.recipeIds.map(byId).filter(Boolean);
      const ol = h('ol', { class: 'cl-menu' });
      items.forEach((r, i) => {
        const move = (dir) => {
          const j = i + dir;
          if (j < 0 || j >= m.recipeIds.length) return;
          const ids = m.recipeIds.filter((id) => byId(id));
          [ids[i], ids[j]] = [ids[j], ids[i]];
          m.recipeIds = ids;
          app.saveRecipes();
        };
        ol.append(h('li', { class: 'cl-menu__item' },
          h('span', { class: 'cl-menu__name' }, r.name || 'Untitled', h('span', { class: 'cl-inv__meta' }, summary(r).text)),
          h('button', { type: 'button', class: 'cl-step', 'aria-label': `Move ${r.name} up`, disabled: i === 0, onclick: () => move(-1) }, '↑'),
          h('button', { type: 'button', class: 'cl-step', 'aria-label': `Move ${r.name} down`, disabled: i === items.length - 1, onclick: () => move(1) }, '↓'),
          h('button', { type: 'button', class: 'cl-step cl-step--remove', 'aria-label': `Remove ${r.name} from menu`, onclick: () => {
            m.recipeIds = m.recipeIds.filter((id) => id !== r.id); app.saveRecipes();
          } }, '✕')));
      });
      const add = h('select', { class: 'cl-input', 'aria-label': `Add a recipe to ${m.name}` },
        h('option', { value: '' }, '+ Add a saved recipe…'),
        app.state.recipes.filter((r) => !m.recipeIds.includes(r.id)).map((r) => h('option', { value: r.id }, r.name || 'Untitled')));
      add.addEventListener('change', () => { if (add.value) { m.recipeIds.push(add.value); app.saveRecipes(); } });

      card.append(h('details', { class: 'cl-details', open: app.state.menus.length === 1 },
        h('summary', null, h('span', { class: 'cl-label' }, m.name), h('span', { class: 'cl-inv__meta' }, ` ${items.length} drink${items.length === 1 ? '' : 's'}`)),
        items.length ? ol : h('p', { class: 'cl-hint' }, 'No drinks yet.'),
        add,
        h('div', { class: 'cl-actions cl-actions--top' },
          h('button', { type: 'button', class: 'fam-btn fam-btn--outline', disabled: !items.length, onclick: () => printMenu(m, items, app) }, 'Print menu'),
          h('button', { type: 'button', class: 'fam-btn fam-btn--outline', disabled: !items.length, onclick: () => printSpecCards(items, app, m.name) }, 'Print specs'),
          h('button', { type: 'button', class: 'fam-btn fam-btn--outline', disabled: !items.length, onclick: () => printPrepList(m, items, app) }, 'Print prep list'),
          h('button', { type: 'button', class: 'fam-btn fam-btn--quiet', onclick: () => {
            const name = prompt('Rename menu', m.name); if (name) { m.name = name.slice(0, 80); app.saveRecipes(); }
          } }, 'Rename'),
          h('button', { type: 'button', class: 'fam-btn fam-btn--quiet cl-danger', onclick: () => {
            if (confirm(`Delete the menu "${m.name}"? The recipes stay saved.`)) { app.state.menus = app.state.menus.filter((x) => x.id !== m.id); app.saveRecipes(); }
          } }, 'Delete menu'))));
    }
  }

  function renderAll() { renderList(); renderCompare(); renderMenus(); }
  app.on('recipes', renderAll);
  app.on('inventory', renderAll);
  app.on('settings', renderAll);
  app.on('costs', renderList);
  app.on('route', (r) => { if (r === 'recipes') renderCompare(); });
  renderAll();
}

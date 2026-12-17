/* Ingredient picker: a full-height dialog with search, in-stock first, grouped by category. */
import { h, clear } from './ui.js';
import { CATEGORIES } from './engine.js';

let dialog = null;

function ensure() {
  if (dialog) return dialog;
  dialog = h('dialog', { class: 'cl-sheet', 'aria-labelledby': 'picker-title' });
  document.body.appendChild(dialog);
  return dialog;
}

/* Resolves with an ingredient id, or null if cancelled. */
export function pickIngredient(inventory, opts = {}) {
  const dlg = ensure();
  clear(dlg);
  let showAll = !!opts.showAll;
  return new Promise((resolve) => {
    const search = h('input', { type: 'search', class: 'cl-input', placeholder: 'Search ingredients', 'aria-label': 'Search ingredients', autocomplete: 'off', enterkeyhint: 'search' });
    const list = h('div', { class: 'cl-pick-list', role: 'list' });
    const toggle = h('input', { type: 'checkbox', checked: showAll, id: 'pick-all' });
    let done = false;
    const finish = (val) => { if (done) return; done = true; if (dlg.open) dlg.close(); resolve(val); };

    function render() {
      clear(list);
      const q = search.value.trim().toLowerCase();
      const items = inventory.filter((i) => (showAll || i.inStock) &&
        (!q || (i.name + ' ' + (i.brand || '') + ' ' + i.category).toLowerCase().includes(q)));
      if (!items.length) {
        list.appendChild(h('p', { class: 'cl-empty' }, q ? `Nothing matches "${search.value}".` : 'No in-stock ingredients. Tick "Show out of stock" or update the inventory.'));
        return;
      }
      for (const cat of Object.keys(CATEGORIES)) {
        const group = items.filter((i) => i.category === cat);
        if (!group.length) continue;
        list.appendChild(h('h3', { class: 'cl-pick-cat' }, CATEGORIES[cat]));
        for (const i of group.sort((a, b) => a.name.localeCompare(b.name))) {
          list.appendChild(h('button', { type: 'button', class: 'cl-pick-item' + (i.id === opts.current ? ' is-current' : ''), role: 'listitem', onclick: () => finish(i.id) },
            h('span', { class: 'cl-pick-name' }, i.name, i.brand ? h('span', { class: 'cl-pick-brand' }, ' · ' + i.brand) : null),
            h('span', { class: 'cl-pick-meta' }, `${i.abv}%`, !i.inStock ? ' · out' : '')));
        }
      }
    }

    search.addEventListener('input', render);
    toggle.addEventListener('change', () => { showAll = toggle.checked; render(); });
    dlg.addEventListener('close', () => finish(null), { once: true });

    dlg.append(
      h('div', { class: 'cl-sheet__head' },
        h('h2', { id: 'picker-title', class: 'cl-sheet__title' }, opts.title || 'Choose an ingredient'),
        h('button', { type: 'button', class: 'fam-btn fam-btn--quiet', 'aria-label': 'Close', onclick: () => finish(null) }, '✕')),
      h('div', { class: 'cl-sheet__tools' }, search,
        h('label', { class: 'cl-check', for: 'pick-all' }, toggle, ' Show out of stock')),
      list);
    render();
    if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', '');
    // Don't pop the keyboard on phones; focus the search only on wider screens.
    if (window.matchMedia('(min-width: 48rem)').matches) search.focus();
  });
}

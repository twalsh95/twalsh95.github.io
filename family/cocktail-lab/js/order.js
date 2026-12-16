/* Ordering math: stock counts, par levels, order lists, event usage. No DOM.
 *
 * Stock lives in localStorage (key "stock"), never in the seed or inventory exports:
 *   stock = { items: { [ingredientId]: { onHand, par, sizeMl } }, countedAt }
 *   onHand  bottles on the shelf, tenths allowed (0.5 = half a bottle). Missing = not counted.
 *   par     bottles she wants on hand after an order. Missing or 0 = not tracked.
 *   sizeMl  bottle size used for event math; missing = DEFAULT_SIZE_ML for the category.
 * An order rounds up to whole bottles. */
import { CATEGORIES, computeDrink, indexInventory } from './engine.js';

export const DEFAULT_SIZE_ML = {
  spirit: 750, liqueur: 750, cordial: 1750, vermouth_fortified: 750, bitters: 148, syrup: 750,
  juice: 1890, mixer: 2000, dairy_egg: 946, na_spirit: 700, other: 750
};

export const SIZES = [
  { ml: 50, label: '50 ml' }, { ml: 148, label: '5 oz (bitters)' }, { ml: 200, label: '200 ml' },
  { ml: 355, label: '12 oz can' }, { ml: 375, label: '375 ml' }, { ml: 700, label: '700 ml' },
  { ml: 750, label: '750 ml' }, { ml: 946, label: '1 quart' }, { ml: 1000, label: '1 L' },
  { ml: 1500, label: '1.5 L' }, { ml: 1750, label: '1.75 L' }, { ml: 1890, label: '64 oz' },
  { ml: 2000, label: '2 L' }, { ml: 3785, label: '1 gallon' }
];

const EPS = 1e-6;
const NEVER_ORDER = ['water']; // tap water
function num(x, d = 0) { const n = Number(x); return isFinite(n) ? n : d; }

/* Clean one stock entry (from storage or an input). */
export function cleanEntry(e) {
  const out = {};
  if (e && e.onHand !== undefined && e.onHand !== '' && e.onHand !== null) out.onHand = Math.round(Math.min(9999, Math.max(0, num(e.onHand))) * 10) / 10;
  if (e && num(e.par) > 0) out.par = Math.round(Math.min(9999, num(e.par)) * 10) / 10;
  if (e && num(e.sizeMl) > 0) out.sizeMl = Math.min(100000, num(e.sizeMl));
  return out;
}

export function cleanStock(s) {
  const items = {};
  for (const [id, e] of Object.entries((s && s.items) || {})) {
    if (!/^[a-z0-9_]{1,48}$/.test(id)) continue;
    const c = cleanEntry(e);
    if (Object.keys(c).length) items[id] = c;
  }
  return { items, countedAt: s && typeof s.countedAt === 'string' ? s.countedAt : null };
}

export function sizeFor(ing, entry) {
  return num(entry && entry.sizeMl) > 0 ? num(entry.sizeMl) : (DEFAULT_SIZE_ML[ing && ing.category] || 750);
}

export function sizeLabel(ml) {
  const s = SIZES.find((x) => Math.abs(x.ml - ml) < 1);
  return s ? s.label : `${Math.round(ml)} ml`;
}

const catOrder = (c) => { const i = Object.keys(CATEGORIES).indexOf(c); return i < 0 ? 99 : i; };
const byShelf = (a, b) => catOrder(a.category) - catOrder(b.category) || a.name.localeCompare(b.name);

/* Restock to par: every tracked item below par. Not counted = 0 on hand. */
export function parOrder(inventory, stock) {
  const items = (stock && stock.items) || {};
  const out = [];
  for (const ing of inventory) {
    const e = items[ing.id];
    if (!e || !(num(e.par) > 0)) continue;
    const onHand = num(e.onHand);
    const order = Math.ceil(num(e.par) - onHand - EPS);
    if (order > 0) out.push({ id: ing.id, name: ing.name, brand: ing.brand || '', category: ing.category,
      onHand, counted: e.onHand !== undefined, par: num(e.par), sizeMl: sizeFor(ing, e), order });
  }
  return out.sort(byShelf);
}

/* Liquid used by an event: { ingredientId: ml }, from each drink's spec times its count.
 * Counts recipe lines only (dilution water is ice, not something to order). */
export function eventUsage(recipes, counts, inventory, assumptions) {
  const inv = indexInventory(inventory);
  const ml = {};
  for (const r of recipes) {
    const n = Math.max(0, Math.floor(num(counts && counts[r.id])));
    if (!n) continue;
    const d = computeDrink(r, inv, assumptions);
    for (const l of d.lines) {
      if (!(l.ml > 0) || NEVER_ORDER.includes(l.line.ingredientId)) continue;
      const id = l.line.ingredientId;
      ml[id] = (ml[id] || 0) + l.ml * n;
    }
  }
  return ml;
}

/* Split a total number of drinks evenly across a menu (earlier drinks get the remainder). */
export function splitDrinks(recipeIds, total) {
  const n = recipeIds.length, t = Math.max(0, Math.floor(num(total)));
  const out = {};
  recipeIds.forEach((id, i) => { out[id] = n ? Math.floor(t / n) + (i < t % n ? 1 : 0) : 0; });
  return out;
}

/* What to order for an event. keepPar: also bring each item back up to its par afterwards.
 * Items with ml but no inventory entry (deleted) use the recipe line's snapshot name if any. */
export function eventOrder(usageMl, inventory, stock, opts = {}) {
  const inv = indexInventory(inventory);
  const items = (stock && stock.items) || {};
  const out = [];
  for (const [id, ml] of Object.entries(usageMl)) {
    const ing = inv.get(id) || { id, name: (opts.names && opts.names[id]) || id, category: 'other' };
    const e = items[id] || {};
    const sizeMl = sizeFor(ing, e);
    const need = ml / sizeMl;
    const onHand = num(e.onHand);
    const target = need + (opts.keepPar ? num(e.par) : 0);
    const order = Math.max(0, Math.ceil(target - onHand - EPS));
    out.push({ id, name: ing.name, brand: ing.brand || '', category: ing.category, ml, sizeMl, need,
      onHand, counted: e.onHand !== undefined, par: num(e.par), order, inStock: ing.inStock !== false && inv.has(id) });
  }
  return out.sort(byShelf);
}

/* Plain text for a text or email to the supplier. Only lines with something to order. */
export function orderText(title, lines) {
  const rows = lines.filter((l) => l.order > 0);
  if (!rows.length) return `${title}\nNothing to order.`;
  const out = [title];
  let cat = '';
  for (const l of rows) {
    if (l.category !== cat) { cat = l.category; out.push('', CATEGORIES[cat] || 'Other'); }
    out.push(`- ${l.order} × ${l.name}${l.brand ? ' (' + l.brand + ')' : ''}, ${sizeLabel(l.sizeMl)}`);
  }
  return out.join('\n');
}

/* "1.4" bottles, trimmed. */
export function fmtBottles(n) {
  const r = Math.round(num(n) * 10) / 10;
  return String(r);
}

/* Inventory data helpers: validation, normalising imports, merging. No DOM. */
import { CATEGORIES, FLAVOR_KEYS } from './engine.js';

function num(x, d = 0, lo = 0, hi = Infinity) {
  const n = Number(x);
  return isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
}

export function makeId(name, existing) {
  const base = String(name || 'ingredient').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 32) || 'ingredient';
  let id = base, i = 2;
  while (existing.has(id)) id = `${base}_${i++}`;
  return id;
}

/* Clean up one ingredient from an import or the editor. Returns null if unusable. */
export function normalizeIngredient(raw, existingIds = new Set()) {
  if (!raw || typeof raw !== 'object' || !String(raw.name || '').trim()) return null;
  const id = /^[a-z0-9_]{1,48}$/.test(raw.id || '') ? raw.id : makeId(raw.name, existingIds);
  const flavor = {};
  for (const k of FLAVOR_KEYS) flavor[k] = num(raw.flavor && raw.flavor[k], 0, 0, 5);
  const out = {
    id,
    name: String(raw.name).trim().slice(0, 80),
    brand: String(raw.brand || '').trim().slice(0, 80),
    category: CATEGORIES[raw.category] ? raw.category : 'other',
    abv: num(raw.abv, 0, 0, 100),
    sugarGPer100ml: num(raw.sugarGPer100ml, 0, 0, 100),
    acidPct: num(raw.acidPct, 0, 0, 20),
    flavor,
    inStock: raw.inStock !== false,
    estimated: raw.estimated !== false,
    verified: raw.verified === true,
    notes: String(raw.notes || '').slice(0, 500)
  };
  if (raw.intensity !== undefined && num(raw.intensity, 1) !== 1) out.intensity = num(raw.intensity, 1, 0, 50);
  const tags = Array.isArray(raw.tags) ? raw.tags.filter((t) => t === 'carbonated' || t === 'salt') : [];
  if (tags.length) out.tags = tags;
  return out;
}

/* Accepts an array, { ingredients: [...] } (seed or export format) or a full backup. */
export function extractIngredients(data) {
  if (Array.isArray(data)) return data;
  if (data && Array.isArray(data.ingredients)) return data.ingredients;
  if (data && data.inventory && Array.isArray(data.inventory.ingredients)) return data.inventory.ingredients;
  return null;
}

/* Merge `incoming` into `current` by id: same id replaces, new ids append. */
export function mergeIngredients(current, incoming) {
  const ids = new Set(current.map((i) => i.id));
  const byId = new Map(current.map((i) => [i.id, i]));
  let added = 0, updated = 0, skipped = 0;
  for (const raw of incoming) {
    const ing = normalizeIngredient(raw, ids);
    if (!ing) { skipped++; continue; }
    if (byId.has(ing.id)) updated++; else { added++; ids.add(ing.id); }
    byId.set(ing.id, ing);
  }
  return { list: [...byId.values()], added, updated, skipped };
}

/* Seed items whose ids are not in the current inventory (for "add new seed items"). */
export function newSeedItems(current, seed) {
  const ids = new Set(current.map((i) => i.id));
  return seed.filter((i) => !ids.has(i.id));
}

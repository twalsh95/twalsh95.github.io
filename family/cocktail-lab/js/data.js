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

/* ---------- Seed corrections ----------
 * When an item enters her inventory from the seed (first open, "Add from library", reset),
 * we keep a copy of the seed's values for it: the "base" (stored as `seedBase`, id -> values).
 * Later, if the seed has a corrected value for a field and her copy of that field still equals
 * the base, she never changed it, so the correction can be offered. Fields she edited are kept.
 * Stock and her "verified" tick are hers and are never compared or changed; an item she has
 * marked verified is left alone entirely (she checked it against her own bottle). */
export const SEED_FIELDS = ['name', 'brand', 'category', 'abv', 'sugarGPer100ml', 'acidPct', 'flavor', 'intensity', 'tags', 'notes', 'estimated'];

function fieldValue(item, k) {
  const v = item ? item[k] : undefined;
  if (k === 'flavor') return FLAVOR_KEYS.map((f) => num(v && v[f]));
  if (k === 'intensity') return num(v, 1) || 1;
  if (k === 'tags') return Array.isArray(v) ? [...v].sort() : [];
  if (k === 'estimated') return v !== false;
  if (k === 'abv' || k === 'sugarGPer100ml' || k === 'acidPct') return num(v);
  return String(v ?? '').trim();
}
const same = (a, b, k) => JSON.stringify(fieldValue(a, k)) === JSON.stringify(fieldValue(b, k));

/* The values to remember for each seed item: { id: { field: value } }. */
export function seedBaseFor(items) {
  const out = {};
  for (const i of items) {
    const b = {};
    for (const k of SEED_FIELDS) if (i[k] !== undefined) b[k] = JSON.parse(JSON.stringify(i[k]));
    out[i.id] = b;
  }
  return out;
}

/* Corrections the seed can offer. Returns [{ id, name, changes: [{ field, from, to }], item }],
 * where `item` is her item with the corrections applied. Items with no base (added by her,
 * or saved before this existed) are skipped: there is no telling what she changed. */
export function seedUpdates(current, seed, base) {
  const seedById = new Map(seed.map((i) => [i.id, i]));
  const out = [];
  for (const mine of current) {
    const s = seedById.get(mine.id), b = base && base[mine.id];
    if (!s || !b || mine.verified) continue;
    const changes = [];
    const item = JSON.parse(JSON.stringify(mine));
    for (const k of SEED_FIELDS) {
      if (same(s, b, k) || !same(mine, b, k)) continue; // seed unchanged, or she changed it
      changes.push({ field: k, from: mine[k], to: s[k] });
      if (s[k] === undefined) delete item[k]; else item[k] = JSON.parse(JSON.stringify(s[k]));
    }
    if (changes.length) out.push({ id: mine.id, name: mine.name, changes, item });
  }
  return out;
}

/* Apply seedUpdates(): returns the new inventory and the new base (updated items now match the seed). */
export function applySeedUpdates(current, updates, seed, base) {
  const byId = new Map(updates.map((u) => [u.id, u.item]));
  const seedBase = seedBaseFor(seed.filter((s) => byId.has(s.id)));
  return {
    list: current.map((i) => byId.get(i.id) || i),
    base: Object.assign({}, base, seedBase)
  };
}

const FIELD_LABELS = { name: 'name', brand: 'brand', category: 'category', abv: 'ABV', sugarGPer100ml: 'sugar', acidPct: 'acid',
  flavor: 'flavor', intensity: 'intensity', tags: 'tags', notes: 'notes', estimated: 'estimated' };

/* "Triple sec: ABV 25 → 40, brand" */
export function describeUpdate(u) {
  const parts = u.changes.map((c) => {
    const label = FIELD_LABELS[c.field];
    if (c.field === 'abv') return `${label} ${num(c.from)}% → ${num(c.to)}%`;
    if (c.field === 'sugarGPer100ml') return `${label} ${num(c.from)} → ${num(c.to)} g`;
    if (c.field === 'acidPct') return `${label} ${num(c.from)} → ${num(c.to)}%`;
    if (c.field === 'brand' && !String(c.from || '').trim()) return `brand: ${c.to}`;
    return label;
  });
  return `${u.name}: ${parts.join(', ')}`;
}

/* Share one recipe as a URL hash (#r=...) or a JSON file. No DOM.
 * The payload carries a snapshot of each ingredient's values (no prices, no notes),
 * so the numbers still work for someone whose inventory is different. */
import { UNITS, METHODS, ICE, SERVES, indexInventory, batchSettings } from './engine.js';
import { normalizeIngredient } from './data.js';

const SNAP_KEYS = ['id', 'name', 'brand', 'category', 'abv', 'sugarGPer100ml', 'acidPct', 'flavor', 'intensity', 'tags'];

export function snapshot(ing) {
  const s = {};
  for (const k of SNAP_KEYS) if (ing[k] !== undefined && ing[k] !== '') s[k] = ing[k];
  return s;
}

/* Recipe -> plain shareable object. Pour costs are never included. */
export function packRecipe(recipe, inventory) {
  const inv = indexInventory(inventory);
  return {
    app: 'cocktail-lab', kind: 'recipe', v: 1,
    recipe: {
      name: recipe.name || '', method: recipe.method, ice: recipe.ice, serve: recipe.serve,
      glass: recipe.glass || '', garnish: recipe.garnish || '', notes: recipe.notes || '',
      lines: (recipe.lines || []).map((l) => {
        const ing = inv.get(l.ingredientId) || l.snapshot;
        const out = { ingredientId: l.ingredientId, amount: l.amount, unit: l.unit, snapshot: ing ? snapshot(ing) : undefined };
        if (typeof l.atService === 'boolean') out.atService = l.atService;
        return out;
      }),
      batch: recipe.batch && recipe.batch.enabled ? batchSettings(recipe) : undefined
    }
  };
}

/* Validate and clean a packed recipe (from a URL or a file). Throws on garbage. */
export function unpackRecipe(data) {
  if (!data || data.app !== 'cocktail-lab' || data.kind !== 'recipe' || !data.recipe) throw new Error('This is not a Cocktail Lab recipe.');
  const r = data.recipe;
  const str = (x, n) => String(x == null ? '' : x).slice(0, n);
  const lines = (Array.isArray(r.lines) ? r.lines : []).slice(0, 30).map((l) => {
    const amount = Number(l.amount);
    const snap = l.snapshot ? normalizeIngredient(l.snapshot) : null;
    const id = /^[a-z0-9_]{1,48}$/.test(l.ingredientId || '') ? l.ingredientId : (snap ? snap.id : null);
    if (!id || !isFinite(amount) || amount < 0) return null;
    const line = { ingredientId: id, amount, unit: UNITS[l.unit] ? l.unit : 'oz' };
    if (snap) line.snapshot = Object.assign(snapshot(snap), { id });
    if (typeof l.atService === 'boolean') line.atService = l.atService;
    return line;
  }).filter(Boolean);
  const out = {
    name: str(r.name, 80), lines,
    method: METHODS[r.method] ? r.method : 'shake', ice: ICE[r.ice] ? r.ice : 'standard', serve: SERVES[r.serve] ? r.serve : 'up',
    glass: str(r.glass, 80), garnish: str(r.garnish, 120), notes: str(r.notes, 1000)
  };
  if (r.batch && r.batch.enabled === true) out.batch = batchSettings({ batch: r.batch });
  return out;
}

function toB64Url(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function fromB64Url(s) {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4);
  const bin = atob(b64);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export function encodeHash(recipe, inventory) {
  return 'r=' + toB64Url(JSON.stringify(packRecipe(recipe, inventory)));
}

/* '#r=...' or 'r=...' -> clean recipe. Throws if it can't be read. */
export function decodeHash(hash) {
  const m = /^#?r=([A-Za-z0-9_-]+)$/.exec(hash || '');
  if (!m) throw new Error('No recipe in this link.');
  let data;
  try { data = JSON.parse(fromB64Url(m[1])); } catch (e) { throw new Error('This recipe link is damaged.'); }
  return unpackRecipe(data);
}

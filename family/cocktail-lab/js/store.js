/* Saved data for Cocktail Lab. Everything stays in this browser's localStorage.
 * Storage can throw (private browsing, quota, blocked), so every access is guarded. */
const PREFIX = 'family:cocktail-lab:';

export const KEYS = ['inventory', 'recipes', 'menus', 'costs', 'settings', 'draft'];

export function load(key, fallback) {
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    return raw === null ? fallback : JSON.parse(raw);
  } catch (e) { return fallback; }
}

export function save(key, value) {
  try { window.localStorage.setItem(PREFIX + key, JSON.stringify(value)); return true; }
  catch (e) { return false; }
}

export function remove(key) {
  try { window.localStorage.removeItem(PREFIX + key); } catch (e) { /* ignore */ }
}

/* True if saving works at all (it doesn't in some private modes). */
export function available() {
  try {
    const k = PREFIX + '__test';
    window.localStorage.setItem(k, '1');
    window.localStorage.removeItem(k);
    return true;
  } catch (e) { return false; }
}

/* One JSON blob with everything, for backup and moving to another phone. */
export function exportAll() {
  const out = { app: 'cocktail-lab', version: 1, exportedAt: new Date().toISOString() };
  for (const k of KEYS) out[k] = load(k, null);
  return out;
}

/* Restore from exportAll(). Only known keys are read. Returns the keys restored. */
export function importAll(data) {
  if (!data || data.app !== 'cocktail-lab') throw new Error('This file is not a Cocktail Lab backup.');
  const done = [];
  for (const k of KEYS) {
    if (data[k] !== undefined && data[k] !== null) { if (save(k, data[k])) done.push(k); }
  }
  return done;
}

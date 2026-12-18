/* Saved data for Cocktail Lab. Everything stays in this browser's localStorage.
 * Goes through Family.store (../shared/family.js), which adds the "family:" prefix and
 * guards every access; keys start with the app's slug, so the stored keys are
 * "family:cocktail-lab:<key>". Falls back to direct, guarded localStorage with the same
 * keys if family.js isn't loaded. */
const SLUG = 'cocktail-lab:';
const FALLBACK_PREFIX = 'family:' + SLUG;

export const KEYS = ['inventory', 'seedBase', 'stock', 'recipes', 'menus', 'costs', 'settings', 'draft'];

function fam() { return typeof window !== 'undefined' && window.Family && window.Family.store; }

export function load(key, fallback) {
  const f = fam();
  if (f) return f.get(SLUG + key, fallback);
  try {
    const raw = window.localStorage.getItem(FALLBACK_PREFIX + key);
    return raw === null ? fallback : JSON.parse(raw);
  } catch (e) { return fallback; }
}

export function save(key, value) {
  const f = fam();
  if (f) return f.set(SLUG + key, value);
  try { window.localStorage.setItem(FALLBACK_PREFIX + key, JSON.stringify(value)); return true; }
  catch (e) { return false; }
}

export function remove(key) {
  const f = fam();
  if (f) return f.remove(SLUG + key);
  try { window.localStorage.removeItem(FALLBACK_PREFIX + key); } catch (e) { /* ignore */ }
}

/* True if saving works at all (it doesn't in some private modes). */
export function available() {
  return save('__test', 1) && (remove('__test'), true);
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

/* Remember when she last exported a backup (app.js nudges after 30 days). Not part of backups. */
export function noteBackup() {
  const meta = load('backupMeta', {}) || {};
  save('backupMeta', { ...meta, lastBackup: Date.now(), snoozeUntil: 0 });
  if (typeof document !== 'undefined') document.querySelectorAll('.cl-backup-nudge').forEach((n) => n.remove());
}

// Storage layer. Everything the app keeps (character sheets, packs, saves,
// settings) goes through an adapter, so local storage can later be swapped for a
// sync service without touching the game.
//
// Adapter interface (all async):
//   get(key) -> value | null      set(key, value)      remove(key)      keys(prefix) -> string[]
//
// Keys are namespaced:  sheet:<id>  pack:<packId>  save:<slot>  settings  replaySeen  unmatched

export const DATA_VERSION = 2;

export class MemoryAdapter {
  constructor() { this.m = new Map(); }
  async get(k) { return this.m.has(k) ? JSON.parse(this.m.get(k)) : null; }
  async set(k, v) { this.m.set(k, JSON.stringify(v)); }
  async remove(k) { this.m.delete(k); }
  async keys(prefix = '') { return [...this.m.keys()].filter((k) => k.startsWith(prefix)); }
}

export class LocalStorageAdapter {
  constructor(ns = 'tbl') { this.ns = ns + ':'; }
  _ls() { try { return globalThis.localStorage || null; } catch { return null; } }
  async get(k) { try { const v = this._ls()?.getItem(this.ns + k); return v == null ? null : JSON.parse(v); } catch { return null; } }
  async set(k, v) { try { this._ls()?.setItem(this.ns + k, JSON.stringify(v)); } catch (e) { throw new Error('Could not save (storage full or blocked).'); } }
  async remove(k) { try { this._ls()?.removeItem(this.ns + k); } catch { /* ignore */ } }
  async keys(prefix = '') {
    const ls = this._ls(); if (!ls) return [];
    const out = [];
    try { for (let i = 0; i < ls.length; i++) { const k = ls.key(i); if (k && k.startsWith(this.ns + prefix)) out.push(k.slice(this.ns.length)); } } catch { /* ignore */ }
    return out;
  }
}

/**
 * CloudAdapter: interface stub for a FUTURE sync service.
 * It must talk only to a separate backend dedicated to this game, never to any
 * school or classroom system. Not implemented; every method throws.
 *
 * Intended contract:
 *   constructor({ endpoint, getToken })    endpoint is this game's own API
 *   get/set/remove/keys                    same semantics as LocalStorageAdapter
 *   sync()                                 push local changes, pull remote ones (last-writer-wins per key, with `updatedAt`)
 * Encrypted pack content would stay encrypted at rest on the server.
 */
export class CloudAdapter {
  constructor() { this.implemented = false; }
  async get() { throw new Error('CloudAdapter is not implemented.'); }
  async set() { throw new Error('CloudAdapter is not implemented.'); }
  async remove() { throw new Error('CloudAdapter is not implemented.'); }
  async keys() { throw new Error('CloudAdapter is not implemented.'); }
  async sync() { throw new Error('CloudAdapter is not implemented.'); }
}

// ---- versioned records & migrations ----
const MIGRATIONS = {
  // 1 -> 2: saves gained `initOpts` + `log` (replayable) alongside the snapshot.
  1: (rec) => ({ ...rec, v: 2, data: rec.kind === 'save' ? { initOpts: null, log: [], ...rec.data } : rec.data })
};
export function wrap(kind, data) { return { v: DATA_VERSION, kind, savedAt: new Date().toISOString(), data }; }
export function migrate(rec) {
  if (!rec || typeof rec !== 'object') return null;
  let r = rec.v == null ? { v: 1, kind: rec.kind || 'unknown', data: rec.data ?? rec } : rec;
  while (r.v < DATA_VERSION) { const m = MIGRATIONS[r.v]; if (!m) throw new Error('No migration from v' + r.v); r = m(r); }
  if (r.v > DATA_VERSION) throw new Error('This save is from a newer version of the game.');
  return r;
}

export class Store {
  constructor(adapter) { this.a = adapter; }
  async load(key) { const r = migrate(await this.a.get(key)); return r ? r.data : null; }
  async save(key, kind, data) { await this.a.set(key, wrap(kind, data)); }
  async remove(key) { await this.a.remove(key); }
  async list(prefix) { return this.a.keys(prefix); }

  // Sheets
  async sheets() { const ks = await this.list('sheet:'); const out = []; for (const k of ks) { const s = await this.load(k); if (s) out.push(s); } return out; }
  async saveSheet(s) { await this.save('sheet:' + s.id, 'sheet', s); }
  async deleteSheet(id) { await this.remove('sheet:' + id); }

  // Packs (decrypted content lives under its own namespace; the passkey is never stored)
  async packs() { const ks = await this.list('pack:'); const out = []; for (const k of ks) { const p = await this.load(k); if (p) out.push(p); } return out; }
  async savePack(id, content) { await this.save('pack:' + id, 'pack', { id, content }); }
  async forgetPack(id) { await this.remove('pack:' + id); }

  // Game saves: snapshot + replayable (initOpts, log)
  async saveGame(slot, payload) { await this.save('save:' + slot, 'save', payload); }
  async loadGame(slot) { return this.load('save:' + slot); }
  async saves() { const ks = await this.list('save:'); const out = []; for (const k of ks) { const r = migrate(await this.a.get(k)); if (r) out.push({ slot: k.slice(5), savedAt: r.savedAt, title: r.data?.title || '' }); } return out; }

  // Export / import everything except decrypted packs (those are re-unlocked by passkey).
  async exportAll({ includePacks = false } = {}) {
    const ks = await this.a.keys('');
    const items = {};
    for (const k of ks) { if (k.startsWith('secret:')) continue; // AI access codes and keys never leave the device in an export
      if (!includePacks && k.startsWith('pack:')) continue; items[k] = await this.a.get(k); }
    return { format: 'tabletop-save-export', v: DATA_VERSION, exportedAt: new Date().toISOString(), items };
  }
  async importAll(blob) {
    if (!blob || blob.format !== 'tabletop-save-export') throw new Error('That file is not a save export.');
    let n = 0;
    for (const [k, v] of Object.entries(blob.items || {})) { if (!/^(sheet|save|settings|replaySeen)/.test(k)) continue; migrate(v); await this.a.set(k, v); n++; }
    return n;
  }
}

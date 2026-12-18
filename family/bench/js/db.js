/* Bench's saved work lives in IndexedDB (database "family-bench"), which can hold photos.
 * Stores: people, projects, sketches, photos. Every record has an id.
 * If IndexedDB can't be opened (some private modes), everything is kept in memory for the
 * session and db.persistent is false, so the app can warn her. */
const NAME = 'family-bench';
export const STORES = ['people', 'projects', 'sketches', 'photos'];

let dbp = null;
const memory = Object.fromEntries(STORES.map((s) => [s, new Map()]));
export const db = { persistent: true };

function open() {
  if (dbp) return dbp;
  dbp = new Promise((resolve) => {
    let req;
    try { req = indexedDB.open(NAME, 1); } catch (e) { db.persistent = false; resolve(null); return; }
    req.onupgradeneeded = () => {
      const d = req.result;
      for (const s of STORES) if (!d.objectStoreNames.contains(s)) d.createObjectStore(s, { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => { db.persistent = false; resolve(null); };
    req.onblocked = () => { /* another tab holds an old version; wait */ };
  });
  return dbp;
}

function run(store, mode, fn) {
  return open().then((d) => {
    if (!d) return fn(null);
    return new Promise((resolve, reject) => {
      const tx = d.transaction(store, mode);
      const os = tx.objectStore(store);
      let result;
      const r = fn(os);
      if (r && 'onsuccess' in r) r.onsuccess = () => { result = r.result; };
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => reject(tx.error || new Error('Could not save.'));
      tx.onabort = () => reject(tx.error || new Error('Could not save (storage full?).'));
    });
  });
}

export async function all(store) {
  const res = await run(store, 'readonly', (os) => os ? os.getAll() : null);
  return res || [...memory[store].values()];
}

export async function get(store, id) {
  const d = await open();
  if (!d) return memory[store].get(id) || null;
  return (await run(store, 'readonly', (os) => os.get(id))) || null;
}

export async function put(store, record) {
  const d = await open();
  if (!d) { memory[store].set(record.id, record); return record; }
  await run(store, 'readwrite', (os) => os.put(record));
  return record;
}

export async function del(store, id) {
  const d = await open();
  if (!d) { memory[store].delete(id); return; }
  await run(store, 'readwrite', (os) => os.delete(id));
}

export async function clearStore(store) {
  const d = await open();
  if (!d) { memory[store].clear(); return; }
  await run(store, 'readwrite', (os) => os.clear());
}

export async function ready() { await open(); return db.persistent; }

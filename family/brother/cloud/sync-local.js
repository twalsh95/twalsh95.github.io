// Keeps chosen localStorage keys in step with Firestore, for apps that already
// save to localStorage (Light Lab, and later The Table). The app keeps reading
// and writing localStorage exactly as before; this file:
//   1. before the app starts, pulls his latest copy from Firestore if it is
//      newer than this device's (or this device has none), and
//   2. after any change to one of the keys, pushes them up a moment later.
// Signed out, or with no connection, the app simply runs on this device's copy;
// Firestore queues the upload and sends it when the connection is back.
import * as cloud from './cloud.js';

const META = (app) => 'family:brother:sync:' + app + ':savedAt';
const realSet = Storage.prototype.setItem;
const realRemove = Storage.prototype.removeItem;

function readEntries(keys) {
  const entries = {};
  keys.forEach((k) => { const v = localStorage.getItem(k); if (v !== null) entries[k] = v; });
  return entries;
}

function withTimeout(promise, ms) {
  return Promise.race([promise, new Promise((resolve) => setTimeout(() => resolve('timeout'), ms))]);
}

/**
 * @param {{app: string, keys: string[], timeoutMs?: number}} opts
 * @returns {Promise<'off'|'signed-out'|'pulled'|'pushed'|'same'|'timeout'|'error'>}
 */
export async function startLocalSync({ app, keys, timeoutMs = 3000 }) {
  if (!cloud.configured) return 'off';
  const user = await withTimeout(cloud.whenReady(), timeoutMs);
  if (!user || user === 'timeout') return user === 'timeout' ? 'timeout' : 'signed-out';

  const ref = cloud.appDoc(app, 'local-keys');
  const localSavedAt = Number(localStorage.getItem(META(app)) || 0);
  let result = 'same';

  // 1. Pull, or push this device's copy if it is the newer one.
  try {
    const snap = await withTimeout(cloud.getDoc(ref), timeoutMs);
    if (snap === 'timeout') result = 'timeout';
    else {
      const remote = snap.exists() ? snap.data() : null;
      const remoteSavedAt = remote ? Number(remote.savedAt || 0) : 0;
      if (remote && remoteSavedAt > localSavedAt) {
        keys.forEach((k) => {
          if (remote.entries && Object.prototype.hasOwnProperty.call(remote.entries, k)) realSet.call(localStorage, k, remote.entries[k]);
          else realRemove.call(localStorage, k);
        });
        realSet.call(localStorage, META(app), String(remoteSavedAt));
        result = 'pulled';
      } else if (localSavedAt > remoteSavedAt || (!remote && Object.keys(readEntries(keys)).length)) {
        const savedAt = localSavedAt || Date.now();
        realSet.call(localStorage, META(app), String(savedAt));
        cloud.setDoc(ref, { entries: readEntries(keys), savedAt }).catch((e) => console.warn('Online save failed:', e));
        result = 'pushed';
      }
    }
  } catch (e) {
    console.warn('Could not reach online saving; using this device’s copy.', e);
    result = 'error';
  }

  // 2. Push after changes. Writes queue offline and send when back online.
  let timer = null;
  const push = () => {
    clearTimeout(timer); timer = null;
    if (!cloud.currentUser()) return;
    const savedAt = Number(localStorage.getItem(META(app)) || Date.now());
    cloud.setDoc(cloud.appDoc(app, 'local-keys'), { entries: readEntries(keys), savedAt })
      .catch((e) => console.warn('Online save failed:', e));
  };
  const touched = (k) => {
    if (!keys.includes(k)) return;
    realSet.call(localStorage, META(app), String(Date.now()));
    clearTimeout(timer); timer = setTimeout(push, 1500);
  };
  Storage.prototype.setItem = function (k, v) { realSet.call(this, k, v); if (this === localStorage) touched(String(k)); };
  Storage.prototype.removeItem = function (k) { realRemove.call(this, k); if (this === localStorage) touched(String(k)); };
  addEventListener('pagehide', () => { if (timer) push(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && timer) push(); });

  return result;
}

// ---------------------------------------------------------------------------
// For apps whose keys change as he uses them (The Table: one key per
// character, save and so on). Every localStorage key that starts with `prefix`
// is kept as its own Firestore document, users/{uid}/{app}/{key}, holding
// { key, value, savedAt } or, once removed, { key, deleted: true, savedAt }.
// Keys starting with any of `exclude` (after the prefix) stay on this device.
// On start, whichever side changed a key last wins; after that, changes are
// pushed a moment after they happen (queued while offline).
const STAMPS = (app) => 'family:brother:sync:' + app + ':stamps';
const MAX_VALUE = 900000; // Firestore allows about 1 MB per document.

/**
 * @param {{app: string, prefix: string, exclude?: string[], timeoutMs?: number}} opts
 * @returns {Promise<'off'|'signed-out'|'synced'|'timeout'|'error'>}
 */
export async function startPrefixSync({ app, prefix, exclude = [], timeoutMs = 4000 }) {
  if (!cloud.configured) return 'off';
  const user = await withTimeout(cloud.whenReady(), timeoutMs);
  if (!user || user === 'timeout') return user === 'timeout' ? 'timeout' : 'signed-out';

  const ours = (k) => typeof k === 'string' && k.startsWith(prefix) && !exclude.some((x) => k.startsWith(prefix + x));
  const readStamps = () => { try { return JSON.parse(localStorage.getItem(STAMPS(app))) || {}; } catch (e) { return {}; } };
  const writeStamps = (s) => realSet.call(localStorage, STAMPS(app), JSON.stringify(s));
  const docFor = (k) => cloud.appDoc(app, encodeURIComponent(k.slice(prefix.length)).replace(/\./g, '%2E'));
  const report = (e) => console.warn('Online save failed:', e);
  const upload = (k, stamp) => {
    const value = localStorage.getItem(k);
    if (value === null) return cloud.setDoc(docFor(k), { key: k, deleted: true, savedAt: stamp }).catch(report);
    if (value.length > MAX_VALUE) { console.warn('Too big to save online, kept on this device:', k); return Promise.resolve(); }
    return cloud.setDoc(docFor(k), { key: k, value, savedAt: stamp }).catch(report);
  };

  let result = 'synced';
  try {
    const snap = await withTimeout(cloud.getDocs(cloud.appCollection(app)), timeoutMs);
    if (snap === 'timeout') result = 'timeout';
    else {
      const stamps = readStamps();
      const remote = new Map();
      snap.docs.forEach((d) => { const v = d.data(); if (ours(v.key)) remote.set(v.key, v); });
      // Newer online: bring it here.
      remote.forEach((v, k) => {
        if ((stamps[k] || 0) >= v.savedAt) return;
        if (v.deleted) realRemove.call(localStorage, k); else realSet.call(localStorage, k, v.value);
        stamps[k] = v.savedAt;
      });
      // Newer here (or never uploaded): send it up.
      const localKeys = [];
      for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (ours(k)) localKeys.push(k); }
      const now = Date.now();
      localKeys.forEach((k) => {
        const r = remote.get(k);
        if (!r || (stamps[k] || 0) > r.savedAt || (!stamps[k] && r.deleted)) { stamps[k] = stamps[k] || now; upload(k, stamps[k]); }
      });
      writeStamps(stamps);
    }
  } catch (e) {
    console.warn('Could not reach online saving; using this device’s copy.', e);
    result = 'error';
  }

  // Push each changed key shortly after it changes.
  const pending = new Set();
  let timer = null;
  const flush = () => {
    clearTimeout(timer); timer = null;
    if (!cloud.currentUser()) return;
    const stamps = readStamps();
    pending.forEach((k) => upload(k, stamps[k] || Date.now()));
    pending.clear();
  };
  const touched = (k) => {
    if (!ours(k)) return;
    const stamps = readStamps(); stamps[k] = Date.now(); writeStamps(stamps);
    pending.add(k); clearTimeout(timer); timer = setTimeout(flush, 1500);
  };
  const prevSet = Storage.prototype.setItem, prevRemove = Storage.prototype.removeItem;
  Storage.prototype.setItem = function (k, v) { prevSet.call(this, k, v); if (this === localStorage) touched(String(k)); };
  Storage.prototype.removeItem = function (k) { prevRemove.call(this, k); if (this === localStorage) touched(String(k)); };
  addEventListener('pagehide', () => { if (pending.size) flush(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && pending.size) flush(); });
  return result;
}

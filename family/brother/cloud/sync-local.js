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

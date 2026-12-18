// Firebase keeps its sign-in and offline copy in IndexedDB databases with its
// own names. This page shares its website with the classroom apps, so every
// database Dillon's studio opens is renamed to start with "family:brother:".
// Import this before Firebase. Names that already have the prefix are left as
// they are.
const PREFIX = 'family:brother:';
const idb = window.indexedDB;
if (idb && !idb.__familyPrefixed) {
  const rename = (name) => (String(name).startsWith(PREFIX) ? String(name) : PREFIX + name);
  const open = idb.open.bind(idb);
  const del = idb.deleteDatabase.bind(idb);
  idb.open = function (name, version) {
    return arguments.length > 1 ? open(rename(name), version) : open(rename(name));
  };
  idb.deleteDatabase = function (name) { return del(rename(name)); };
  idb.__familyPrefixed = true;
}

// Firestore also keeps small notes in localStorage ("firestore_..." keys) so
// that two open tabs share one offline copy. Those keys get the same prefix:
// reads, writes and removals are renamed, and the "storage" events that tell
// other tabs about a change are handed to Firestore with the prefix taken off.
const FS = 'firestore_';
const proto = window.Storage && Storage.prototype;
if (proto && !proto.__familyPrefixed) {
  const isFs = (k) => typeof k === 'string' && k.startsWith(FS);
  const local = (() => { try { return window.localStorage; } catch (e) { return null; } })();
  const wrap = (fn) => function (k, ...rest) {
    const key = String(k);
    return fn.call(this, this === local && isFs(key) ? PREFIX + key : key, ...rest);
  };
  proto.getItem = wrap(proto.getItem);
  proto.setItem = wrap(proto.setItem);
  proto.removeItem = wrap(proto.removeItem);
  proto.__familyPrefixed = true;

  const listeners = new WeakMap();
  const add = window.addEventListener.bind(window);
  const remove = window.removeEventListener.bind(window);
  window.addEventListener = function (type, fn, opts) {
    if (type !== 'storage' || typeof fn !== 'function') return add(type, fn, opts);
    let w = listeners.get(fn);
    if (!w) {
      w = (e) => {
        const k = e.key;
        if (e.storageArea === local && typeof k === 'string' && k.startsWith(PREFIX + FS)) {
          fn.call(window, { type: 'storage', key: k.slice(PREFIX.length), newValue: e.newValue,
            oldValue: e.oldValue, storageArea: e.storageArea, url: e.url });
        } else fn.call(window, e);
      };
      listeners.set(fn, w);
    }
    return add(type, w, opts);
  };
  window.removeEventListener = function (type, fn, opts) {
    return remove(type, (type === 'storage' && listeners.get(fn)) || fn, opts);
  };
}

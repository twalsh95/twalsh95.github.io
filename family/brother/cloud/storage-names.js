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

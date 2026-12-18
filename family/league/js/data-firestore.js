/* Firestore data layer: the league's OWN Firebase project (never the classroom one).
 * Same interface as data-demo.js; see data.js for the contract.
 *
 * Access model (enforced by ../firebase/firestore.rules):
 *   - Everyone signs in anonymously behind the scenes, then enters the league join code once.
 *     The code is looked up at joinCodes/{code} (a get, never a list) and a membership doc
 *     leagues/{lid}/members/{uid} is written. Membership lets you read the league.
 *   - A member can turn that anonymous sign-in into an email account (createAccount links it, so the
 *     uid and membership stay the same) and sign in with it on any other device. An account by
 *     itself grants nothing: rights come only from membership, adminUids or scorekeeperUids.
 *   - The commissioner (and any scorekeeper) signs in with email + password. Their uid is listed
 *     in the league doc's adminUids (or scorekeeperUids).
 *   - Offline persistence is on, so standings and the calendar show with no signal, and writes
 *     made offline (like posting a night) sync when the phone is back online.
 *
 * The SDK is a pinned local copy in ../vendor/firebase/ (see vendor/firebase/VERSION.md). */

import { initializeApp } from '../vendor/firebase/firebase-app.js';
import {
  getAuth, onAuthStateChanged, signInAnonymously, signInWithEmailAndPassword, signOut as fbSignOut,
  EmailAuthProvider, linkWithCredential, sendPasswordResetEmail
} from '../vendor/firebase/firebase-auth.js';
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
  doc, collection, getDoc, setDoc, deleteDoc, onSnapshot, writeBatch, serverTimestamp
} from '../vendor/firebase/firebase-firestore.js';
import { normalizeSettings, DEFAULT_RULES } from './defaults.js';
import { newId } from './data.js';

const LID_KEY = 'league:lid';
const CODE_KEY = 'league:code';

export function normalizeCode(code) {
  return String(code || '').trim().toUpperCase().replace(/\s+/g, '');
}

export function createFirestoreLayer(config, defaultLeagueId) {
  const store = window.Family.store;
  const app = initializeApp(config);
  const auth = getAuth(app);
  const db = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() })
  });

  let listener = () => {};
  let unsubs = [];
  let triedRejoin = false;
  const state = {
    status: 'loading', mode: 'firebase', user: null, role: 'member', leagueId: store.get(LID_KEY, '') || defaultLeagueId || '',
    league: null, players: [], events: [], nights: [], ledger: [], rules: DEFAULT_RULES,
    fromCache: true, pendingWrites: 0, online: navigator.onLine !== false
  };
  const meta = {};   // per-listener { fromCache, pending }

  const emit = () => {
    const metas = Object.values(meta);
    state.fromCache = metas.some(m => m.fromCache);
    state.pendingWrites = metas.filter(m => m.pending).length;
    state.online = navigator.onLine !== false;
    listener({ ...state });
  };
  window.addEventListener('online', emit);
  window.addEventListener('offline', emit);

  const uid = () => (auth.currentUser ? auth.currentUser.uid : '');
  const L = (...path) => doc(db, 'leagues', state.leagueId, ...path);
  const C = (name) => collection(db, 'leagues', state.leagueId, name);

  function computeRole() {
    const lg = state.league || {};
    const u = uid();
    state.role = (lg.adminUids || []).includes(u) ? 'admin'
      : (lg.scorekeeperUids || []).includes(u) ? 'scorekeeper' : 'member';
  }

  function stop() { unsubs.forEach(u => u()); unsubs = []; }

  function onError(err) {
    if (err && err.code === 'permission-denied') {
      stop();
      const code = store.get(CODE_KEY, '');
      if (code && !triedRejoin) { triedRejoin = true; join(code).catch(() => needJoin()); return; }
      needJoin();
      return;
    }
    state.status = 'error';
    state.error = (err && err.message) || String(err);
    emit();
  }
  function needJoin() { state.status = 'needsJoin'; emit(); }

  function watch() {
    stop();
    if (!state.leagueId) { needJoin(); return; }
    const opts = { includeMetadataChanges: true };
    const track = (key, snap) => { meta[key] = { fromCache: snap.metadata.fromCache, pending: snap.metadata.hasPendingWrites }; };
    unsubs.push(onSnapshot(L(), opts, snap => {
      track('league', snap);
      if (!snap.exists()) { state.status = 'error'; state.error = 'League not found.'; emit(); return; }
      const d = snap.data();
      state.league = { ...d, settings: normalizeSettings(d.settings) };
      computeRole();
      state.status = 'ready';
      triedRejoin = false;
      emit();
    }, onError));
    const list = (name, key, sort) => unsubs.push(onSnapshot(C(name), opts, snap => {
      track(key, snap);
      state[key] = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      if (sort) state[key].sort(sort);
      emit();
    }, onError));
    list('players', 'players', (a, b) => a.name.localeCompare(b.name));
    list('events', 'events', (a, b) => (a.date + a.time).localeCompare(b.date + b.time));
    list('nights', 'nights');
    list('ledger', 'ledger', (a, b) => (b.date || '').localeCompare(a.date || ''));
    unsubs.push(onSnapshot(L('rules', 'main'), opts, snap => {
      track('rules', snap);
      state.rules = snap.exists() ? snap.data() : DEFAULT_RULES;
      emit();
    }, onError));
  }

  async function join(rawCode) {
    const code = normalizeCode(rawCode);
    if (!code) throw new Error('Enter the join code.');
    const codeSnap = await getDoc(doc(db, 'joinCodes', code));
    if (!codeSnap.exists() || codeSnap.data().active === false) throw new Error('That code didn\'t work. Check it with the commissioner.');
    const lid = codeSnap.data().leagueId;
    const memberRef = doc(db, 'leagues', lid, 'members', uid());
    const existing = await getDoc(memberRef).catch(() => null);
    if (!existing || !existing.exists()) {
      await setDoc(memberRef, { code, joinedAt: serverTimestamp() });
    }
    state.leagueId = lid;
    store.set(LID_KEY, lid);
    store.set(CODE_KEY, code);
    watch();
  }

  const stamp = () => ({ updatedBy: uid(), updatedAt: serverTimestamp() });

  return {
    mode: 'firebase',
    start(onState) {
      listener = onState;
      emit();
      onAuthStateChanged(auth, user => {
        if (!user) {
          signInAnonymously(auth).catch(err => {
            state.status = 'error';
            const code = (err && err.code) || '';
            state.error = /configuration-not-found|admin-restricted-operation|operation-not-allowed/.test(code)
              ? 'The league isn\'t switched on yet: sign-in still needs to be turned on in its Firebase project.'
              : /network-request-failed/.test(code)
                ? 'No signal. Connect once so this phone can join the league; after that it works offline.'
                : /unauthorized-domain/.test(code)
                  ? 'This web address isn\'t allowed to sign in yet (Firebase > Authentication > Settings > Authorized domains).'
                  : (err && err.message) || String(err);
            emit();
          });
          return;
        }
        state.user = { uid: user.uid, email: user.email || '', anonymous: user.isAnonymous };
        triedRejoin = false;
        watch();
      });
    },
    join,
    async signIn(email, password) {
      await signInWithEmailAndPassword(auth, String(email).trim(), password);
    },
    /** Member: keep this phone's place in the league as an email account (same uid, so same membership). */
    async createAccount(email, password) {
      const user = auth.currentUser;
      if (!user || !user.isAnonymous) throw new Error('Sign out first, then create the account.');
      const res = await linkWithCredential(user, EmailAuthProvider.credential(String(email).trim(), password));
      state.user = { uid: res.user.uid, email: res.user.email || '', anonymous: false };
      emit();
    },
    async resetPassword(email) {
      await sendPasswordResetEmail(auth, String(email).trim());
    },
    async signOut() {
      await fbSignOut(auth);   // onAuthStateChanged signs back in anonymously and rejoins with the saved code
    },

    async savePlayer(p) {
      const id = p.id || newId('p');
      await setDoc(L('players', id), { name: String(p.name || '').trim().slice(0, 40), nickname: String(p.nickname || '').slice(0, 40), active: p.active !== false, ...stamp() });
      return id;
    },
    async saveEvent(e) {
      const id = e.id || newId('e');
      const { id: _drop, ...rest } = e;
      await setDoc(L('events', id), { date: rest.date, time: rest.time || '', host: rest.host || '', location: rest.location || '', notes: rest.notes || '', status: rest.status || 'scheduled', ...stamp() });
      return id;
    },
    async deleteEvent(id) {
      if (state.nights.some(n => n.id === id)) throw new Error('This night has results. Un-post them first.');
      await deleteDoc(L('events', id));
    },
    /** The night's id is its event's id, so posting twice (a retry after a lost signal)
     *  overwrites the same doc instead of adding a second night. Resolves on server ack. */
    async postNight(night) {
      const positive = (m) => { const o = {}; Object.entries(m || {}).forEach(([k, v]) => { if (v > 0) o[k] = Math.round(v); }); return o; };
      const doc_ = {
        eventId: night.eventId, date: night.date,
        finish: night.finish.map(f => ({ pid: f.pid, place: f.place })),
        knockouts: positive(night.knockouts), posted: true, postedBy: uid(), postedAt: serverTimestamp()
      };
      // rebuys / add-ons only when used, so leagues without them write exactly what they did before
      const rebuys = positive(night.rebuys), addOns = positive(night.addOns);
      if (Object.keys(rebuys).length) doc_.rebuys = rebuys;
      if (Object.keys(addOns).length) doc_.addOns = addOns;
      await setDoc(L('nights', night.eventId), doc_);
    },
    async deleteNight(id) { await deleteDoc(L('nights', id)); },
    async addLedger(entries) {
      const batch = writeBatch(db);
      entries.forEach(e => {
        const clean = { type: e.type, amountCents: e.amountCents, date: e.date, note: e.note || '', createdBy: uid(), createdAt: serverTimestamp() };
        if (e.pid) clean.pid = e.pid;
        if (e.eventId) clean.eventId = e.eventId;
        if (e.applies) clean.applies = e.applies;
        batch.set(doc(C('ledger')), clean);
      });
      await batch.commit();
    },
    async deleteLedger(id) { await deleteDoc(L('ledger', id)); },
    async saveSettings(settings) {
      await setDoc(L(), { settings: normalizeSettings(settings), ...stamp() }, { merge: true });
    },
    async saveRules(rules) {
      await setDoc(L('rules', 'main'), { sections: rules.sections.map(s => ({ id: s.id, title: s.title, body: s.body })), ...stamp() });
    },
    async saveAccess(access) {
      const patch = {};
      if (access.scorekeeperUids) patch.scorekeeperUids = access.scorekeeperUids;
      if (access.staffNames) patch.staffNames = access.staffNames;
      if (access.adminUids) patch.adminUids = access.adminUids;
      await setDoc(L(), { ...patch, ...stamp() }, { merge: true });
    },
    async saveJoinCode(rawCode) {
      const code = normalizeCode(rawCode);
      if (!/^[A-Z0-9-]{8,40}$/.test(code)) throw new Error('Use 8 to 40 letters, numbers or dashes, so it can\'t be guessed.');
      const old = state.league && state.league.joinCode;
      const batch = writeBatch(db);
      batch.set(doc(db, 'joinCodes', code), { leagueId: state.leagueId, active: true });
      if (old && old !== code) batch.delete(doc(db, 'joinCodes', old));
      batch.set(L(), { joinCode: code, ...stamp() }, { merge: true });
      await batch.commit();
    }
  };
}

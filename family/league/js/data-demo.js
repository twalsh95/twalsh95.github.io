/* DEMO MODE data layer: the same interface as data-firestore.js, backed by sample data saved on
 * this device (localStorage, "family:league:demo"). Nothing leaves the phone.
 *
 * To feel like the real thing, writes made while the phone is offline wait in a queue and are
 * applied when it comes back online, just as Firestore does. */

import { buildDemoLeague } from './demo-seed.js';
import { normalizeSettings } from './defaults.js';
import { newId } from './data.js';

const KEY = 'league:demo';
const ROLE_KEY = 'league:demo-role';
const ACCT_KEY = 'league:demo-account';   // a member's demo account email
const UIDS = { member: 'demo-member', scorekeeper: 'demo-scorekeeper', admin: 'demo-commissioner' };

export function createDemoLayer() {
  const store = window.Family.store;
  let db = store.get(KEY, null);
  if (!db || !db.league) { db = buildDemoLeague(); store.set(KEY, db); }
  let role = store.get(ROLE_KEY, 'member');
  if (!UIDS[role]) role = 'member';
  let listener = () => {};
  const queue = [];   // writes waiting for a signal: [{ apply, resolve }]

  const online = () => navigator.onLine !== false;
  const save = () => store.set(KEY, db);
  const snapshot = () => ({
    status: 'ready',
    mode: 'demo',
    user: role === 'member'
      ? { uid: UIDS.member, email: store.get(ACCT_KEY, ''), anonymous: !store.get(ACCT_KEY, '') }
      : { uid: UIDS[role], email: role + '@demo.invalid', anonymous: false },
    role,
    leagueId: 'demo',
    league: { ...db.league, settings: normalizeSettings(db.league.settings) },
    players: db.players.slice(),
    events: db.events.slice(),
    nights: db.nights.slice(),
    ledger: db.ledger.slice(),
    rules: db.rules,
    fromCache: !online(),
    pendingWrites: queue.length,
    online: online()
  });
  const emit = () => listener(snapshot());

  function need(...roles) {
    if (!roles.includes(role)) {
      const e = new Error('Only the commissioner can do that.');
      e.code = 'permission-denied';
      throw e;
    }
  }

  /** Apply a change now, or queue it until the phone is back online. */
  function write(apply) {
    return new Promise((resolve) => {
      const run = () => { apply(); save(); emit(); resolve(); };
      if (online()) run();
      else { queue.push(run); emit(); }
    });
  }
  window.addEventListener('online', () => { while (queue.length) queue.shift()(); emit(); });
  window.addEventListener('offline', emit);

  const upsert = (list, item) => {
    const i = list.findIndex(x => x.id === item.id);
    if (i >= 0) list[i] = item; else list.push(item);
  };

  return {
    mode: 'demo',
    start(onState) { listener = onState; emit(); },
    async join() { emit(); },
    async signIn(email, password) {
      if (!email || !password) throw new Error('Enter an email and password.');
      role = 'admin'; store.set(ROLE_KEY, role); emit();
    },
    async createAccount(email, password) {
      if (!email || !password) throw new Error('Enter an email and password.');
      store.set(ACCT_KEY, String(email).trim()); emit();
    },
    async resetPassword() { /* demo: nothing is sent */ },
    async signOut() { role = 'member'; store.set(ROLE_KEY, role); store.remove(ACCT_KEY); emit(); },
    setDemoRole(r) { if (UIDS[r]) { role = r; store.set(ROLE_KEY, r); emit(); } },
    resetDemo() { db = buildDemoLeague(); save(); emit(); },

    async savePlayer(p) {
      need('admin');
      const item = { id: p.id || newId('p'), name: String(p.name || '').trim().slice(0, 40), nickname: String(p.nickname || '').slice(0, 40), active: p.active !== false };
      await write(() => upsert(db.players, item));
      return item.id;
    },
    async saveEvent(e) {
      need('admin');
      const item = { ...e, id: e.id || newId('e') };
      await write(() => upsert(db.events, item));
      return item.id;
    },
    async deleteEvent(id) {
      need('admin');
      if (db.nights.some(n => n.id === id)) throw new Error('This night has results. Un-post them first.');
      await write(() => { db.events = db.events.filter(e => e.id !== id); });
    },
    async postNight(night) {
      need('admin', 'scorekeeper');
      const item = { ...night, id: night.eventId, posted: true, postedBy: UIDS[role], postedAt: new Date().toISOString() };
      await write(() => upsert(db.nights, item));
    },
    async deleteNight(id) {
      need('admin');
      await write(() => { db.nights = db.nights.filter(n => n.id !== id); });
    },
    async addLedger(entries) {
      need('admin');
      const items = entries.map(e => ({ ...e, id: newId('l') }));
      await write(() => { db.ledger.push(...items); });
    },
    async deleteLedger(id) {
      need('admin');
      await write(() => { db.ledger = db.ledger.filter(e => e.id !== id); });
    },
    async saveSettings(settings) {
      need('admin');
      const s = normalizeSettings(settings);
      await write(() => { db.league.settings = s; });
    },
    async saveRules(rules) {
      need('admin');
      await write(() => { db.rules = rules; });
    },
    async saveAccess(access) {
      need('admin');
      await write(() => {
        if (access.scorekeeperUids) db.league.scorekeeperUids = access.scorekeeperUids;
        if (access.staffNames) db.league.staffNames = access.staffNames;
      });
    },
    async saveJoinCode(code) {
      need('admin');
      await write(() => { db.league.joinCode = code; });
    }
  };
}

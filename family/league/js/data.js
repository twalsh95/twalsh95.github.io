/* The one data-layer interface. Every screen reads and writes through this, never through
 * Firebase or localStorage directly. Two implementations:
 *   data-demo.js       sample data on this device (used while config.js is empty)
 *   data-firestore.js  the league's own Firebase project (offline persistence on)
 *
 * Interface (both implementations):
 *   mode                       'demo' | 'firebase'
 *   start(onState)             begin; onState(state) is called on every change, where state is
 *     { status: 'loading'|'needsJoin'|'ready'|'error', error?, user: { uid, email, anonymous },
 *       role: 'member'|'scorekeeper'|'admin', leagueId, league: { settings, adminUids,
 *       scorekeeperUids, staffNames }, players, events, nights, ledger, rules,
 *       fromCache, pendingWrites, online }
 *   join(code)                 member joins with a league join code
 *   signIn(email, password)    sign in with an email account (member, scorekeeper or commissioner)
 *   createAccount(email, pw)   member: turn this device's anonymous sign-in into an email account
 *   resetPassword(email)       send a password-reset email
 *   signOut()
 *   savePlayer(player)         add or edit (players are deactivated, never deleted)
 *   saveEvent(event), deleteEvent(id)   (an event with a posted night can't be deleted)
 *   postNight(night)           resolves once the server has it (queued while offline)
 *   deleteNight(id)            commissioner: un-post a night
 *   addLedger(entries[]), deleteLedger(id)
 *   saveSettings(settings), saveRules(rules)
 *   saveAccess({ scorekeeperUids, staffNames, adminUids })
 *   saveJoinCode(code)
 *   demo only: setDemoRole(role), resetDemo()
 */

import { firebaseConfig, leagueId } from './config.js';

export function isConfigured() {
  return !!(firebaseConfig && firebaseConfig.apiKey && firebaseConfig.projectId);
}

export async function createDataLayer() {
  if (isConfigured()) {
    const mod = await import('./data-firestore.js');
    return mod.createFirestoreLayer(firebaseConfig, leagueId);
  }
  const mod = await import('./data-demo.js');
  return mod.createDemoLayer();
}

/** A fresh id for new docs (events, players, ledger). */
export function newId(prefix) {
  const r = (globalThis.crypto && crypto.getRandomValues)
    ? Array.from(crypto.getRandomValues(new Uint8Array(8)), b => b.toString(16).padStart(2, '0')).join('')
    : Math.random().toString(16).slice(2, 18);
  return (prefix || '') + r;
}

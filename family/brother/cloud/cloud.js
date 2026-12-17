// Dillon's studio: one sign-in for every app, and one place for his data.
//
// He signs in once (email and password) on the studio page. Every app is on
// the same website, so they all see the same signed-in account.
//
// His data lives in Firestore under users/{his uid}/{app}/{document}, e.g.
// users/abc123/narrative-studio/projects~xyz. Firestore also keeps an offline
// copy on the device, so apps keep working without a connection and catch up
// when it comes back.
//
// Claymation does not use this: it saves on the device only.
import './storage-names.js';
import { initializeApp } from '../vendor/firebase/firebase-app.js';
import {
  initializeAuth, indexedDBLocalPersistence, onAuthStateChanged,
  signInWithEmailAndPassword, sendPasswordResetEmail, signOut,
  updatePassword, reauthenticateWithCredential, EmailAuthProvider,
} from '../vendor/firebase/firebase-auth.js';
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
  doc, collection, getDoc, getDocs, setDoc, deleteDoc, query, where, writeBatch, onSnapshot,
} from '../vendor/firebase/firebase-firestore.js';
import { firebaseConfig } from './config.js';

export const configured = !!(firebaseConfig && firebaseConfig.apiKey && firebaseConfig.projectId);

let app = null, auth = null, db = null;
if (configured) {
  app = initializeApp(firebaseConfig, 'family-brother');
  auth = initializeAuth(app, { persistence: indexedDBLocalPersistence });
  db = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  });
}

// Resolves once Firebase knows whether he is signed in (null if not, or if
// the project isn't set up yet).
const firstUser = configured
  ? new Promise((resolve) => { const off = onAuthStateChanged(auth, (u) => { off(); resolve(u); }); })
  : Promise.resolve(null);

export function whenReady() { return firstUser; }
export function currentUser() { return auth ? auth.currentUser : null; }
export function onUserChange(cb) {
  if (!auth) { cb(null); return () => {}; }
  return onAuthStateChanged(auth, cb);
}

export async function signIn(email, password) {
  if (!auth) throw new Error('not-configured');
  const cred = await signInWithEmailAndPassword(auth, String(email).trim(), password);
  return cred.user;
}
export function signOutUser() { return auth ? signOut(auth) : Promise.resolve(); }
export function resetPassword(email) {
  if (!auth) return Promise.reject(new Error('not-configured'));
  return sendPasswordResetEmail(auth, String(email).trim());
}
// Firebase only lets a password change through right after a sign-in, so the
// current password is checked again first.
export async function changePassword(currentPassword, newPassword) {
  const user = currentUser();
  if (!user) throw new Error('signed-out');
  await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, currentPassword));
  await updatePassword(user, newPassword);
}

// Plain-language messages for the errors he might actually see.
export function friendlyError(e) {
  const code = (e && e.code) || (e && e.message) || '';
  if (code === 'not-configured') return 'Online saving isn’t set up yet.';
  if (/api-key-not-valid|invalid-api-key|configuration-not-found|operation-not-allowed|unauthorized-domain/.test(code)) return 'Online saving isn’t set up correctly yet.';
  if (/invalid-credential|wrong-password|user-not-found|invalid-login/.test(code)) return 'That email and password don’t match. Check them and try again.';
  if (/invalid-email|missing-email/.test(code)) return 'That doesn’t look like an email address.';
  if (/missing-password/.test(code)) return 'Type your password.';
  if (/weak-password|password-does-not-meet/.test(code)) return 'Pick a longer password: at least 6 characters.';
  if (/requires-recent-login/.test(code)) return 'For safety, sign out and back in, then try again.';
  if (code === 'signed-out') return 'You’re signed out. Sign in and try again.';
  if (/too-many-requests/.test(code)) return 'Too many tries. Wait a few minutes, or reset your password.';
  if (/network-request-failed/.test(code)) return 'Can’t reach the internet. Check your connection and try again.';
  if (/user-disabled/.test(code)) return 'This account has been switched off.';
  if (/permission-denied/.test(code)) return 'This account can’t open this studio.';
  return 'Something went wrong. Try again in a moment.';
}

// ── Data helpers: everything is under users/{uid}/{appKey}. ──
function uidOrThrow() {
  const u = currentUser();
  if (!u) throw new Error('signed-out');
  return u.uid;
}
export function appCollection(appKey) { return collection(db, 'users', uidOrThrow(), appKey); }
export function appDoc(appKey, id) { return doc(db, 'users', uidOrThrow(), appKey, String(id)); }

export { db, doc, collection, getDoc, getDocs, setDoc, deleteDoc, query, where, writeBatch, onSnapshot };

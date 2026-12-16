/* Firebase web config for the LEAGUE's own Firebase project (not the classroom one).
 *
 * Paste the config from: Firebase console > Project settings > Your apps > Web app > SDK setup
 * and configuration > Config. This web config is not a secret: it identifies the project, and the
 * Firestore rules in ../firebase/firestore.rules are what protect the data.
 *
 * While apiKey is empty the app runs in DEMO MODE: same screens, sample data kept on this device,
 * and a "Demo data" badge. See ../firebase/SETUP.md. */
export const firebaseConfig = {
  apiKey: '',
  authDomain: '',
  projectId: '',
  storageBucket: '',
  messagingSenderId: '',
  appId: ''
};

/* The id of the league doc you create by hand at leagues/{leagueId} (see SETUP.md), for example
 * 'main'. The commissioner's phone uses it to find the league before any join code exists;
 * members still join with the code. */
export const leagueId = '';

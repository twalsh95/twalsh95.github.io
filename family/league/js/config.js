/* Firebase web config for the LEAGUE's own Firebase project (not the classroom one).
 *
 * Paste the config from: Firebase console > Project settings > Your apps > Web app > SDK setup
 * and configuration > Config. This web config is not a secret: it identifies the project, and the
 * Firestore rules in ../firebase/firestore.rules are what protect the data.
 *
 * While apiKey is empty the app runs in DEMO MODE: same screens, sample data kept on this device,
 * and a "Demo data" badge. See ../firebase/SETUP.md. */
export const firebaseConfig = {
  apiKey: 'AIzaSyBGUTDtHbTJIV_UEYQMDIVWkx6e7nyVJHw',
  authDomain: 'dads-league-15c82.firebaseapp.com',
  projectId: 'dads-league-15c82',
  storageBucket: 'dads-league-15c82.firebasestorage.app',
  messagingSenderId: '123736699313',
  appId: '1:123736699313:web:53c7686a39453953470d90'
  // measurementId left out on purpose: the app doesn't use Analytics
};

/* The id of the league doc you create by hand at leagues/{leagueId} (see SETUP.md), for example
 * 'main'. The commissioner's phone uses it to find the league before any join code exists;
 * members still join with the code. */
export const leagueId = 'main';

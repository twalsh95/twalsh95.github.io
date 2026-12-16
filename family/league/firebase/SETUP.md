# Setting up the league's Firebase project

Until these steps are done, the app runs in **demo mode** with sample data and a "Demo data" badge.
Use a **new, separate** Firebase project. Don't use the classroom project (Narrative Studio): league
data must never sit near student data.

## Checklist

1. **Create the project.** (Done: `dads-league-15c82`.) In <https://console.firebase.google.com>, choose *Add project*. Give it a
   name such as "league-night". Google Analytics isn't needed.
2. **Add a web app.** (Done: the config is in `config.js`.) Open *Project settings > General > Your apps*, then *Add app > Web*. You don't
   need Firebase Hosting. Copy the `firebaseConfig` values into `family/league/js/config.js`. The web
   config isn't a secret; the rules are what protect the data.
3. **Turn on Firestore.** Open *Build > Firestore Database > Create database* and start in
   **production mode**. Pick a location near you (it can't be changed later).
4. **Turn on sign-in.** In *Build > Authentication > Sign-in method*, enable **Anonymous** and
   **Email/Password**. Leave "Email link" off.
   - Optional but recommended: under *Authentication > Settings > User actions*, untick
     **Enable create (sign-up)**. Then only accounts you add in the console can exist. The app never
     signs anyone up.
   - Under *Authentication > Settings > Authorized domains*, choose **Add domain** and add
     `walshclassroom.com`. Without it, sign-in fails on the live site. `localhost` is already there
     for testing.
5. **Create Dad's commissioner account.** In *Authentication > Users > Add user*, enter his email
   and a password. Copy the **User UID** it shows.
6. **Check and publish the rules.**
   - Paste `family/league/firebase/firestore.rules` into *Firestore Database > Rules*.
   - Run the cases in `RULES-TESTS.md` in the Rules Playground.
   - Then press **Publish**.
7. **Create the league doc by hand.** In *Firestore Database > Data*, start a collection `leagues`
   with a document ID such as `main`. Give it these fields:
   - `adminUids` (array): Dad's UID from step 5
   - `scorekeeperUids` (array): empty
   - `staffNames` (map): Dad's UID → `Commissioner` (optional)
   - `settings` (map): leave empty; the app fills in defaults the first time he saves Settings
8. **Point the app at it.** `config.js` already has `leagueId: 'main'`, so name the document `main` in step 7.
9. **First sign-in.**
   - Dad opens the app, taps the gear, and signs in.
   - In *Settings*, he sets the league details, adds the players and saves.
   - Under *Access*, he sets a **join code** of 8+ letters and numbers, such as `ACES-2027-WK`.
   - He adds the season's nights on the *Calendar*.
10. **Share with the league.** Send members the link (walshclassroom.com/family/league/) and the
    join code. They enter it once per phone.

## Firebase SDK

The app loads the Firebase SDK (13.5.1) from local copies in `family/league/vendor/firebase/` (see
`vendor/firebase/VERSION.md`). They are already in place.

## Adding a scorekeeper later

1. Add the scorekeeper's account in *Authentication > Users*.
2. They sign in on the app's Settings tab. It shows their account ID.
3. Dad adds that ID under *Settings > Access > Scorekeepers*. They can now post nights, but can't
   change settings or money.

## Costs

A league this size fits easily inside Firebase's free Spark plan (no billing account needed).

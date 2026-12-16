# Firebase web SDK (local copy)

The app imports the Firebase modular SDK from this folder instead of a CDN. Pinned version: **13.5.1**.

The files aren't here yet. They are downloaded only after Tom approves. Sources:

| File here | Source |
|---|---|
| `firebase-app.js` | https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js |
| `firebase-auth.js` | https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js |
| `firebase-firestore.js` | https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js |

One edit after downloading: `firebase-auth.js` and `firebase-firestore.js` import the app module by its
full gstatic URL (`https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js`). Change only those
import specifiers to `./firebase-app.js`, so nothing loads from the CDN. Nothing else in the files
changes.

To upgrade later, download all three files at the same new version, make the same edit, update this
note, and bump `VERSION` in `../../sw.js`.

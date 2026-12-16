# Firebase web SDK (local copy)

The app imports the Firebase modular SDK from this folder instead of a CDN. Pinned version: **13.5.1**.

Downloaded 2026-12-16 with Tom's approval, from:

| File here | Source |
|---|---|
| `firebase-app.js` | https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js |
| `firebase-auth.js` | https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js |
| `firebase-firestore.js` | https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js |

One edit was made after downloading. `firebase-auth.js` and `firebase-firestore.js` imported the app
module by its full gstatic URL (`https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js`). That one
import in each file now reads `./firebase-app.js`, so nothing loads from the CDN. Nothing else
changed. `firebase-app.js` still mentions its gstatic URL twice, but only as a version label and a
logger name, never to load anything.

To upgrade later, download all three files at the same new version, make the same edit, update this
note, and bump `VERSION` in `../../sw.js`.

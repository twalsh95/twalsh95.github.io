# Firebase web SDK (local copy)

Dillon's studio loads Firebase from this folder, not from a CDN. Pinned version: **13.5.1**.

These three files are byte-for-byte copies of `family/league/vendor/firebase/`, which were downloaded
on 2026-12-16 with Tom's approval:

| File here | Source |
|---|---|
| `firebase-app.js` | https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js |
| `firebase-auth.js` | https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js |
| `firebase-firestore.js` | https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js |

The one edit (made in the League copy): `firebase-auth.js` and `firebase-firestore.js` import the app
module as `./firebase-app.js` instead of its gstatic URL, so nothing loads from the CDN.

To upgrade, download all three at the same new version, make the same edit, and update this note.

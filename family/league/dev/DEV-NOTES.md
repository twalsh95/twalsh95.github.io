# League Night: dev notes

The app lives in `family/league/`. It's a static, no-build page made of ES modules.
`dev/` holds these notes and the browser test page. They sit inside the app folder per family/README
rule 1, nothing links to them, and they hold nothing personal. The repo is public either way.

## Files

```
league/
  index.html                Page shell (from family/template), gift card, bottom tab bar
  app.css                   Styles on top of ../shared/family.css (playing-card deck: red, black, white; royal blue and maroon accents)
  manifest.json, icons/     Installable app (scope ./)
  sw.js                     Offline app shell, scoped to /family/league/; bump VERSION on every change
  js/scoring.js             Points, ties, standings, drop-worst-N, tiebreakers, Vegas winner (pure)
  js/money.js               Money parsing/formatting, dues, pot split, ledger summary (pure, cents)
  js/ics.js                 "Add to calendar" files (pure)
  js/defaults.js            Default settings + rules text, settings normaliser (pure)
  js/richtext.js            Safe rules formatter (DOM via textContent only, never innerHTML)
  js/config.js              Firebase web config + leagueId; empty = demo mode
  js/data.js                The data-layer interface; picks demo or Firestore
  js/data-demo.js           Demo implementation (localStorage "family:league:demo")
  js/demo-seed.js           Fake sample league, dated relative to today
  js/data-firestore.js      Firestore implementation (offline persistence, join codes)
  js/app.js                 Controller: data layer -> derived standings -> routed views
  js/view-*.js              Standings, Calendar, Night (calculator), Money, Rules, Settings
  js/ui.js                  DOM helper h(), dates, sheets, toasts
  firebase/firestore.rules  Rules for the league's own Firebase project
  firebase/RULES-TESTS.md   Cases for the Rules Playground
  firebase/SETUP.md         Setup checklist
  vendor/firebase/          Pinned local Firebase SDK (see VERSION.md)
  dev/scoring.test.html     Browser tests for scoring/money/ics/defaults
```

## Storage keys (all via Family.store, so prefixed "family:")

- `family:league:draft`: the night being scored (autosaved after every tap)
- `family:league:demo`, `family:league:demo-role`: demo data and the "view as" role
- `family:league:lid`, `family:league:code`: the league this phone joined, and its code
- Firestore keeps its own offline cache in IndexedDB.

## Testing

Serve the repo (see family/README.md), then open `/family/league/dev/scoring.test.html`. The tab title
reads `PASS n/n` when everything passes. Open `/family/league/` for the app. The service worker is not
registered on localhost unless the URL has `?sw=1`.

In demo mode, Settings has a "View the app as" switch (member, scorekeeper, commissioner) and a reset
button.

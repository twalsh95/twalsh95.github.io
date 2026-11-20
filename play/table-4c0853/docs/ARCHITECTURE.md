# Architecture

Static HTML/CSS/JS. No build step, no accounts, no network calls beyond the game's own files, unless a player turns on the optional Smarter DM (see [AI.md](AI.md)). Works on GitHub Pages and offline once loaded.

```
index.html, style.css, app.js     UI shell (the only code that touches the DOM)
ui/art.js                         generated SVG scene art, campaign map, icons
ui/audio.js                       optional WebAudio ambience and text-to-speech
core/game.js                      the game: createGame(data) -> { init, reduce, view }
core/rules.js                     SRD 5.2 lite rules math (pure)
core/combat.js                    grid combat (pure)
core/ai.js                        computer characters (personality + role logic)
core/text.js                      conditions, templating, anti-repeat narration
core/variety.js                   story slots, event decks, loot, quirk items, NPCs, encounter budgets
core/lexicon.js                   free-text interpretation for "Try something creative" (the offline matcher)
core/interp.js                    optional AI: request shape, prompt, and answer validators (pure, no network)
ui/ai-client.js                   optional AI: Offline / Remote (proxy) / Direct (own key) interpreters; the only code that calls out
proxy/                            the game's own Cloudflare Worker for the AI (deployed by hand)
core/characters.js                sheets, validation, party building, companion scaling
core/validate.js                  campaign + pack validators and the consistency checker
core/rng.js                       seeded ChaCha20 random streams, rejection-sampled dice
core/crypto.js                    WebCrypto pack envelopes (PBKDF2 + AES-256-GCM)
core/packs.js                     unlocking and merging packs
core/storage.js                   storage adapters, versioned records, migrations
core/controllers.js               HumanLocal / Computer controllers, Remote + Transport stubs
data/  campaigns/  packs/         content (JSON)
tools/                            validate, pack-build/verify/decrypt, hygiene, local server
tests/                            node tests/run-all.mjs
```

## The state machine
`newState = game.reduce(state, command)`. Commands are plain JSON (`{ t: 'choose', seat, choice }`, `{ t: 'roll', seat }`, `{ t: 'move', seat, x, y }` …). `reduce` clones the state, applies the command, and returns the new state; it never touches the DOM. A game can be saved as (initial options + seed + command log) and replayed exactly. The autosave also keeps a snapshot for fast loading.

## Optional AI
The UI picks an interpreter by setting (offline by default). An AI answer is validated in the browser, put into the command (`freeText` gets `aiInterp`; scene color is its own `aiFlavor` command), and validated again by `reduce`. The engine never imports network code, and replays never call the AI. Details: [AI.md](AI.md).

## Randomness
All in-game randomness comes from seeded ChaCha20 streams stored in state (`dice`, `world`, `flavor`), so drawing flavor text never shifts a die roll. Dice use rejection sampling (no modulo bias). The free-roll dice tray uses `crypto.getRandomValues` directly. The seed is shown, so a run can be reproduced; a daily seed is available.

## Seats, views, and controllers
A party has 1-4 seats. Each seat has a character and a controller (`human` or `computer`); control can switch at any time. `game.view(state, seatId)` strips everything that seat should not see: hidden DM rolls, story-slot answers, RNG state, other seats' private messages, and other seats' pending options. Computer characters decide from their own view only, so they never act on hidden campaign information. Hand-offs between human players set `state.handoff`; the UI shows a pass-the-device screen until the next player taps.

Decisions outside combat: one human leads alone (computers advise); two or more humans vote (computers advise but never vote; ties go to the scene leader); rotating and single-leader modes are in Settings; with no humans, computers vote by personality.

## Future online play (designed for, not built)
Because the core is a pure reducer with serializable commands and per-seat views, a server could hold authoritative state, accept commands from the client that owns a seat, and send each client only `view(state, seatId)`. `RemoteController`, `Transport`, and `CloudAdapter` are documented stubs. Any future backend must be separate and dedicated to this game, never a school or classroom system.

## The Dungeon Master
Hidden rolls; fail-forward checks with six outcome tiers; NPC attitude and memory; flags and faction reputation across chapters; spotlight nudges for the least-involved character; a tension meter that offers breathers and triggers complications; named clocks that run on in-story time; advantage or lower DCs for clever use of clues and items (always with a stated reason); free-text interpretation with confirmation; options filtered by what characters can actually do; state-aware narration; "Previously on…" recaps and chapter epilogues.

## Variety
Authored anchor beats stay fixed. Story slots, the mystery generator (culprit/motive/clue layout), heist layouts, event decks, encounter templates with XP budgets and non-kill goals, loot and quirky trinkets, travel events (with companion moments), recurring NPCs, a template grammar with per-playthrough anti-repeat and cross-playthrough replay memory, a twist deck, computer-character personality jitter and run quirks, and the chaos dial (Authored / Balanced / Surprising). Remix mode replays a finished campaign with different slot picks.

## Storage
`Store` wraps an adapter (`LocalStorageAdapter` now; `CloudAdapter` stub). Records are versioned and migrated. Sheets, packs (decrypted content under a pack namespace), saves, settings, replay memory, and unmatched free-text phrases all go through it. Saves export and import as JSON.

## Packs
A pack bundles characters, companions, campaign hooks, presets, and optional homebrew rules. Public packs are plain JSON. Encrypted packs are AES-256-GCM envelopes keyed by PBKDF2-HMAC-SHA-256 (600,000 iterations) with opaque file names. Unlocking tries a passkey against every bundled pack; on success the content is stored locally (the passkey never is). "Forget this pack on this device" removes it.

**Protection level:** this keeps content away from casual browsing. Anyone can download the ciphertext and guess passkeys offline, so a short or guessable passkey can be cracked. A long passphrase is much stronger; re-run the pack build to re-encrypt (older ciphertext stays in git history).

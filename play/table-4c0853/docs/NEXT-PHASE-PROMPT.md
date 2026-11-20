# Prompt: Phase 2, AI-assisted Dungeon Master

Open a new Claude Code session **in the game folder**
(`C:\Users\walsht\SY 26-27\Personal Work\walshclassroom-table`, branch `feature/tabletop-game`)
and paste everything below the line.

---

## 0. Where things stand (read first)

- The game is a static, client-side tabletop adventure at `play/table-4c0853/` on the local branch `feature/tabletop-game`, checked out in its own git worktree (this folder). The main `walshclassroom` folder stays on `main` for hub work. Do all game work here. Never check out the game branch in the main folder.
- Nothing has been pushed or merged. The page is unlisted (`noindex,nofollow`, no links, not in the sitemap).
- Read `play/table-4c0853/README.md`, `docs/ARCHITECTURE.md`, and `docs/SCHEMAS.md` before changing anything.
- Node is at `C:\Program Files\Adobe\Adobe Dreamweaver 2021\node\node.exe` (no system Node). Run the tests with that binary: `tests/run-all.mjs` (33 tests). Preview with `tools/serve.mjs`, then open `http://localhost:8765/play/table-4c0853/`.
- Two playtests are done. The second one's verdict: "the feel is much better overall." The free-text box ("say what you do, in your own words") is the weakest part. A keyword-and-synonym matcher now maps most everyday phrases to the scene's written options, but anything genuinely new becomes a generic improvised check. That is what this phase fixes.

## 1. Hard rules (carried over; they still override everything)

1. Do not push, deploy, merge to `main`, or publish. Commit on `feature/tabletop-game` only. Stop at the end of the phase with a summary.
2. The game stays a hidden page: unlisted, `noindex`, never linked, never in a sitemap or `robots.txt`.
3. No student data, no Walshclassroom accounts, sign-in, Firebase, or databases. No analytics or tracking.
4. PG-13. Comedy, grit, and suspense; no gore, no sexual content, mild language, nothing spooky or horror.
5. No copyrighted assets or text. Rules come from the SRD 5.2 (CC BY 4.0); anything else is original and marked `homebrew: true`.
6. Don't modify public pages or shared files outside the game folder except where strictly necessary, and say exactly what changed.
7. The personal pack stays encrypted. Its plaintext lives only in the git-ignored `private/` folder in this worktree. Never write the passkey or the personal names anywhere in the repo, logs, tests, or commit messages. Run `tools/hygiene.mjs` (with the passkey supplied as a one-command `PACK_PASSKEY` environment variable) before every commit.

**What changes in this phase:** the original prompt said "no live AI, no network calls." This phase adds an **optional** AI helper. These new rules apply:
- **Off by default.** The whole game must still work fully offline, with no AI, exactly as it does now. AI is a setting the player turns on.
- **No API key in the browser or the repo.** Calls go through a small proxy that belongs only to this game: never Walshclassroom's, never any school system. Tom already uses Cloudflare, so a Cloudflare Worker is the likely fit. The key is a Worker secret. The Worker must have a spending cap, a rate limit, and a short allow-list of request shapes.
- **Send the minimum.** Requests include only what the AI needs (the scene text, the available options, the player's words, the party's relevant skills). No personal data, no device info, no save files. Personal-pack content may be sent only while that pack is unlocked on the device.
- **The engine stays in charge.** The AI never rolls dice, changes state directly, or invents rules. It returns structured JSON that the engine validates: a chosen option id, or an improvised approach with a skill, a DC suggestion within limits, and short outcome narration for each result tier. Anything invalid falls back to the current offline matcher.
- **Determinism is preserved.** The AI's validated answer becomes part of the command (for example `{ t: 'confirm', pick, aiInterp: {...} }`), so a saved game still replays exactly from its command log without calling the AI again.
- **Content guardrails.** The system prompt enforces PG-13 and the game's tone, and output is checked before display (length limits, and no new named NPCs or items unless the engine allows them).

## 2. Before building, ask me (stop and wait for answers)

Present a short design with your recommendation for each, then ask:
1. **Proxy hosting:** a Cloudflare Worker on my account (recommended), or another option. Which domain or route?
2. **Model and budget:** a fast, low-cost Claude model for interpretation (load the `claude-api` skill for current model ids and pricing) and a monthly cap.
3. **Scope for v1:** (a) interpreting free text into an option or an improvised check, plus outcome narration, recommended; (b) also NPC dialogue replies; (c) also DM flavor for generic beats.
4. **Who can use it:** only me (a shared secret entered once per device, stored locally), or anyone with the link.

## 3. Build (after I answer)

- A `core/ai.js`-style adapter interface (`interpretFreeText(context) -> Promise<Interp | null>`) with an `OfflineInterpreter` (the current matcher) and a `RemoteInterpreter` that calls the proxy. The UI picks one by setting; the engine never imports network code.
- The proxy (in its own folder, for example `play/table-4c0853/proxy/`, with deploy notes for me to run; do not deploy it yourself).
- UI: a "Smarter DM (uses AI)" toggle in Settings, a clear "thinking…" state, a timeout (about 6 s) that falls back to offline, and the existing "Did you mean…" confirmation for every AI reading.
- Tests: schema validation of AI answers (including malicious or garbage ones), fallback on timeout and error, determinism with recorded AI answers, no network calls when AI is off, and the hygiene scan.
- A short `docs/AI.md`: what is sent, what is stored, costs, and how to turn it off.

## 4. Also fix if quick (from playtests)

- Combat board squares shrink below 44 px on phones so the whole board fits. Consider a pinch-to-zoom or a zoom toggle.
- The tactical board is not keyboard-operable. Add arrow-key cursor movement and Enter to act.

## 5. Stop and report

Commit on the branch (do not push). Give me: a summary, how to try it, the exact steps for me to deploy the proxy, the monthly cost estimate, anything you changed outside the game folder, and decisions I should review.

Campaign 2 authoring ("Forty Wagons") follows in the session after this one.

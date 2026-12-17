# The Table

A browser tabletop adventure with a scripted Dungeon Master, 1-4 seats (human or computer), character sheets, a dice tray, generated maps, and a tactical board. Mobile first. Everything runs in the browser; nothing is sent anywhere unless a player turns on the optional "Smarter DM (uses AI)" setting (off by default; see [docs/AI.md](docs/AI.md)).

## Credits
This work includes material from the System Reference Document 5.2 ("SRD 5.2") by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2 is licensed under CC BY 4.0.

Everything not in the SRD 5.2 (campaign text, characters, and the rules entries marked `homebrew: true`) is original.

## Preview locally
ES modules don't load from `file://`, so use the tiny local server (needs Node 18+):

```
node tools/serve.mjs
```

Then open `http://localhost:8765/play/<this folder>/`.

## Tests and tools
```
node tests/run-all.mjs          all tests
node tools/validate.mjs         validate every campaign (add --warnings for style notes)
node tools/hygiene.mjs          scan for private pack content outside the ciphertext
node tools/pack-build.mjs       encrypt pack sources from the git-ignored private folder (prompts for the passkey)
node tools/pack-verify.mjs      decrypt and validate bundled packs
node tools/pack-decrypt.mjs     recover pack sources into the private folder
```
The pack tools read the passkey from `PACK_PASSKEY` or prompt for it. They never print or store it.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/SCHEMAS.md](docs/SCHEMAS.md), and [docs/AI.md](docs/AI.md). The optional Smarter DM uses each player's own Anthropic, OpenAI, or Gemini API key; there is no game server.

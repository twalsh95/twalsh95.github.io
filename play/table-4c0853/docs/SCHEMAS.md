# Data formats

Every campaign and pack must pass the validator (`node tools/validate.mjs`, and the pack tools validate packs). Machine-readable JSON Schemas are in [schemas.json](schemas.json); this page explains the fields in plain language.

## Campaign (`campaigns/<id>.json`)

| Field | Meaning |
|---|---|
| `schema` | Always `"campaign"`. |
| `v` | Format version (1). |
| `id`, `title`, `tone`, `premise` | Identity and pitch. |
| `status` | `"full"` (playable) or `"outline"` (title, premise, and chapter stubs only). |
| `startLevel`, `startTime`, `weather` | Starting party level, hour (0-24), and weather. |
| `defaultParty` | Character ids used by Quick Party for this campaign. |
| `factions` | `{ id: { name } }`. Reputation per faction lives in game state. |
| `npcs` | NPC definitions (below). |
| `slots` | Story slots (below). |
| `mystery` | Optional mystery generator (below). |
| `recap` | Lines for "Previously on…": `{ chapter, flag, text }`. Shown when the flag is set. |
| `maps` | Tactical maps shared by chapters (below). |
| `chapters` | 5-10 chapters (below). |

### Chapter
`id`, `title`, `summary` (used in recaps), `level` `[min,max]`, `levelUp` (party level after the chapter), `start` (scene id), `startTime`, `weather`, `events` `{min,max}` draws, `deck` (event cards), `clocks`, `scenes`, `encounters`, `epilogue` (list of `{ when, text }`).

### Scene
| Field | Meaning |
|---|---|
| `title`, `text` | Text variants: strings or `{ text, when }`. Several variants per beat; the engine never repeats a line within one playthrough. |
| `revisit` | Variants for coming back to a hub scene. |
| `art` | `{ theme, time }` for the generated illustration. |
| `outdoor`, `tags` | Used by weather flavor and event coherence. |
| `tightSpace` | Large companions can't come in; they wait outside. |
| `companionAllowed` | Set `false` to keep companions out even outdoors. |
| `companionWaits` | Custom lines for a companion waiting outside. |
| `travel`, `mounted` | Draw an overland travel event; text when a companion carries the party. |
| `event` | Draw from the chapter's event deck on entry. |
| `talk` | NPC id(s) whose dialogue topics appear as options. |
| `hidden` | DM rolls made behind the screen on first entry (checks below). |
| `enter` | Effects applied on entry. |
| `choices` | Options (below). |
| `custom` | Free-text handlers: `{ match: [phrases], approach, label, check?, text?, effects?, next? }`. |
| `combat` | Start this encounter on entry. |
| `end` | Ends the chapter. |
| `time`, `choiceTime` | In-story hours passed on entry and per choice (clocks tick by in-story time). |

### Choice
`id`, `label`, `approach` (persuade, deceive, intimidate, sneak, force, investigate, perceive, insight, perform, acrobatics, sleight, medicine, arcana, history, survival, nature, animal, religion, spell, item, fight, wait), `tags` (loot, protect, help, risky, honest, rest; used by computer personalities), `text`, `effects`, `next`, `check`, `requires`, `when`, `once` (default true), `companionRequest` (the companion may refuse; give `refused` text), `spend` (`{ slot, item, gold }`).

**Options come from the sheet:** `requires` can name `spell`, `anySpell`, `skill`, `item`, `class`, `gold`, `companion`, `companionSize`, or a `when` condition. An option whose requirement isn't met is hidden.

**Companion fallback rule:** a scene with a companion-only option must also have at least one option with no companion requirement. The validator enforces this.

### Check
`skill` (or `save` / `ability`), `dc`, `hidden` (the DM rolls; result only through narration), `group` (everyone rolls; half must succeed), `adv` / `dis` (`[{ if: <when>, why }]`, shown to the player), `dcMod` (`[{ if, by, why }]`), `failClock`, `impersonate`, and `tiers` with six optional outcomes: `critFail`, `failBig` (fail by 5+), `fail`, `success`, `successBig` (succeed by 5+), `critSuccess`. Each outcome is `{ text, effects, next }`.

**Fail forward:** every visible check needs a failure outcome that changes the situation (effects or a `next`). Missing tiers fall back to the nearest authored tier, then to generated text.

### Effects
`flag`, `unflag`, `attitude` `{npc: ±n}` (range −3 hostile to +3 friendly), `memory` `{npc, note}`, `rep` `{faction: ±n}`, `tension` ±n, `clock` `{id: ±n}`, `time` hours, `weather`, `gold` (number or dice), `item`, `loseItem`, `loot` (table), `clue`, `mysteryClue` (spot), `accuse` (suspect), `hp` `{who, amount}`, `rest` (`short`/`long`), `goto`, `combat`, `endChapter`, `private` `{to, text}` (only that seat sees it), `edge` (advantage on the next check, with a reason), `companion` `{hunger|comfort|loyalty: ±n}`, `say`, `levelUp`. Any effect can carry a `when`.

### Conditions (`when`)
`flag`, `notFlag`, `anyFlag`, `clue`, `clues`, `tension`, `time`, `hourAtLeast`, `weather`, `hpLow`, `present`/`absent` (character ids), `companion`, `companionSize`, `companionHere`, `class`, `slot`, `attitude`, `rep`, `clock`, `item`, `spell`, `chapter`, `chaos`, `partySize`, `visited`, and `all` / `any` / `not`. Numbers can be compared with strings like `">=2"`.

### NPC
`name`, `look`, `voice`, `faction`, `goals`, `secrets`, `attitude` (start), `topics` (`{ id, label, min, when, text, effects, once }`), `fromSlot` (identity comes from a story slot).

### Clock
`{ id, name, max, start, deadline, startHour, hidden, onFull: { text, effects } }`. With `deadline`, the clock follows in-story time and fires at that hour.

### Flag
A string set in game state by the `flag` effect. Flags are party knowledge. Prefix a flag with `_` to keep it out of every player's view.

### Story slots
`{ label, scope: "campaign" | <chapterId>, variants: [{ id, weight, requires: { otherSlot: variantId }, values: { name, … } }] }`. Text refers to values with `{slot:<id>.<key>}`. Chapter-scoped slots are chosen at chapter start (and can be re-rolled there). Target 3+ variants per slot.

### Mystery generator
`chapter`, `culpritSlot`, `motiveSlot`, `layoutSlot`, `minClues`, `suspects`, `clues[culprit][physical|testimony|document]`, `motiveClue`, `herrings`, and `layouts[layoutId][spot] = kind`. Scenes reveal whatever sits at a spot with the `mysteryClue` effect. The consistency checker proves every culprit/layout pair leaves at least `minClues` findable clues and every suspect can be accused.

### Event card (chapter `deck`)
`{ id, kind (complication|windfall|rumor|weather|cameo|wandering), weight, when, sceneTags, notSceneTags, text, effects, check?, win?, lose? }`. Complications are favored when tension is low; windfalls when the party is hurt or tense.

### Encounter
`title`, `intro`, `map` or `mapSlot`, `goal` (`defeat`, `survive` + `rounds`, `escape`, `protect` + `npcName`/`hp`/`rounds`, `steal`, `stop` + `rounds`), `enemies` (`[{ monster, count, name, ritual }]`) or `template` (`{ max, mixes: [{ leader, minions }] }` scaled by an XP budget for party size and level), `difficulty`, `enemiesBySlot`, `loot`, and fail-forward `onWin` / `onLose` (`{ text, effects, next }`).

### Map
`{ name, theme, rows: [strings] }`, one character per 5-foot square: `.` floor, `#` wall, `~` water (difficult), `*` ice (difficult), `^` rubble (difficult), `s` snow (difficult), `c` crate (blocks, gives cover), `h` low wall (difficult, gives cover), `D` door, `X` exit, `G` goal, `f` fire, `P` party start, `E` enemy start, `L` leader start, `N` ally to protect, `C` companion start.

## Character sheet
`id`, `name`, `pronouns`, `species`, `class`, `subclass`, `background`, `level`, `scores` (or omit for standard array + background bonuses), `primary` (ability order for the standard array), `asi` (`{ level: { ability: +n } }`), `skills`, `skillsByLevel`, `expertise` (`{ level: [skills] }`), `feats` (`[{ id, level }]`), `fightingStyle`, `armor`, `shield`, `weapons`, `items`, `cantrips` / `spells` (`{ level gained: [ids] }`), `houseExceptions` (spells allowed off-list), `hpByLevel` (optional override), `role` (tank, healer, striker, controller, scout, face, support), `personality` (bravery, honesty, greed, curiosity, caution, loyalty: 0-10), `quirk`, `backstory`, `banter` (`{ enter, plan, lie, treasure, allyHurt, enemyDown, idle, retreat: [lines] }`), `template` (read-only), `languages`.

## Companion
`id`, `name`, `owner` (character id), `pronouns`, `baseMonster` (SRD stat block to scale from), `size`, `traits` (e.g. `regeneration`), `weakTo`, `resist`, `mount` (how many it can carry), `loyalty`, `hunger`, `comfort`, `attackName`, `likes`, `hates`, `banter` (`{ event: [lines] }` and `event:mood` keys, moods: hungry, grumpy, happy, calm). Companions join automatically when the owner is in the party, never take a seat, and scale with party level (capped so they never outshine the party at levels 1-5).

## Pack
`{ schema: "pack", v, id, name, rules?, characters, companions, hooks, presets }`. `rules` may add homebrew `subclasses` and `feats`. Public packs are plain JSON. Encrypted packs are stored as an envelope (`{ v, kdf, iter, salt, iv, ct }`) under an opaque file name listed in `packs/index.json`.

### Campaign hook
`{ campaign, when, titleOverride, chapterTitles: { chapterId: title }, scenes: { sceneId: { append: [text], choices: [choice], enter: [effects] } }, epilogue: { chapterId: [{ when, text }] } }`. Hooks only apply while `when` is true (typically when a particular character is present), so the public campaign never depends on a pack.

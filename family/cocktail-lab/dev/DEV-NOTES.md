# Cocktail Lab: dev notes

The app lives in `family/cocktail-lab/`. The `dev/` folder inside it holds these notes and the tests (kept inside the app folder per family/README rule 1).
The site deploys the whole repo (there is a `.nojekyll`), so this folder is technically reachable by URL,
but nothing links to it and it holds nothing personal. The repo is public either way.

## Files

```
cocktail-lab/
  index.html                 Page shell (from family/template), gift card, tabs
  app.css                    App styles on top of ../shared/family.css
  sw.js                      Offline service worker, scoped to /family/cocktail-lab/
  data/inventory.seed.json   Her real bar (in stock), then recipe-reference items (out of stock)
  data/classics.json         Example recipes + calibration set for the balance bands
  js/engine.js               Math: units, dilution, ABV, sugar, acid, flavor, batch plan, pour cost (no DOM)
  js/balance.js              Drink family, target bands, flags, fixes (no DOM)
  js/data.js                 Ingredient validation, import merge, seed corrections (no DOM)
  js/order.js                Ordering math: stock counts, pars, order lists, event usage (no DOM)
  js/ordering.js             Order tab: order list, order for an event, count
  js/share.js                Share links (#r=...) and recipe JSON (no DOM)
  js/store.js                localStorage wrapper (guarded), full backup/restore
  js/app.js                  Controller: loads data, state, routing, service worker
  js/builder.js, results.js  Build tab and live results / balance / batch
  js/recipes.js, print.js    Recipes tab: saved, compare, menus; printing
  js/inventory.js            Inventory tab and editor
  js/settings.js             Settings tab: assumptions, display, backup, how tips work
  js/picker.js, radar.js, ui.js   Ingredient picker, SVG radar chart, DOM helpers
  dev/DEV-NOTES.md           This file
  dev/engine.test.mjs        Node tests for engine + balance + calibration (not cached by sw.js)
```

## Run the tests

From the repo root (Node 18 or newer; no install step):

```
node --test family/cocktail-lab/dev/engine.test.mjs
```

## Preview locally

ES modules and `fetch()` need a web server; opening `index.html` from disk will not work.

```
py -m http.server 8000
```

Then open http://localhost:8000/family/cocktail-lab/. The service worker only registers on
`https://` or `localhost`.

## Offline and updates (important)

`sw.js` serves every app file cache-first from a versioned cache, so the app opens instantly behind
the bar and works with no signal once it has been opened once. The flip side: **after changing any
file in `cocktail-lab/`, bump `VERSION` in `sw.js`**, or phones keep the old copy. When the new
version installs, an open page shows "Cocktail Lab was updated. Reload to use the new version."
If you add a file, add it to `SHELL` in `sw.js`; the tests fail if a file in `js/` or `data/` is missing
from the list. In desktop Chrome, DevTools > Application > Service workers > "Update on reload" is handy
while editing.

## Ingredient schema

Each entry in `data/inventory.seed.json` under `ingredients`:

| field | type | meaning |
|---|---|---|
| `id` | string | Unique, lowercase, `a-z0-9_`. Recipes refer to this. Never reuse an id for a different product. |
| `name` | string | What shows in the app ("Blanco tequila"). |
| `brand` | string | Optional brand/bottling ("Cimarron"). |
| `category` | string | One of `spirit`, `liqueur`, `cordial`, `vermouth_fortified`, `bitters`, `syrup`, `juice`, `mixer`, `dairy_egg`, `na_spirit`, `other`. |
| `abv` | number | % alcohol by volume (label value). |
| `sugarGPer100ml` | number | Grams of sugar per 100 ml. Nutrition labels give per serving; scale it. 1:1 simple by weight is about 61.5; 2:1 rich is about 88. |
| `acidPct` | number | Citric-acid-equivalent, grams per 100 ml. Fresh lime and lemon are about 6. |
| `flavor` | object | 0-5 for each of `sweet sour bitter boozy herbal fruity citrus spice smoky floral rich`. A palate call, not a measurement. |
| `inStock` | boolean | Only in-stock items are suggested as fixes. |
| `estimated` | boolean | `true` if the numbers are typical values rather than from this bottle. |
| `verified` | boolean | `true` once checked against the actual bottle/label. |
| `notes` | string | Free text. |
| `intensity` | number, optional | Flavor weight multiplier (default 1). Bitters use 15 so a dash shows up in the profile; absinthe 4. |
| `tags` | array, optional | `"carbonated"` (counts as a top/mixer and adds structure to zero-proof drinks), `"salt"` (saline; suggested for bitterness and flat drinks). |

Do **not** put prices, costs, supplier names or anything personal in this file. Pour cost is entered
in the app and stays in the browser's localStorage.

### How the seed is laid out

Her real bar comes first: every bottle and mixer she has, `inStock: true`. An empty `brand` means
the brand is still to be filled in (the note says "Brand TBD").

Her bar holds a Massachusetts wine, malt and cordials license (M.G.L. c.138 s.12). Under s.1 a "liqueur or
cordial" is a distilled-spirit product with at least 2.5% sugar by weight, with no alcohol cap. So she can stock
wine (vermouth counts, up to 24%), beer and cordials, but not straight gin, vodka, rum, tequila or whiskey: her
"vodka" (`wellhouse_cordial`) and "gin" (`gin_cordial`) are cordial versions. Every in-stock `spirit` or
`liqueur` must have `sugarGPer100ml` of at least 2.5; the test "in-stock spirits are cordials" checks this.
ABVs on the cordial spirits are guesses until checked against the label.

After her bar come the ingredients the example recipes (`classics.json`) and the tests need that she does
not have (lime juice, bitters, gin, vermouth...). They are `inStock: false`, so the recipe builder marks those
lines "Out" and fixes never suggest them, but the example recipes still calculate. Each note says whether
her license allows it. Tick one in stock if she
buys it. Do not delete these: the calibration tests read them.

To fill in a brand: edit `brand` (and `abv`, `sugarGPer100ml` from the label), keep the `id`, bump `seedVersion`.

### Getting corrections to her phone

The app remembers what each seed item looked like when it reached her inventory (localStorage key
`seedBase`, written on first open, by "Add from library" and by "Reset to bar list"; included in full backups).
When the seed later has a different value for a field and her copy of that field still matches what she was
given, Inventory > Inventory file offers "Update N items", with a "What changes" list. Field by field: anything she
changed herself is kept, stock is never touched, and an item she marked verified is left alone entirely. Logic and
tests: `seedUpdates` / `applySeedUpdates` in `js/data.js`. An inventory saved before this existed (no `seedBase`)
gets a base only if its `seedVersion` matches the current seed; otherwise corrections to existing items are not
offered and only "Reset to bar list" brings them in.

### Adding a new bottle

1. Copy an existing entry, give it a new `id`, and fill in the label values.
2. Set `estimated` to `false` only if the numbers came from that bottle; leave `verified` for her to tick in the app.
3. Bump `seedVersion` (any new string). In the app, Inventory > "Add N from library" merges new ids into her
   saved inventory without touching her edits. "Reset to bar list" replaces everything.
4. Run the tests; the `seed schema` test checks every entry.

## Balance rules (summary)

All rules are in `js/balance.js` with comments. In short:

- **Family**: zero-proof (final ABV < 0.5%), highball (carbonated/mixer >= 40% of volume),
  sour (acid >= 0.35% before dilution, plus sugar), spirit-forward (spirits/liqueurs/vermouth/bitters >= 80%), other.
- **Bands** per family for ABV, sugar g/100 ml, acid %, sweet:sour ratio (sours), bitter score, and for
  zero-proof: a structure score (bitter + spice + ½ smoky + 1.5 × carbonated share + acid, capped)
  and flavor concentration instead of ABV.
- **Fixes**: for each flag, try cutting the biggest contributor or adding an in-stock ingredient, step through
  practical amounts (⅛ oz, 1 dash, 1 drop), and keep the smallest that clears the flag without causing a new
  one or worsening another. Up to 3 per flag.
- Bands were tuned so every recipe in `classics.json` is "balanced" with the default dilution. If you change the
  default dilution, rerun the tests: the calibration test will tell you which classics moved.

## Dilution

Defaults (editable in the app under Assumptions): shake 25%, dry shake then shake 27%, stir 22%,
build over ice 12%, blend 45%, throw 20%, no ice 0%. Ice multiplies these: large cube ×0.8, standard ×1,
crushed ×1.3. Measured dilution (e.g. Liquid Intelligence) often runs higher, roughly 40-60% for a hard
shake, so treat ABV as an upper-end estimate.

## Batched drinks

Most drinks on her menus are batched, not mixed to order. A recipe stays a single-drink spec; batching is a
layer on top of it (`js/engine.js`, `batchPlan`):

- `recipe.batch = { enabled, mode: 'volume' | 'servings', volumeMl, servings, preDilute }`. Missing or
  disabled means made to order. `batchSettings()` cleans and clamps it.
- Each line is **in the batch** or **at service**. `line.atService` is only stored when it differs from the
  default (`defaultAtService`): juice, dairy/egg, mixers, carbonated items and `top` lines go at service.
- `volume` mode scales the batched lines to fill the container exactly (1 L, quart, gallon, custom) and reports
  whole drinks plus leftover. `servings` mode multiplies by a drink count.
- `preDilute` is water in the bottle as a fraction of the batched ingredients (0 by default: no water, all
  dilution at service). `computeDrink` adds it per serve and then applies the method's dilution to the whole
  pour, so the stats and balance tips reflect a pre-diluted batch. With 0, a batched drink has exactly the same
  numbers as made to order. A pre-diluted batch that is also shaken gets a "diluted twice" warning; for
  "pour over ice" set the method to Build.
- Warnings: fresh juice, dairy/egg or carbonation left in the batch.
- `serviceSteps()` writes the per-drink spec ("Pour 3 oz batch", "Add 1 oz lime juice", "Shake with ice, strain
  over fresh ice", "Top with ...", garnish). Batch amounts round to ¼ oz or 5 ml; the pour rounds to ⅛ oz.
- Spec cards print the batch and the per-drink steps; a menu's "Print prep list" prints every batched drink's
  batch, what to have at the well, and what's made to order. Share links carry the batch settings and any
  at-service overrides.

Unknowns at the time of writing (her answers change defaults only): whether some batches are pre-diluted, and
whether she sizes batches by container or by servings. Both are one tap in the Batch plan card.

## Ordering (Order tab)

Math in `js/order.js` (tested), screen in `js/ordering.js`. Stock is stored under the `stock` key:
`{ items: { [id]: { onHand, par, sizeMl } }, countedAt }`. Like pour cost, it stays in her browser (and her full
backups), never in the seed or inventory exports.

- **Count**: on hand in bottles, tenths allowed for an open bottle; − / + step by one. Par is how many she wants after
  an order; no par means the item isn't reordered. Bottle size defaults by category (`DEFAULT_SIZE_ML`: 750 ml for
  spirits, liqueurs and wine, 2 L mixers, 64 oz juice, 1.75 L margarita mix...) and is only stored when she changes it.
  "Start a new count" clears on-hand numbers and keeps pars and sizes.
- **Order list**: everything with a par that is under it, rounded up to whole bottles (`parOrder`). Not counted counts
  as 0. Grouped by shelf; Send (phone share sheet), Copy as text, or Print (with tick boxes for when it arrives).
- **Order for an event**: pick a menu, guests and drinks per guest. Drinks are split evenly across the menu
  (`splitDrinks`) and each count can be changed. Usage is each spec times its count, tops included, no dilution water,
  no spill allowance (`eventUsage`); tap water (`water`) is never ordered. Order = bottles needed minus on hand,
  rounded up; "Also bring everything back up to par" adds the par (`eventOrder`). Items the recipes use that aren't
  on her shelf are listed and flagged. The event form itself is not saved.

## Storage keys

Saved through `Family.store` (family/README rule 4), so keys are `family:cocktail-lab:<key>` (see `js/store.js`). Every access is wrapped in
try/catch. Export/import in the app writes and reads a single JSON file with all of it.

## Calibration results (default dilution)

| Drink | Family | ABV | Sugar g/100 ml | Acid % | Result |
|---|---|---|---|---|---|
| Daiquiri | sour | 17.1 | 10.2 | 1.28 | balanced |
| Margarita | sour | 22.0 | 6.5 | 1.20 | balanced (ratio 5.4, the tart end) |
| Whiskey Sour | sour | 16.7 | 8.9 | 0.83 | balanced |
| Gimlet | sour | 20.6 | 10.8 | 1.03 | balanced |
| Last Word | sour | 26.4 | 12.3 | 1.20 | balanced (near the ABV and sugar ceilings) |
| Old Fashioned | spirit-forward | 34.1 | 8.2 | 0.00 | balanced (near the ABV ceiling) |
| Manhattan | spirit-forward | 29.2 | 4.1 | 0.13 | balanced |
| Negroni | spirit-forward | 24.2 | 11.1 | 0.14 | balanced (bitter 2.7 of 3.3) |
| Martini | spirit-forward | 33.2 | 0.4 | 0.07 | balanced |
| Paper Plane | sour | 18.2 | 8.3 | 1.20 | balanced |
| Moscow Mule | highball | 11.0 | 5.6 | 0.58 | balanced |
| Virgin Mojito | zero-proof | 0 | 8.2 | 1.09 | balanced (structure 2.3) |
| Ginger-Lime Shrub Spritz | zero-proof | 0 | 6.9 | 0.85 | balanced (structure 2.8) |
| Zero-Proof Old Fashioned | zero-proof | 0 | 7.4 | 0.01 | balanced (structure 5.7) |

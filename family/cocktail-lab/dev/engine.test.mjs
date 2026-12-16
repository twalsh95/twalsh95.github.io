// Cocktail Lab engine + balance tests. Run from the repo root:
//   node --test family/cocktail-lab/dev/engine.test.mjs
// No dependencies; uses Node's built-in test runner (Node 18+).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const app = join(here, '..');
const E = await import(pathToFileURL(join(app, 'js', 'engine.js')).href);
const B = await import(pathToFileURL(join(app, 'js', 'balance.js')).href);
const seed = JSON.parse(readFileSync(join(app, 'data', 'inventory.seed.json'), 'utf8'));
const classics = JSON.parse(readFileSync(join(app, 'data', 'classics.json'), 'utf8')).recipes;
// The math tests treat every library item as in stock: they check the engine, not her bar.
// (Her real stock is in the seed; "fixes only use in-stock ingredients" builds its own stock list.)
const inv = seed.ingredients.map((i) => ({ ...i, inStock: true }));

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} expected ${b} ± ${tol}, got ${a}`);
const byName = (n) => JSON.parse(JSON.stringify(classics.find((r) => r.name === n)));

test('unit conversions', () => {
  near(E.toMl(1, 'oz'), 29.5735, 1e-9);
  near(E.toMl(2, 'dash'), 1.2, 1e-9);
  near(E.toMl(1, 'barspoon'), 5, 1e-9);
  near(E.toMl(10, 'drop'), 0.5, 1e-9);
  near(E.toMl(4, 'top'), 4 * 29.5735, 1e-9);
  near(E.fromMl(29.5735, 'oz'), 1, 1e-9);
  assert.equal(E.toMl(-1, 'oz'), 0);
  assert.equal(E.toMl('abc', 'oz'), 0);
  assert.equal(E.toMl(1, 'gallon'), 0);
});

test('amount formatting uses bar fractions', () => {
  assert.equal(E.formatAmount(0.75, 'oz'), '¾ oz');
  assert.equal(E.formatAmount(1.5, 'oz'), '1½ oz');
  assert.equal(E.formatAmount(2, 'oz'), '2 oz');
  assert.equal(E.formatAmount(0.125, 'oz'), '⅛ oz');
  assert.equal(E.formatAmount(2, 'dash'), '2 dashes');
  assert.equal(E.formatAmount(1, 'dash'), '1 dash');
  assert.equal(E.formatAmount(30, 'ml'), '30 ml');
});

test('dilution by method and ice', () => {
  near(E.dilutionFor('shake', 'standard'), 0.25, 1e-9);
  near(E.dilutionFor('stir', 'large'), 0.22 * 0.8, 1e-9);
  near(E.dilutionFor('build', 'crushed'), 0.12 * 1.3, 1e-9);
  assert.equal(E.dilutionFor('none', 'crushed'), 0);
  assert.ok(E.dilutionFor('blend', 'standard') > E.dilutionFor('shake', 'standard'));
  assert.ok(E.dilutionFor('build', 'standard') < E.dilutionFor('stir', 'standard'));
  // Editable assumptions override defaults.
  near(E.dilutionFor('shake', 'standard', { dilution: { shake: 0.5 } }), 0.5, 1e-9);
});

test('ABV, standard drinks and calories: 2 oz of 40% spirit, no ice', () => {
  const vodka = { id: 'v', abv: 40, sugarGPer100ml: 0, acidPct: 0, flavor: {} };
  const d = E.computeDrink({ lines: [{ ingredientId: 'v', amount: 2, unit: 'oz' }], method: 'none' }, [vodka]);
  near(d.finalVolumeMl, 59.147, 0.001);
  near(d.abvPct, 40, 1e-9);
  near(d.ethanolMl, 23.6588, 0.001);
  // 23.6588 ml * 0.789 g/ml = 18.667 g; / 14 g = 1.333 US standard drinks
  near(d.stdDrinks, 1.3333, 0.001);
  near(d.kcal, 18.667 * 7, 0.01);
});

test('dilution lowers ABV and raises volume proportionally', () => {
  const vodka = { id: 'v', abv: 40, sugarGPer100ml: 0, acidPct: 0, flavor: {} };
  const d = E.computeDrink({ lines: [{ ingredientId: 'v', amount: 2, unit: 'oz' }], method: 'shake', ice: 'standard' }, [vodka]);
  near(d.waterMl, 59.147 * 0.25, 0.001);
  near(d.abvPct, 40 / 1.25, 1e-9);
  near(d.stdDrinks, 1.3333, 0.001); // water doesn't change the alcohol
});

test('sugar and acid per 100 ml', () => {
  const d = E.computeDrink(byName('Daiquiri'), inv);
  // 0.75 oz simple (61.5 g/100ml) + 1 oz lime (1.7 g/100ml)
  const sugar = 0.75 * 29.5735 * 0.615 + 29.5735 * 0.017;
  near(d.sugarG, sugar, 1e-6);
  near(d.acidG, 29.5735 * 0.06, 1e-6);
  near(d.sugarPer100, (sugar / d.finalVolumeMl) * 100, 1e-9);
});

test('flavor profile is a 0-5 volume-weighted blend', () => {
  const d = E.computeDrink(byName('Negroni'), inv);
  for (const k of E.FLAVOR_KEYS) assert.ok(d.flavor[k] >= 0 && d.flavor[k] <= 5, k);
  assert.ok(d.flavor.bitter > 2, 'Negroni should read bitter');
  const m = E.computeDrink(byName('Martini'), inv);
  assert.ok(m.flavor.boozy > m.flavor.sweet);
});

test('zero-proof detection', () => {
  for (const r of classics) {
    const d = E.computeDrink(r, inv);
    assert.equal(d.zeroProof, !!r.zeroProof, r.name);
  }
  // A few dashes of 45% bitters in a long soft drink stays under 0.5%.
  const d = E.computeDrink({ method: 'build', ice: 'standard', lines: [
    { ingredientId: 'ginger_beer', amount: 5, unit: 'top' }, { ingredientId: 'lime_juice', amount: 0.5, unit: 'oz' },
    { ingredientId: 'bitters_aromatic', amount: 3, unit: 'dash' }] }, inv);
  assert.ok(d.zeroProof && d.traceAlcohol);
  assert.ok(d.abvPct > 0 && d.abvPct < 0.5);
});

test('batch scaling and pour cost', () => {
  const r = byName('Negroni');
  const b = E.batch(r, 10, inv);
  near(b.lines[0].ml, 10 * 29.5735, 1e-6);
  near(b.waterMl, E.computeDrink(r, inv).waterMl * 10, 1e-6);
  assert.equal(b.shaken, false);
  const cost = E.pourCost(r, { gin_london_dry: { bottleMl: 750, price: 30 } });
  near(cost.total, 29.5735 / 750 * 30, 1e-9);
  assert.equal(cost.known, 1);
  assert.equal(cost.unknown, 2);
});

test('family detection', () => {
  const fam = (n) => B.analyze(byName(n), inv).family;
  for (const n of ['Daiquiri', 'Margarita', 'Whiskey Sour', 'Gimlet', 'Last Word', 'Paper Plane']) assert.equal(fam(n), 'sour', n);
  for (const n of ['Old Fashioned', 'Manhattan', 'Negroni', 'Martini']) assert.equal(fam(n), 'spirit_forward', n);
  assert.equal(fam('Moscow Mule'), 'highball');
  assert.equal(fam('Virgin Mojito'), 'zero_proof');
});

test('calibration: every classic lands in "balanced"', () => {
  for (const r of classics) {
    const a = B.analyze(r, inv);
    assert.deepEqual(a.flags.map((f) => f.id), [], `${r.name} flagged`);
    assert.ok(a.balanced, r.name);
  }
});

function flagsOf(recipe, opts) { return B.analyze(recipe, inv, undefined, opts).flags; }
function fixedBy(recipe, flag, opts) {
  // Every suggested fix that has a computed patch should clear its flag.
  for (const fx of flag.fixes) {
    if (fx.patch.unit === 'drop') continue; // saline: perceptual, not modelled
    const after = B.applyFix(recipe, fx.patch);
    const ids = flagsOf(after, opts).map((f) => f.id);
    assert.ok(!ids.includes(flag.id), `"${fx.text}" did not clear ${flag.id} (${ids})`);
  }
}

test('too sweet daiquiri gets computed fixes that work', () => {
  const r = byName('Daiquiri'); r.lines[2].amount = 1.25;
  const f = flagsOf(r).find((x) => x.id === 'too_sweet');
  assert.ok(f, 'should flag too_sweet');
  assert.ok(f.fixes.length >= 2 && f.fixes.length <= 3);
  assert.match(f.fixes[0].text, /^Cut Simple syrup/);
  assert.ok(f.fixes.every((x) => x.why && x.why.length > 10));
  fixedBy(r, f);
});

test('too sour daiquiri', () => {
  const r = byName('Daiquiri'); r.lines[1].amount = 1.75;
  const f = flagsOf(r).find((x) => x.id === 'too_sour');
  assert.ok(f);
  assert.ok(f.fixes.some((x) => /Lime juice/.test(x.text)));
  fixedBy(r, f);
});

test('too bitter negroni', () => {
  const r = byName('Negroni'); r.lines[1].amount = 2.5;
  const f = flagsOf(r).find((x) => x.id === 'too_bitter');
  assert.ok(f);
  assert.match(f.fixes[0].text, /Cut Bitter red aperitivo/);
  fixedBy(r, f);
});

test('too boozy and too watery', () => {
  const r = byName('Last Word'); r.lines[0].amount = 1.5; r.lines[1].amount = 1.5;
  const f = flagsOf(r).find((x) => x.id === 'too_boozy');
  assert.ok(f); fixedBy(r, f);
  const m = byName('Moscow Mule'); m.lines[0].amount = 0.75; m.lines[2].amount = 6;
  const w = flagsOf(m).find((x) => x.id === 'too_watery');
  assert.ok(w); fixedBy(m, w);
});

test('zero-proof: no boozy flags, flat and thin detection', () => {
  const sugarWater = { method: 'build', ice: 'standard', lines: [
    { ingredientId: 'simple_syrup', amount: 0.75, unit: 'oz' }, { ingredientId: 'water', amount: 4, unit: 'oz' }] };
  const ids = flagsOf(sugarWater).map((f) => f.id);
  assert.ok(ids.includes('flat'), ids);
  assert.ok(ids.includes('thin'), ids);
  assert.ok(!ids.includes('too_boozy') && !ids.includes('too_watery'));
  const flat = flagsOf(sugarWater).find((f) => f.id === 'flat');
  assert.ok(flat.fixes.length > 0);
  assert.ok(flat.fixes.some((x) => /Verjus|Tonic|bitters/i.test(x.text)));
});

test('zero-proof: cloying', () => {
  const r = { method: 'build', ice: 'standard', lines: [
    { ingredientId: 'grenadine', amount: 1.5, unit: 'oz' }, { ingredientId: 'orange_juice', amount: 3, unit: 'oz' }] };
  const f = flagsOf(r).find((x) => x.id === 'cloying');
  assert.ok(f); fixedBy(r, f);
});

test('strictly 0.0% excludes alcohol-bearing bitters', () => {
  const r = { method: 'build', ice: 'standard', lines: [
    { ingredientId: 'simple_syrup', amount: 0.5, unit: 'oz' }, { ingredientId: 'water', amount: 3, unit: 'oz' }] };
  const strictFlat = flagsOf(r, { strictZero: true }).find((f) => f.id === 'flat');
  for (const fx of strictFlat.fixes) {
    const ing = inv.find((i) => i.id === fx.patch.ingredientId);
    assert.equal(Number(ing.abv), 0, `strict mode suggested ${ing.name}`);
  }
  const withAng = byName('Virgin Mojito');
  withAng.lines.push({ ingredientId: 'bitters_aromatic', amount: 2, unit: 'dash' });
  const relaxed = B.analyze(withAng, inv);
  assert.ok(relaxed.zeroProof && relaxed.notes.length === 1);
  const strict = B.analyze(withAng, inv, undefined, { strictZero: true });
  const ca = strict.flags.find((f) => f.id === 'contains_alcohol');
  assert.ok(ca); assert.match(ca.fixes[0].text, /non-alcoholic/);
});

test('fixes only use in-stock ingredients', () => {
  const stock = inv.map((i) => ({ ...i, inStock: i.id !== 'lemon_juice' && i.id !== 'lime_juice' }));
  const r = byName('Daiquiri'); r.lines[2].amount = 1.25;
  const f = B.analyze(r, stock).flags.find((x) => x.id === 'too_sweet');
  for (const fx of f.fixes) if (fx.patch.type === 'add') assert.ok(stock.find((i) => i.id === fx.patch.ingredientId).inStock, fx.text);
});

test('seed schema', () => {
  const cats = Object.keys(E.CATEGORIES);
  const ids = new Set();
  assert.ok(inv.length >= 60);
  for (const i of inv) {
    assert.ok(!ids.has(i.id), 'duplicate ' + i.id); ids.add(i.id);
    assert.ok(cats.includes(i.category), i.id);
    for (const k of ['abv', 'sugarGPer100ml', 'acidPct']) assert.equal(typeof i[k], 'number', i.id + k);
    for (const k of E.FLAVOR_KEYS) assert.ok(i.flavor[k] >= 0 && i.flavor[k] <= 5, i.id + k);
    assert.equal(i.estimated, true, i.id);
    assert.equal(typeof i.inStock, 'boolean');
    assert.ok(!('price' in i) && !('cost' in i), 'no prices in the seed');
  }
  for (const r of classics) for (const l of r.lines) assert.ok(ids.has(l.ingredientId), `${r.name}: ${l.ingredientId}`);
});

// Her bar holds a Massachusetts wine, malt and cordials license (M.G.L. c.138 s.12). A "liqueur or cordial"
// is a distilled-spirit product with at least 2.5% sugar by weight (s.1), so no straight spirits in stock.
test('in-stock spirits are cordials (her license)', () => {
  for (const i of seed.ingredients) {
    if (!i.inStock || !['spirit', 'liqueur'].includes(i.category)) continue;
    assert.ok(i.sugarGPer100ml >= 2.5, `${i.id}: a straight spirit (under 2.5 g sugar) can't be stocked under her license`);
  }
});

const D = await import(pathToFileURL(join(app, 'js', 'data.js')).href);

test('inventory import: normalise, clamp, merge by id', () => {
  const bad = D.normalizeIngredient({ name: '  House Falernum ', abv: 150, sugarGPer100ml: -3, category: 'nope', flavor: { sweet: 9, spice: '3' }, tags: ['carbonated', 'x'] }, new Set());
  assert.equal(bad.id, 'house_falernum');
  assert.equal(bad.name, 'House Falernum');
  assert.equal(bad.abv, 100);
  assert.equal(bad.sugarGPer100ml, 0);
  assert.equal(bad.category, 'other');
  assert.equal(bad.flavor.sweet, 5);
  assert.equal(bad.flavor.spice, 3);
  assert.deepEqual(bad.tags, ['carbonated']);
  assert.equal(D.normalizeIngredient({ abv: 40 }), null, 'no name, no item');
  const r = D.mergeIngredients(inv.slice(0, 3), [{ ...inv[0], abv: 47 }, { name: 'New thing' }, {}]);
  assert.equal(r.updated, 1); assert.equal(r.added, 1); assert.equal(r.skipped, 1);
  assert.equal(r.list.find((i) => i.id === inv[0].id).abv, 47);
  assert.equal(D.extractIngredients({ inventory: { ingredients: [1] } }).length, 1);
  assert.equal(D.newSeedItems(inv.slice(0, 5), inv).length, inv.length - 5);
  assert.equal(D.makeId('Lime juice', new Set(['lime_juice'])), 'lime_juice_2');
});

test('seed corrections reach unedited bottles only', () => {
  const ts = seed.ingredients.find((i) => i.id === 'triple_sec');
  const gin = seed.ingredients.find((i) => i.id === 'gin_cordial');
  const cola = seed.ingredients.find((i) => i.id === 'cola');
  const oldSeed = [ts, gin, cola];
  const base = D.seedBaseFor(oldSeed);
  // Her inventory: triple sec untouched but out of stock; gin she re-rated (flavor) and renamed;
  // cola she marked verified; plus one bottle of her own with no base.
  const mine = [
    { ...ts, inStock: false },
    { ...gin, name: 'Well gin', flavor: { ...gin.flavor, herbal: 5 } },
    { ...cola, verified: true },
    { id: 'house_falernum', name: 'House falernum', abv: 11, sugarGPer100ml: 30, acidPct: 1, flavor: {} }
  ];
  // Nothing changed in the seed: nothing to offer.
  assert.equal(D.seedUpdates(mine, oldSeed, base).length, 0);
  // Corrected seed: new ABV and brand on all three, new name on the gin.
  const fixed = oldSeed.map((i) => ({ ...i, abv: 40, brand: 'Label Co', name: i.name + ' (fixed)', notes: 'Checked.' }));
  const ups = D.seedUpdates(mine, fixed, base);
  assert.deepEqual(ups.map((u) => u.id), ['triple_sec', 'gin_cordial'], 'verified cola and her own item are skipped');
  const t = ups[0].item, g = ups[1].item;
  assert.equal(t.abv, 40); assert.equal(t.brand, 'Label Co'); assert.equal(t.inStock, false, 'stock is hers');
  assert.equal(g.abv, 40); assert.equal(g.name, 'Well gin', 'her rename is kept');
  assert.equal(g.flavor.herbal, 5, 'her flavor edit is kept');
  assert.ok(!ups[1].changes.some((c) => c.field === 'name' || c.field === 'flavor'));
  assert.match(D.describeUpdate(ups[0]), /ABV 25% → 40%/);
  // Applying: list updated, base moves to the new seed, so nothing is offered again.
  const r = D.applySeedUpdates(mine, ups, fixed, base);
  assert.equal(r.list.find((i) => i.id === 'triple_sec').abv, 40);
  assert.equal(r.list.find((i) => i.id === 'house_falernum').name, 'House falernum');
  assert.equal(D.seedUpdates(r.list, fixed, r.base).length, 0);
  // No base at all (saved before this existed): nothing offered.
  assert.equal(D.seedUpdates(mine, fixed, {}).length, 0);
  // Number formatting differences ("40" vs 40) are not edits.
  assert.equal(D.seedUpdates([{ ...ts, abv: String(ts.abv) }], [{ ...ts, abv: 30 }], D.seedBaseFor([ts])).length, 1);
});

test('batch plan: Negroni to a 1 L bottle, no water', () => {
  const r = byName('Negroni');
  r.batch = { enabled: true, mode: 'volume', volumeMl: 1000 };
  const p = E.batchPlan(r, inv);
  assert.equal(p.servings, 11);
  near(p.totalMl, 1000, 1e-6);
  assert.equal(p.lines.length, 3);
  near(p.pourMl, 3 * E.ML_PER_OZ, 1e-6);
  assert.equal(p.atService.length, 0);
  assert.equal(p.warnings.length, 0);
  // Undiluted batch served the same way: same numbers as made to order.
  const plain = E.computeDrink(byName('Negroni'), inv);
  near(p.result.abvPct, plain.abvPct, 1e-9);
  assert.deepEqual(E.serviceSteps(p, r, 'oz').slice(0, 2), ['Pour 3 oz batch', 'Stir with ice, strain over a fresh large cube']);
});

test('batch plan: pre-dilution adds water and lowers ABV', () => {
  const r = byName('Negroni');
  r.batch = { enabled: true, mode: 'volume', volumeMl: 1000, preDilute: 0.2 };
  const p = E.batchPlan(r, inv);
  assert.equal(p.servings, 9);
  near(p.waterMl, 1000 / 6, 1e-6);
  const plain = E.computeDrink(byName('Negroni'), inv);
  assert.ok(p.result.abvPct < plain.abvPct);
  near(p.result.preWaterMl, 3 * E.ML_PER_OZ * 0.2, 1e-6);
  assert.ok(p.result.waterMl > plain.waterMl);
});

test('batch plan: Margarita keeps lime at service; servings mode', () => {
  const r = byName('Margarita');
  r.batch = { enabled: true, mode: 'servings', servings: 20 };
  const p = E.batchPlan(r, inv);
  assert.equal(p.servings, 20);
  assert.deepEqual(p.atService.map((x) => x.ingredientId), ['lime_juice']);
  near(p.pourMl, 3 * E.ML_PER_OZ, 1e-6);
  near(p.totalMl, 60 * E.ML_PER_OZ, 1e-6);
  const steps = E.serviceSteps(p, r, 'oz');
  assert.equal(steps[0], 'Pour 3 oz batch');
  assert.match(steps[1], /^Add 1 oz lime juice/);
  assert.match(steps[2], /^Shake with ice, strain/);
  // Forcing lime into the batch warns.
  r.lines.find((l) => l.ingredientId === 'lime_juice').atService = false;
  assert.ok(E.batchPlan(r, inv).warnings.some((w) => /juice/i.test(w)));
});

test('batch plan: highball tops at service; formatting rounds for measuring', () => {
  const r = byName('Moscow Mule');
  r.batch = { enabled: true };
  const p = E.batchPlan(r, inv);
  assert.ok(p.atService.some((x) => x.top));
  const steps = E.serviceSteps(p, r, 'oz');
  assert.match(steps[steps.length - (r.garnish ? 2 : 1)], /^Top with ginger beer/);
  assert.equal(E.formatBatchVolume(33 * E.ML_PER_OZ + 3, 'oz'), '33 oz');
  assert.equal(E.formatBatchVolume(343, 'ml'), '345 ml');
  assert.equal(E.formatBatchVolume(47.4, 'ml'), '47 ml');
  assert.equal(E.batchSettings({ batch: { volumeMl: -5, servings: 'x', preDilute: 3 } }).preDilute, 1);
});

const S = await import(pathToFileURL(join(app, 'js', 'share.js')).href);

test('share link round-trip keeps the numbers and drops nothing personal', () => {
  const r = byName('Paper Plane');
  r.notes = 'Équipe test ✓';
  const hash = S.encodeHash(r, inv);
  assert.match(hash, /^r=[A-Za-z0-9_-]+$/);
  const back = S.decodeHash('#' + hash);
  assert.equal(back.name, 'Paper Plane');
  assert.equal(back.notes, 'Équipe test ✓');
  assert.equal(back.lines.length, 4);
  // Someone with an empty inventory still gets the same numbers from the snapshots.
  const here = E.computeDrink(r, inv), there = E.computeDrink(back, []);
  near(there.abvPct, here.abvPct, 1e-9);
  near(there.sugarPer100, here.sugarPer100, 1e-9);
  const json = JSON.stringify(S.packRecipe(r, inv));
  assert.ok(!/price|cost|bottle/i.test(json));
  assert.throws(() => S.decodeHash('#r=@@@'));
  assert.throws(() => S.unpackRecipe({ app: 'other' }));
  const evil = S.unpackRecipe({ app: 'cocktail-lab', kind: 'recipe', recipe: { name: 'x', method: 'explode', lines: [{ ingredientId: '../x', amount: 1 }, { ingredientId: 'vodka', amount: -1 }, { ingredientId: 'vodka', amount: 2, unit: 'gallon' }] } });
  assert.equal(evil.method, 'shake');
  assert.equal(evil.lines.length, 1);
  assert.equal(evil.lines[0].unit, 'oz');
  assert.equal(back.batch, undefined);
});

test('share link carries batch settings and at-service choices', () => {
  const r = byName('Margarita');
  r.batch = { enabled: true, mode: 'volume', volumeMl: 1750, preDilute: 0.1 };
  r.lines[0].atService = true;
  const back = S.decodeHash('#' + S.encodeHash(r, inv));
  assert.deepEqual(back.batch, E.batchSettings(r));
  assert.equal(back.lines[0].atService, true);
  assert.equal(back.lines[1].atService, undefined);
});

test('service worker precaches every app file that exists', async () => {
  const { readdirSync, existsSync } = await import('node:fs');
  const sw = readFileSync(join(app, 'sw.js'), 'utf8');
  const shell = [...sw.match(/const SHELL = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  for (const f of shell) if (f !== './') assert.ok(existsSync(join(app, f)), 'sw.js lists a missing file: ' + f);
  for (const f of readdirSync(join(app, 'js'))) assert.ok(shell.includes('js/' + f), 'sw.js does not cache js/' + f);
  for (const f of readdirSync(join(app, 'data'))) assert.ok(shell.includes('data/' + f), 'sw.js does not cache data/' + f);
});

const O = await import(pathToFileURL(join(app, 'js', 'order.js')).href);

test('order: stock entries are cleaned', () => {
  assert.deepEqual(O.cleanEntry({ onHand: '1.26', par: '3', sizeMl: '1000' }), { onHand: 1.3, par: 3, sizeMl: 1000 });
  assert.deepEqual(O.cleanEntry({ onHand: -2, par: 0 }), { onHand: 0 }, 'negative on hand is 0; par 0 = not tracked');
  assert.deepEqual(O.cleanEntry({ onHand: '' }), {}, 'blank = not counted');
  const s = O.cleanStock({ items: { triple_sec: { par: 2 }, 'Bad Id!': { par: 1 }, cola: {} }, countedAt: 5 });
  assert.deepEqual(s, { items: { triple_sec: { par: 2 } }, countedAt: null });
  assert.deepEqual(O.cleanStock(null), { items: {}, countedAt: null });
});

test('order: restock to par rounds up to whole bottles', () => {
  const stock = { items: {
    triple_sec: { onHand: 0.4, par: 2 },          // 1.6 short -> 2
    midori: { onHand: 1, par: 1 },                 // at par -> nothing
    cola: { par: 6, sizeMl: 355 },                 // not counted -> counts as 0 -> 6
    aperol: { onHand: 3 },                         // no par -> not tracked
    fireball: { onHand: 1.9, par: 2.5 }            // 0.6 short -> 1
  } };
  const lines = O.parOrder(seed.ingredients, stock);
  const by = Object.fromEntries(lines.map((l) => [l.id, l]));
  assert.deepEqual(lines.map((l) => l.id).sort(), ['cola', 'fireball', 'triple_sec']);
  assert.equal(by.triple_sec.order, 2);
  assert.equal(by.fireball.order, 1);
  assert.equal(by.cola.order, 6); assert.equal(by.cola.counted, false); assert.equal(by.cola.sizeMl, 355);
  // Sorted by shelf: liqueurs before mixers.
  assert.ok(lines.findIndex((l) => l.id === 'cola') > lines.findIndex((l) => l.id === 'triple_sec'));
  const text = O.orderText('Order', lines);
  assert.match(text, /- 2 × Triple sec, 750 ml/);
  assert.match(text, /- 6 × Coke \(Coca-Cola\), 12 oz can/);
  assert.equal(O.orderText('Order', []), 'Order\nNothing to order.');
});

test('order: event usage from a menu and drink counts', () => {
  const marg = byName('Margarita'), mule = byName('Moscow Mule');
  assert.deepEqual(O.splitDrinks([marg.id, mule.id], 41), { [marg.id]: 21, [mule.id]: 20 });
  const counts = { [marg.id]: 20, [mule.id]: 10 };
  const ml = O.eventUsage([marg, mule], counts, inv);
  near(ml.tequila_blanco, 20 * 2 * E.ML_PER_OZ, 1e-6);
  near(ml.lime_juice, (20 * 1 + 10 * 0.5) * E.ML_PER_OZ, 1e-6, 'shared ingredient adds up');
  near(ml.ginger_beer, 10 * 4 * E.ML_PER_OZ, 1e-6, 'tops count');
  assert.equal(O.eventUsage([{ id: 'w', lines: [{ ingredientId: 'water', amount: 2, unit: 'oz' }] }], { w: 5 }, inv).water, undefined, 'tap water is never ordered');
  // 20 margaritas use 40 oz tequila = 1183 ml = 1.58 bottles of 750 -> order 2 with none on hand, 1 with 1 on hand.
  const lines = O.eventOrder(ml, seed.ingredients, { items: { tequila_blanco: { onHand: 1, par: 2 }, triple_sec: { onHand: 2 } } });
  const by = Object.fromEntries(lines.map((l) => [l.id, l]));
  near(by.tequila_blanco.need, 1183 / 750, 0.01);
  assert.equal(by.tequila_blanco.order, 1);
  assert.equal(by.triple_sec.order, 0, '15 oz from 2 bottles on hand');
  assert.equal(by.tequila_blanco.inStock, false, 'straight tequila is not on her shelf');
  // Keep par: also restock to par 2 afterwards -> 1.58 + 2 - 1 = 2.58 -> 3.
  const kp = O.eventOrder(ml, seed.ingredients, { items: { tequila_blanco: { onHand: 1, par: 2 } } }, { keepPar: true });
  assert.equal(kp.find((l) => l.id === 'tequila_blanco').order, 3);
  // Exactly enough does not round up an extra bottle.
  const exact = O.eventOrder({ midori: 1500 }, seed.ingredients, { items: { midori: { onHand: 0 } } });
  assert.equal(exact[0].order, 2);
});

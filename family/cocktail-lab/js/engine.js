/* Cocktail Lab engine: pure math, no DOM. Runs in the browser and in Node (tests).
 *
 * Everything here is an ESTIMATE. Ingredient values are typical for a style, and
 * dilution depends on ice, technique and time. The numbers are for comparing
 * versions of a drink, not for lab-grade labelling.
 *
 * Conventions
 *   - Volumes are in ml internally. Amounts in a recipe line carry their own unit.
 *   - abv is % by volume. sugarGPer100ml is grams of sugar per 100 ml.
 *   - acidPct is citric-acid-equivalent % weight/volume (grams per 100 ml).
 *   - Flavor vectors are 0-5 on each of FLAVOR_KEYS.
 */

export const ML_PER_OZ = 29.5735;
export const ETHANOL_DENSITY = 0.789;   // g/ml
export const US_STD_DRINK_G = 14;       // grams of ethanol in one US standard drink
export const KCAL_PER_G_ETHANOL = 7;
export const KCAL_PER_G_SUGAR = 4;
export const ZERO_PROOF_MAX_ABV = 0.5;  // % ABV; below this a drink is "zero-proof"

export const FLAVOR_KEYS = ['sweet', 'sour', 'bitter', 'boozy', 'herbal', 'fruity', 'citrus', 'spice', 'smoky', 'floral', 'rich'];

export const CATEGORIES = {
  spirit: 'Spirit', liqueur: 'Liqueur', cordial: 'Cordial / shrub', vermouth_fortified: 'Vermouth / fortified',
  bitters: 'Bitters', syrup: 'Syrup', juice: 'Juice', mixer: 'Mixer', dairy_egg: 'Dairy / egg',
  na_spirit: 'NA spirit', other: 'Other'
};

/* Units. "top" is "top to fill": the amount is your estimate of how much the top-off adds, in oz. */
export const UNITS = {
  oz:       { label: 'oz',        ml: ML_PER_OZ },
  ml:       { label: 'ml',        ml: 1 },
  dash:     { label: 'dash',      ml: 0.6 },
  barspoon: { label: 'bar spoon', ml: 5 },
  drop:     { label: 'drop',      ml: 0.05 },
  top:      { label: 'top (est. oz)', ml: ML_PER_OZ }
};

export function toMl(amount, unit) {
  const u = UNITS[unit];
  const n = Number(amount);
  if (!u || !isFinite(n) || n < 0) return 0;
  return n * u.ml;
}

export function fromMl(ml, unit) {
  const u = UNITS[unit];
  return u ? ml / u.ml : ml;
}

/* Methods. `dilution` is added water as a fraction of the pre-dilution volume.
 * Defaults sit in the ranges commonly cited in bar manuals (about 20-30% for shaken
 * and stirred, less for built, more for blended). They are editable in the app.
 * Measured data (e.g. Dave Arnold, Liquid Intelligence) often runs higher for hard
 * shakes and long stirs, so treat these as a starting point. */
export const METHODS = {
  shake:      { label: 'Shake' },
  dry_shake:  { label: 'Dry shake, then shake' },
  stir:       { label: 'Stir' },
  build:      { label: 'Build over ice' },
  blend:      { label: 'Blend' },
  throw:      { label: 'Throw' },
  none:       { label: 'No ice' }
};
export const ICE = {
  large:    { label: 'Large cube' },
  standard: { label: 'Standard cube' },
  crushed:  { label: 'Crushed' }
};
export const SERVES = { up: 'Up', rocks: 'Rocks', tall: 'Tall' };

export const DEFAULT_ASSUMPTIONS = Object.freeze({
  dilution: Object.freeze({ shake: 0.25, dry_shake: 0.27, stir: 0.22, build: 0.12, blend: 0.45, throw: 0.20, none: 0 }),
  // Multiplier on the method's dilution. Large cubes melt slower (less surface), crushed faster.
  iceFactor: Object.freeze({ large: 0.8, standard: 1.0, crushed: 1.3 })
});

export function mergeAssumptions(a) {
  a = a || {};
  return {
    dilution: Object.assign({}, DEFAULT_ASSUMPTIONS.dilution, a.dilution || {}),
    iceFactor: Object.assign({}, DEFAULT_ASSUMPTIONS.iceFactor, a.iceFactor || {})
  };
}

/* Dilution fraction for a method and ice type. */
export function dilutionFor(method, ice, assumptions) {
  const a = mergeAssumptions(assumptions);
  if (!method || method === 'none') return 0;
  const base = Number(a.dilution[method]);
  const factor = Number(a.iceFactor[ice || 'standard']);
  const d = (isFinite(base) ? base : 0) * (isFinite(factor) ? factor : 1);
  return Math.max(0, Math.min(d, 3));
}

/* Build a lookup from an inventory array (or pass a Map / object through). */
export function indexInventory(inv) {
  if (!inv) return new Map();
  if (inv instanceof Map) return inv;
  if (Array.isArray(inv)) return new Map(inv.map((i) => [i.id, i]));
  if (Array.isArray(inv.ingredients)) return indexInventory(inv.ingredients);
  return new Map(Object.entries(inv));
}

function zeroFlavor() { const f = {}; FLAVOR_KEYS.forEach((k) => (f[k] = 0)); return f; }

function num(x, d = 0) { const n = Number(x); return isFinite(n) ? n : d; }

function hasTag(ing, tag) { return Array.isArray(ing && ing.tags) && ing.tags.includes(tag); }
export { hasTag };

/* Main calculation.
 * recipe: { lines: [{ ingredientId, amount, unit, snapshot? }], method, ice }
 * A line may carry `snapshot` (a full ingredient object) for shared recipes whose
 * ingredient is not in this inventory. */
export function computeDrink(recipe, inventory, assumptions) {
  const inv = indexInventory(inventory);
  const lines = [];
  const missing = [];
  let preVolumeMl = 0, ethanolMl = 0, sugarG = 0, acidG = 0;
  let flavorWeight = 0, flavorLoad = 0, carbonatedMl = 0;
  const flavorSum = zeroFlavor();
  let traceAlcohol = false;

  for (const line of (recipe && recipe.lines) || []) {
    const ing = inv.get(line.ingredientId) || line.snapshot || null;
    const ml = toMl(line.amount, line.unit || 'oz');
    if (!ing) { missing.push(line.ingredientId); lines.push({ line, ing: null, ml, ethanolMl: 0, sugarG: 0, acidG: 0 }); continue; }
    const abv = num(ing.abv);
    const e = ml * abv / 100;
    const s = ml * num(ing.sugarGPer100ml) / 100;
    const a = ml * num(ing.acidPct) / 100;
    preVolumeMl += ml; ethanolMl += e; sugarG += s; acidG += a;
    if (abv > 0 && ml > 0) traceAlcohol = true;
    if (hasTag(ing, 'carbonated')) carbonatedMl += ml;
    // Flavor: volume-weighted blend. `intensity` (default 1) lets concentrated
    // ingredients like bitters count for more than their volume. HEURISTIC.
    const w = ml * num(ing.intensity, 1);
    const fl = ing.flavor || {};
    let fsum = 0;
    for (const k of FLAVOR_KEYS) { const v = num(fl[k]); flavorSum[k] += w * v; fsum += v; }
    flavorWeight += w;
    flavorLoad += w * fsum;
    lines.push({ line, ing, ml, ethanolMl: e, sugarG: s, acidG: a });
  }

  // Water. A pre-diluted batch carries water in the bottle (preWaterMl, per serve);
  // service (shake, stir, build) then dilutes the whole pour as usual.
  const bs = batchSettings(recipe);
  let batchedMl = 0;
  if (bs.enabled && bs.preDilute > 0) for (const l of lines) if (!isAtService(l.line, l.ing)) batchedMl += l.ml;
  const preWaterMl = batchedMl * bs.preDilute;
  const serviceDilution = preVolumeMl > 0 ? dilutionFor(recipe.method, recipe.ice, assumptions) : 0;
  const waterMl = preWaterMl + (preVolumeMl + preWaterMl) * serviceDilution;
  const dilution = preVolumeMl > 0 ? waterMl / preVolumeMl : 0;
  const finalVolumeMl = preVolumeMl + waterMl;
  const flavor = zeroFlavor();
  if (flavorWeight > 0) for (const k of FLAVOR_KEYS) flavor[k] = flavorSum[k] / flavorWeight;

  const abvPct = finalVolumeMl > 0 ? (ethanolMl / finalVolumeMl) * 100 : 0;
  const preAbvPct = preVolumeMl > 0 ? (ethanolMl / preVolumeMl) * 100 : 0;
  const ethanolG = ethanolMl * ETHANOL_DENSITY;

  return {
    lines, missing,
    preVolumeMl, dilution, waterMl, finalVolumeMl, preWaterMl, serviceDilution,
    ethanolMl, ethanolG, abvPct, preAbvPct,
    stdDrinks: ethanolG / US_STD_DRINK_G,
    sugarG, sugarPer100: finalVolumeMl > 0 ? (sugarG / finalVolumeMl) * 100 : 0,
    acidG, acidPct: finalVolumeMl > 0 ? (acidG / finalVolumeMl) * 100 : 0,
    kcal: ethanolG * KCAL_PER_G_ETHANOL + sugarG * KCAL_PER_G_SUGAR,
    flavor,
    // Flavor concentration: total flavor points per ml of finished drink (after water).
    // Used instead of ABV to judge "watery" in zero-proof drinks. HEURISTIC.
    concentration: finalVolumeMl > 0 ? flavorLoad / finalVolumeMl : 0,
    carbonatedShare: preVolumeMl > 0 ? carbonatedMl / preVolumeMl : 0,
    zeroProof: preVolumeMl > 0 && abvPct < ZERO_PROOF_MAX_ABV,
    traceAlcohol
  };
}

/* Batch: N servings. Ingredient amounts scale; water is the dilution you'd add to a
 * pre-batched bottle (stirred/built drinks). Shaken drinks are usually batched without
 * water and shaken to order, so `waterMl` is still given but flagged. */
export function batch(recipe, servings, inventory, assumptions) {
  const n = Math.max(1, Math.floor(num(servings, 1)));
  const r = computeDrink(recipe, inventory, assumptions);
  const shaken = ['shake', 'dry_shake', 'blend', 'throw'].includes(recipe.method);
  return {
    servings: n,
    lines: r.lines.map((l) => ({ ingredientId: l.line.ingredientId, name: l.ing ? l.ing.name : l.line.ingredientId, ml: l.ml * n, unit: l.line.unit })),
    waterMl: r.waterMl * n,
    totalMl: r.finalVolumeMl * n,
    preVolumeMl: r.preVolumeMl * n,
    shaken
  };
}

/* ---------- Batched service ----------
 * A recipe can be marked batched: some lines go in a pre-made batch (bottle, quart,
 * cambro), the rest are added when the drink is made (juice, egg, tops by default).
 *   recipe.batch = { enabled, mode: 'volume' | 'servings', volumeMl, servings, preDilute }
 *   line.atService = true | false   (missing = use defaultAtService)
 * preDilute is water added to the batch as a fraction of the batched ingredients
 * (0 = no water in the batch; all dilution happens at service). */
export const CONTAINERS = [
  { id: '750', label: '750 ml bottle', ml: 750 },
  { id: '1000', label: '1 L bottle', ml: 1000 },
  { id: '1750', label: '1.75 L bottle', ml: 1750 },
  { id: 'quart', label: 'Quart (32 oz)', ml: 946.35 },
  { id: 'half_gallon', label: 'Half gallon', ml: 1892.7 },
  { id: 'gallon', label: 'Gallon', ml: 3785.41 }
];
export const BATCH_DEFAULTS = Object.freeze({ enabled: false, mode: 'volume', volumeMl: 1000, servings: 10, preDilute: 0 });

/* Clean batch settings for a recipe (always returns a full object). */
export function batchSettings(recipe) {
  const b = (recipe && recipe.batch) || {};
  return {
    enabled: b.enabled === true,
    mode: b.mode === 'servings' ? 'servings' : 'volume',
    volumeMl: Math.min(100000, Math.max(50, num(b.volumeMl, BATCH_DEFAULTS.volumeMl))),
    servings: Math.min(2000, Math.max(1, Math.floor(num(b.servings, BATCH_DEFAULTS.servings)))),
    preDilute: Math.min(1, Math.max(0, num(b.preDilute, 0)))
  };
}

/* Which lines are usually added when the drink is made rather than batched:
 * fresh juice (goes dull), dairy and egg (food safety, texture), and anything
 * carbonated or poured as a top (goes flat). */
export function defaultAtService(ing, line) {
  if (line && line.unit === 'top') return true;
  if (!ing) return false;
  if (hasTag(ing, 'carbonated')) return true;
  return ing.category === 'juice' || ing.category === 'dairy_egg' || ing.category === 'mixer';
}
export function isAtService(line, ing) {
  return typeof (line && line.atService) === 'boolean' ? line.atService : defaultAtService(ing, line);
}

/* The batch plan: what goes in the container, how much to pour per drink, and
 * what to add at service. Batch amounts fill the container exactly in 'volume'
 * mode (servings = whole drinks it yields). */
export function batchPlan(recipe, inventory, assumptions) {
  const bs = batchSettings(recipe);
  const r = computeDrink(recipe, inventory, assumptions);
  const name = (l) => (l.ing ? l.ing.name : l.line.ingredientId);
  const inBatch = r.lines.filter((l) => l.ml > 0 && !isAtService(l.line, l.ing));
  const atService = r.lines.filter((l) => l.ml > 0 && isAtService(l.line, l.ing));
  const batchedMl = inBatch.reduce((s, l) => s + l.ml, 0);
  const waterPerServe = batchedMl * bs.preDilute;
  const pourMl = batchedMl + waterPerServe;
  let scale = 0;
  if (pourMl > 0) scale = bs.mode === 'volume' ? bs.volumeMl / pourMl : bs.servings;
  const servings = bs.mode === 'volume' ? Math.floor(scale + 1e-9) : bs.servings;

  const warnings = [];
  for (const l of inBatch) {
    if (!l.ing) continue;
    if (l.ing.category === 'juice') warnings.push(`${name(l)} is in the batch. Fresh juice goes dull within hours; batch it the same day or add it at service.`);
    else if (l.ing.category === 'dairy_egg') warnings.push(`${name(l)} is in the batch. Keep dairy and egg out of a held batch; add at service.`);
    else if (hasTag(l.ing, 'carbonated') || l.line.unit === 'top') warnings.push(`${name(l)} is in the batch. Carbonation goes flat in a batch; top at service.`);
  }
  if (pourMl > 0 && bs.preDilute > 0 && ['shake', 'dry_shake', 'blend', 'throw'].includes(recipe.method)) {
    warnings.push('This batch has water in it and is also shaken, so it gets diluted twice. Pre-diluted batches are usually stirred or poured over ice.');
  }
  if (!inBatch.length && atService.length) warnings.push('Every line is set to "at service", so there is nothing to batch.');

  return {
    settings: bs,
    servings,
    exactServings: scale,
    pourMl,                       // batch poured per drink (includes any batch water)
    batchedMlPerServe: batchedMl,
    waterPerServeMl: waterPerServe,
    lines: inBatch.map((l) => ({ ingredientId: l.line.ingredientId, name: name(l), ml: l.ml * scale, unit: l.line.unit })),
    waterMl: waterPerServe * scale,
    totalMl: pourMl * scale,
    leftoverMl: bs.mode === 'volume' ? Math.max(0, bs.volumeMl - servings * pourMl) : 0,
    atService: atService.map((l) => ({ ingredientId: l.line.ingredientId, name: name(l), ml: l.ml, amount: l.line.amount, unit: l.line.unit, top: l.line.unit === 'top' || hasTag(l.ing, 'carbonated') })),
    warnings,
    result: r
  };
}

/* Round a batch volume for measuring: oz to the nearest ¼, ml to 5 (1 under 100). */
export function formatBatchVolume(ml, pref) {
  if (pref === 'ml') return `${ml < 100 ? Math.round(ml) : Math.round(ml / 5) * 5} ml`;
  return formatAmount(Math.round((ml / ML_PER_OZ) * 4) / 4, 'oz');
}

/* A batch line for a prep sheet: dashes, drops and spoons as a count plus ml;
 * oz and ml lines as a measurable volume. */
export function formatBatchLine(ml, unit, pref) {
  if (unit === 'dash' || unit === 'drop' || unit === 'barspoon') return `${formatAmount(Math.round(fromMl(ml, unit)), unit)} (${formatBatchVolume(ml, 'ml')})`;
  return formatBatchVolume(ml, pref) + (pref === 'ml' ? '' : ` (${formatBatchVolume(ml, 'ml')})`);
}

/* Per-drink service steps as plain sentences, in the order you'd make it. */
export function serviceSteps(plan, recipe, pref) {
  const steps = [];
  const ice = { large: 'a fresh large cube', crushed: 'crushed ice' }[recipe.ice] || 'fresh ice';
  if (plan.pourMl > 0) {
    const pour = pref === 'ml' ? `${Math.round(plan.pourMl)} ml` : formatAmount(Math.round((plan.pourMl / ML_PER_OZ) * 8) / 8, 'oz');
    steps.push(`Pour ${pour} batch`);
  }
  const amt = (s) => (s.unit === 'oz' && pref === 'ml' ? `${Math.round(s.ml)} ml` : formatAmount(s.amount, s.unit));
  for (const s of plan.atService.filter((x) => !x.top)) steps.push(`Add ${amt(s)} ${s.name.toLowerCase()}`);
  const into = { up: 'into a chilled glass', rocks: `over ${ice}`, tall: `into a tall glass over ${ice}` }[recipe.serve] || '';
  switch (recipe.method) {
    case 'shake': steps.push(`Shake with ice, strain ${into}`.trim()); break;
    case 'dry_shake': steps.push(`Dry shake, shake with ice, strain ${into}`.trim()); break;
    case 'stir': steps.push(`Stir with ice, strain ${into}`.trim()); break;
    case 'blend': steps.push('Blend with ice'); break;
    case 'throw': steps.push(`Throw, strain ${into}`.trim()); break;
    case 'build': steps.push(`Build over ${ice}`); break;
    default: steps.push(recipe.serve === 'up' ? 'Serve in a chilled glass, no ice' : 'Serve'); break;
  }
  for (const s of plan.atService.filter((x) => x.top)) {
    steps.push(s.unit === 'top' ? `Top with ${s.name.toLowerCase()} (about ${formatAmount(s.amount, 'oz')})` : `Top with ${amt(s)} ${s.name.toLowerCase()}`);
  }
  if (recipe.garnish) steps.push(`Garnish: ${recipe.garnish}`);
  return steps;
}

/* Pour cost from locally entered prices: costs = { [ingredientId]: { bottleMl, price } }. */
export function pourCost(recipe, costs) {
  let total = 0, known = 0, unknown = 0;
  for (const line of (recipe && recipe.lines) || []) {
    const c = costs && costs[line.ingredientId];
    const ml = toMl(line.amount, line.unit || 'oz');
    if (c && num(c.bottleMl) > 0 && num(c.price) >= 0) { total += (ml / num(c.bottleMl)) * num(c.price); known++; }
    else if (ml > 0) unknown++;
  }
  return { total, known, unknown };
}

/* Format an amount for a spec. oz uses bar fractions (quarters and eighths). */
const FRACTIONS = [[0, ''], [0.125, '⅛'], [0.25, '¼'], [0.375, '⅜'], [0.5, '½'], [0.625, '⅝'], [0.75, '¾'], [0.875, '⅞'], [1, '']];
export function formatAmount(amount, unit) {
  const n = num(amount);
  const u = UNITS[unit] ? unit : 'oz';
  if (u === 'oz' || u === 'top') {
    let whole = Math.floor(n), frac = n - whole;
    let best = FRACTIONS[0];
    for (const f of FRACTIONS) if (Math.abs(f[0] - frac) < Math.abs(best[0] - frac)) best = f;
    if (Math.abs(best[0] - frac) > 0.03) return `${round(n, 2)} oz${u === 'top' ? ' (top)' : ''}`;
    if (best[0] === 1) { whole += 1; best = FRACTIONS[0]; }
    const s = (whole ? String(whole) : '') + best[1] || '0';
    return u === 'top' ? `top (~${s} oz)` : `${s} oz`;
  }
  if (u === 'ml') return `${round(n, 0)} ml`;
  if (u === 'dash') return `${round(n, 1)} ${n === 1 ? 'dash' : 'dashes'}`;
  if (u === 'barspoon') return `${round(n, 1)} bar ${n === 1 ? 'spoon' : 'spoons'}`;
  if (u === 'drop') return `${round(n, 0)} ${n === 1 ? 'drop' : 'drops'}`;
  return `${n} ${u}`;
}

export function round(n, d) { const p = Math.pow(10, d); return Math.round(num(n) * p) / p; }

/* Format a volume in ml as the user's preferred unit ('oz' or 'ml'). */
export function formatVolume(ml, pref) {
  return pref === 'ml' ? `${round(ml, 0)} ml` : `${round(ml / ML_PER_OZ, 2)} oz`;
}

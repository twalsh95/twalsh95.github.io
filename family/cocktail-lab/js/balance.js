/* Cocktail Lab balance rules: pure logic, no DOM.
 *
 * How it works, in order:
 *   1. computeDrink() gives the numbers (engine.js).
 *   2. detectFamily() sorts the drink into zero_proof, highball, sour, spirit_forward or other.
 *   3. Each family has target BANDS. A metric outside its band raises a flag.
 *   4. For each flag we try candidate fixes (cut an ingredient, add an in-stock one, change ice),
 *      solve for the smallest practical amount that clears the flag without raising a new one,
 *      and keep up to 3.
 *
 * Bands were tuned so the bundled classics (data/classics.json) land in "balanced" with the
 * default dilution assumptions. They are deliberately generous: a flag means "outside where
 * the classics sit", not "wrong". All of this is a HEURISTIC to support a palate, not replace it.
 */
import { computeDrink, indexInventory, formatAmount, hasTag, ZERO_PROOF_MAX_ABV } from './engine.js';

export const FAMILY_LABELS = {
  zero_proof: 'Zero-proof', highball: 'Highball', sour: 'Sour', spirit_forward: 'Spirit-forward', other: 'Other'
};

/* Target bands per family. [min, max]; null means "not checked".
 *   abv      final ABV % after dilution (too boozy above, too watery below)
 *   sugar    g sugar per 100 ml of finished drink
 *   acid     citric-equivalent % of finished drink
 *   ratio    sugar g/100ml divided by acid %: the sweet-to-sour balance in sours.
 *            Calibration: Margarita 5.4 (tart), Paper Plane 6.9, Daiquiri 8.0, Gimlet 10.5,
 *            Last Word 10.3, Whiskey Sour 10.7.
 *   bitterMax  ceiling on the blended bitter score (0-5). Negroni sits at about 2.7.
 *   structure  zero-proof only: minimum "backbone" score (see structureScore).
 *   concentration  zero-proof only: minimum flavor points per ml (replaces "too watery").
 */
export const BANDS = {
  sour:           { abv: [12, 28], sugar: [5.5, 13.5], acid: [0.6, 1.45], ratio: [4.5, 14], bitterMax: 3.0 },
  spirit_forward: { abv: [20, 37], sugar: [0, 13],    acid: [0, 0.5],    ratio: null,      bitterMax: 3.3 },
  highball:       { abv: [4, 14],  sugar: [2, 11],    acid: [0, 1.0],    ratio: null,      bitterMax: 3.0 },
  other:          { abv: [8, 32],  sugar: [2, 14],    acid: [0, 1.5],    ratio: null,      bitterMax: 3.3 },
  zero_proof:     { abv: null,     sugar: [3, 11],    acid: [0, 1.4],    ratio: null,      bitterMax: 3.3,
                    structure: 1.6, concentration: 2.0, cloyingRatio: 16 }
};

export const FLAG_LABELS = {
  too_sweet: 'Too sweet', too_sour: 'Too sour', too_bitter: 'Too bitter', too_boozy: 'Too boozy',
  too_watery: 'Too watery', cloying: 'Cloying', flat: 'Flat', thin: 'Thin / watery',
  contains_alcohol: 'Contains trace alcohol', missing: 'Missing ingredient'
};

/* "Structure" for zero-proof drinks: what stands in for alcohol's backbone.
 *   bitter + spice (blended 0-5 scores, tannic tea and coffee score as bitter)
 *   + half the smoky score
 *   + 1.5 x the share of the drink that is carbonated (bubbles add bite)
 *   + acidity %, capped at 1.2 (acid gives a drink edges)
 * Calibration: Virgin Mojito ~2.3, Shrub Spritz ~2.9, Zero-Proof Old Fashioned ~5. Sugar-water ~0. */
export function structureScore(d) {
  const f = d.flavor;
  return f.bitter + f.spice + 0.5 * f.smoky + 1.5 * d.carbonatedShare + Math.min(d.acidPct, 1.2);
}

/* Family detection from composition (pre-dilution shares by volume).
 *   zero_proof:      final ABV < 0.5%
 *   highball:        carbonated or mixer share >= 40% and some alcohol
 *   sour:            acid >= 0.35% of the pre-dilution mix (juice or cordial doing real work) and some sugar
 *   spirit_forward:  spirits, liqueurs, vermouth and bitters make up >= 80% of the volume
 *   other:           anything else (creamy, coffee, tropical with lots of juice, etc.) */
export function detectFamily(d) {
  if (d.zeroProof) return 'zero_proof';
  let mixer = 0, boozeParts = 0;
  for (const l of d.lines) {
    if (!l.ing) continue;
    if (l.ing.category === 'mixer' || hasTag(l.ing, 'carbonated')) mixer += l.ml;
    if (['spirit', 'liqueur', 'vermouth_fortified', 'bitters'].includes(l.ing.category)) boozeParts += l.ml;
  }
  const pre = d.preVolumeMl || 1;
  if (mixer / pre >= 0.4) return 'highball';
  const preAcid = (d.acidG / pre) * 100;
  if (preAcid >= 0.35 && d.sugarG > 0) return 'sour';
  if (boozeParts / pre >= 0.8) return 'spirit_forward';
  return 'other';
}

function metricsOf(d) {
  return {
    abv: d.abvPct, sugar: d.sugarPer100, acid: d.acidPct,
    ratio: d.acidPct > 0.05 ? d.sugarPer100 / d.acidPct : Infinity,
    bitter: d.flavor.bitter, structure: structureScore(d), concentration: d.concentration,
    dilution: d.dilution
  };
}

/* Which flags fire. `shrink` narrows each band by that fraction of its width on both sides,
 * so a fix has to land comfortably inside, not just on the edge. */
function flagIds(m, family, shrink = 0) {
  const b = BANDS[family];
  const lo = (r) => r[0] + (r[1] - r[0]) * shrink;
  const hi = (r) => r[1] - (r[1] - r[0]) * shrink;
  const out = [];
  if (family === 'zero_proof') {
    // Cloying: over the sugar ceiling, or sweet with nothing to cut it.
    if (m.sugar > hi(b.sugar) || (m.sugar > 6 && m.ratio > b.cloyingRatio && m.structure < 2.5 + shrink * 2)) out.push('cloying');
    if (m.acid > hi(b.acid)) out.push('too_sour');
    if (m.bitter > b.bitterMax * (1 - shrink / 2)) out.push('too_bitter');
    if (m.structure < b.structure * (1 + shrink)) out.push('flat');
    if (m.concentration < b.concentration * (1 + shrink)) out.push('thin');
    return out;
  }
  const ratioHigh = b.ratio && m.ratio > hi(b.ratio);
  const ratioLow = b.ratio && m.ratio < lo(b.ratio);
  if (m.sugar > hi(b.sugar) || ratioHigh) out.push('too_sweet');
  if (m.acid > hi(b.acid) || ratioLow) out.push('too_sour');
  if (m.bitter > b.bitterMax * (1 - shrink / 2)) out.push('too_bitter');
  if (m.abv > hi(b.abv)) out.push('too_boozy');
  if (m.abv < lo(b.abv)) out.push('too_watery');
  return out;
}

const FLAG_DETAIL = {
  too_sweet: (m, b) => `Sugar ${m.sugar.toFixed(1)} g/100 ml${b.ratio ? `, sweet:sour ratio ${fmtRatio(m.ratio)}` : ''} (target up to ${b.sugar[1]}${b.ratio ? ` and ratio ${b.ratio[0]}-${b.ratio[1]}` : ''}).`,
  too_sour: (m, b) => `Acidity ${m.acid.toFixed(2)}%${b.ratio ? `, sweet:sour ratio ${fmtRatio(m.ratio)}` : ''} (target up to ${b.acid[1]}%${b.ratio ? ` and ratio ${b.ratio[0]}-${b.ratio[1]}` : ''}).`,
  too_bitter: (m, b) => `Bitter score ${m.bitter.toFixed(1)} of 5 (target up to ${b.bitterMax}).`,
  too_boozy: (m, b) => `${m.abv.toFixed(1)}% ABV after dilution (target ${b.abv[0]}-${b.abv[1]}%).`,
  too_watery: (m, b) => `${m.abv.toFixed(1)}% ABV after dilution (target ${b.abv[0]}-${b.abv[1]}%).`,
  cloying: (m, b) => `Sugar ${m.sugar.toFixed(1)} g/100 ml with little acid or structure to carry it (target ${b.sugar[0]}-${b.sugar[1]}).`,
  flat: (m, b) => `Structure ${m.structure.toFixed(1)} (target ${b.structure}+). Without alcohol, bitterness, spice, tannin, acid or bubbles have to provide the backbone.`,
  thin: (m, b) => `Flavor concentration ${m.concentration.toFixed(1)} (target ${b.concentration}+). Too much water or mixer for the flavor in the glass.`
};
function fmtRatio(r) { return isFinite(r) ? r.toFixed(1) : 'n/a'; }

/* ---------- Fixes ---------- */

function clone(r) { return JSON.parse(JSON.stringify(r)); }

/* Apply a fix patch to a recipe and return a new recipe.
 *   { type: 'add', ingredientId, amount, unit }   add to a matching line or append one
 *   { type: 'set', index, amount }                 set a line's amount (0 removes it)
 *   { type: 'ice', ice }                           change ice
 *   { type: 'swap', index, ingredientId }          replace a line's ingredient */
export function applyFix(recipe, patch) {
  const r = clone(recipe);
  r.lines = r.lines || [];
  if (patch.type === 'add') {
    const ex = r.lines.find((l) => l.ingredientId === patch.ingredientId && (l.unit || 'oz') === patch.unit);
    if (ex) ex.amount = roundTo(Number(ex.amount) + patch.amount, 0.001);
    else r.lines.push({ ingredientId: patch.ingredientId, amount: patch.amount, unit: patch.unit });
  } else if (patch.type === 'set') {
    if (patch.amount <= 0) r.lines.splice(patch.index, 1);
    else r.lines[patch.index].amount = patch.amount;
  } else if (patch.type === 'ice') {
    r.ice = patch.ice;
  } else if (patch.type === 'swap') {
    r.lines[patch.index].ingredientId = patch.ingredientId;
    delete r.lines[patch.index].snapshot;
  }
  return r;
}

function roundTo(x, step) { return Math.round(x / step) * step; }

/* Practical step for each unit: what a bartender would actually measure. */
const STEP = { oz: 0.125, ml: 2.5, dash: 1, barspoon: 1, drop: 1, top: 0.5 };
/* Largest addition we will suggest, in the addition's unit. */
const MAX_ADD = { oz: 1.5, ml: 45, dash: 4, barspoon: 3, drop: 6, top: 3 };

/* Add-candidate amounts: steps from small to MAX_ADD. */
function addAmounts(unit) {
  const out = [];
  for (let x = STEP[unit]; x <= MAX_ADD[unit] + 1e-9; x += STEP[unit]) out.push(roundTo(x, 0.001));
  return out;
}
/* Reduce-candidate amounts for a line: from current down to one step (never to zero). */
function reduceAmounts(line) {
  const unit = line.unit || 'oz';
  const step = STEP[unit] || 0.125;
  const out = [];
  for (let x = Number(line.amount) - step; x >= step - 1e-9; x -= step) out.push(roundTo(x, 0.001));
  return out;
}

export function analyze(recipe, inventory, assumptions, opts = {}) {
  const inv = indexInventory(inventory);
  const strict = !!opts.strictZero;
  const pref = opts.pref === 'ml' ? 'ml' : 'oz';
  const d = computeDrink(recipe, inv, assumptions);
  const family = detectFamily(d);
  const bands = BANDS[family];
  const m = metricsOf(d);
  const empty = d.preVolumeMl <= 0;
  const notes = [];
  const flags = [];

  if (empty) return { family, familyLabel: FAMILY_LABELS[family], zeroProof: false, bands, metrics: m, flags, notes, balanced: false, empty: true, result: d };

  if (d.missing.length) flags.push({ id: 'missing', label: FLAG_LABELS.missing, detail: `Not in inventory: ${d.missing.join(', ')}. Its values are not counted.`, fixes: [] });

  const ids = flagIds(m, family);
  const ctx = { recipe, inv, assumptions, family, strict, pref, d };
  for (const id of ids) {
    flags.push({ id, label: FLAG_LABELS[id], detail: FLAG_DETAIL[id](m, bands), fixes: fixesFor(id, ctx) });
  }

  if (family === 'zero_proof') {
    const boozy = d.lines.filter((l) => l.ing && Number(l.ing.abv) > 0 && l.ml > 0);
    if (boozy.length) {
      const names = boozy.map((l) => l.ing.name).join(', ');
      if (strict) {
        flags.push({ id: 'contains_alcohol', label: FLAG_LABELS.contains_alcohol,
          detail: `Strictly 0.0% is on, and ${names} contain${boozy.length === 1 ? 's' : ''} alcohol.`, fixes: swapNaFixes(boozy, ctx) });
      } else {
        notes.push(`Under 0.5% ABV, but ${names} contain${boozy.length === 1 ? 's' : ''} some alcohol. Turn on "strictly 0.0%" for guests who avoid all alcohol.`);
      }
    }
  }

  return {
    family, familyLabel: FAMILY_LABELS[family], zeroProof: family === 'zero_proof', bands, metrics: m,
    flags, notes, balanced: flags.length === 0, empty: false, result: d
  };
}

/* Does this recipe clear `flagId` without adding a new flag? ctx.margin (0.1 on the first pass,
 * 0 on the fallback pass) makes a fix land comfortably inside the band when it can. */
function clears(recipe, flagId, ctx) {
  const d = computeDrink(recipe, ctx.inv, ctx.assumptions);
  const fam = detectFamily(d);
  if ((fam === 'zero_proof') !== (ctx.family === 'zero_proof')) return false;
  const m = metricsOf(d);
  if (flagIds(m, ctx.family, ctx.margin || 0).includes(flagId)) return false;
  const m0 = metricsOf(ctx.d);
  const before = new Set(flagIds(m0, ctx.family));
  if (!flagIds(m, ctx.family).every((f) => before.has(f) && f !== flagId)) return false;
  // Do no harm: a fix may not make any other existing problem noticeably worse
  // (small tolerances so a dash of something isn't ruled out by rounding-level changes).
  const worse = {
    too_sweet: m.sugar > m0.sugar + 0.2, cloying: m.sugar > m0.sugar + 0.2,
    too_sour: m.acid > m0.acid + 0.03, too_bitter: m.bitter > m0.bitter + 0.05,
    too_boozy: m.abv > m0.abv + 0.2, too_watery: m.abv < m0.abv - 0.2,
    flat: m.structure < m0.structure - 0.05, thin: m.concentration < m0.concentration - 0.05
  };
  for (const f of before) if (f !== flagId && worse[f]) return false;
  return true;
}

function inStock(ctx, pred) {
  const out = [];
  for (const ing of ctx.inv.values()) {
    if (!ing.inStock) continue;
    if (ctx.family === 'zero_proof' && Number(ing.abv) > 0 && (ctx.strict || Number(ing.abv) >= ZERO_PROOF_MAX_ABV * 2)) {
      // In zero-proof drinks only allow tiny-alcohol items (bitters) unless strict mode is on.
      if (ing.category !== 'bitters' || ctx.strict) continue;
    }
    if (pred(ing)) out.push(ing);
  }
  return out;
}

/* Prefer ingredients already in the recipe, then the rest in the given order. */
function preferInRecipe(cands, ctx) {
  const inRec = new Set((ctx.recipe.lines || []).map((l) => l.ingredientId));
  return cands.slice().sort((a, b) => (inRec.has(b.id) ? 1 : 0) - (inRec.has(a.id) ? 1 : 0));
}

function name(ing) { return ing ? ing.name : 'ingredient'; }
function lineUnit(line) { return line.unit || 'oz'; }
function addUnitFor(ing, pref) {
  if (ing.category === 'bitters' || (ing.intensity || 1) >= 8) return 'dash';
  if (hasTag(ing, 'salt')) return 'drop';
  return pref === 'ml' ? 'ml' : 'oz';
}

/* Try adding `ing`: smallest practical amount that clears the flag. */
function tryAdd(ing, flagId, ctx, why) {
  const unit = addUnitFor(ing, ctx.pref);
  for (const margin of (ctx.margins || [0.1, 0])) {
    for (const amt of addAmounts(unit)) {
      const patch = { type: 'add', ingredientId: ing.id, amount: amt, unit };
      if (clears(applyFix(ctx.recipe, patch), flagId, { ...ctx, margin })) {
        return { text: `Add ~${formatAmount(amt, unit)} ${name(ing)}`, why, patch };
      }
    }
  }
  return null;
}

/* Try cutting line i: the smallest reduction that clears the flag. */
function tryReduce(i, flagId, ctx, why) {
  const line = ctx.recipe.lines[i];
  const ing = ctx.inv.get(line.ingredientId) || line.snapshot;
  for (const margin of (ctx.margins || [0.1, 0])) {
    for (const amt of reduceAmounts(line)) {
      const patch = { type: 'set', index: i, amount: amt };
      if (clears(applyFix(ctx.recipe, patch), flagId, { ...ctx, margin })) {
        const text = lineUnit(line) === 'top'
          ? `Top with only ~${formatAmount(amt, 'oz')} ${name(ing)}`
          : `Cut ${name(ing)} to ${formatAmount(amt, lineUnit(line))}`;
        return { text, why, patch };
      }
    }
  }
  return null;
}

function tryIce(ice, flagId, ctx, why) {
  if (ctx.recipe.ice === ice || !ctx.recipe.method || ctx.recipe.method === 'none') return null;
  const patch = { type: 'ice', ice };
  if (clears(applyFix(ctx.recipe, patch), flagId, { ...ctx, margin: ctx.margins ? ctx.margins[ctx.margins.length - 1] : 0 })) {
    return { text: `Switch to ${ice === 'large' ? 'a large cube' : ice === 'crushed' ? 'crushed ice' : 'standard cubes'}`, why, patch };
  }
  return null;
}

/* Index of the line contributing most of something. */
function topLine(ctx, score, filter) {
  let best = -1, bestV = 0;
  ctx.d.lines.forEach((l, i) => {
    if (!l.ing || (filter && !filter(l.ing))) return;
    const v = score(l);
    if (v > bestV) { bestV = v; best = i; }
  });
  return best;
}

const isBase = (ing) => ing.category === 'spirit' || ing.category === 'na_spirit';
const isSweetener = (ing) => ['syrup', 'cordial', 'liqueur'].includes(ing.category) && Number(ing.sugarGPer100ml) >= 15;
const isAcid = (ing) => Number(ing.acidPct) >= 1.5 && ['juice', 'cordial'].includes(ing.category);
const isMixerish = (ing) => ing.category === 'mixer' || hasTag(ing, 'carbonated') || ing.id === 'water';

/* Fix rules, one block per flag. Each candidate carries a one-sentence "why". */
function fixesFor(flagId, ctx) {
  const out = [];
  const push = (f) => { if (f && out.length < 3 && !out.some((o) => o.text === f.text)) out.push(f); };
  const zero = ctx.family === 'zero_proof';
  const sugarLine = topLine(ctx, (l) => l.sugarG);
  const acidLine = topLine(ctx, (l) => l.acidG);
  const baseLine = topLine(ctx, (l) => l.ml, isBase);
  const bitterLine = topLine(ctx, (l) => l.ml * (l.ing.intensity || 1) * (l.ing.flavor ? l.ing.flavor.bitter : 0));
  const acids = preferInRecipe(inStock(ctx, isAcid), ctx);
  const sweeteners = preferInRecipe(inStock(ctx, (i) => i.category === 'syrup' && Number(i.sugarGPer100ml) >= 40), ctx);
  const salt = inStock(ctx, (i) => hasTag(i, 'salt'))[0];

  switch (flagId) {
    case 'too_sweet':
    case 'cloying':
      // Cut the biggest sugar source; add acid to rebalance; for spirit-forward drinks, add base spirit.
      if (sugarLine >= 0) push(tryReduce(sugarLine, flagId, ctx, 'Less sugar is the most direct fix and keeps the rest of the spec intact.'));
      for (const a of acids.slice(0, 2)) push(tryAdd(a, flagId, ctx, 'Acid offsets sweetness, so the drink reads brighter without losing body.'));
      if (!zero && baseLine >= 0) push(tryAdd(ctx.d.lines[baseLine].ing, flagId, ctx, 'More base spirit lowers the sugar share while adding backbone.'));
      if (zero) for (const t of inStock(ctx, (i) => i.id === 'tonic' || i.id === 'soda_water')) push(tryAdd(t, flagId, ctx, 'A lengthener spreads the sugar out; tonic also adds bitter structure.'));
      break;
    case 'too_sour':
      if (acidLine >= 0) push(tryReduce(acidLine, flagId, ctx, 'Pulling back the acid is cleaner than piling on sugar to cover it.'));
      for (const s of sweeteners.slice(0, 2)) push(tryAdd(s, flagId, ctx, 'More sugar rounds off sharp acidity and brings the sweet:sour ratio back in line.'));
      if (!zero && baseLine >= 0) push(tryAdd(ctx.d.lines[baseLine].ing, flagId, ctx, 'More base spirit dilutes the acid share and adds weight to stand up to it.'));
      break;
    case 'too_bitter':
      if (bitterLine >= 0) push(tryReduce(bitterLine, flagId, ctx, 'The biggest bitter contributor is the most direct lever.'));
      for (const s of sweeteners.slice(0, 1)) push(tryAdd(s, flagId, ctx, 'Sugar masks bitterness; a little goes a long way.'));
      if (salt) push({ text: `Add 2-3 drops ${name(salt)}`, why: 'Salt suppresses perceived bitterness. It will not move the numbers here, but you will taste it.', patch: { type: 'add', ingredientId: salt.id, amount: 3, unit: 'drop' } });
      break;
    case 'too_boozy':
      {
        // Cut whatever carries the most ethanol (often a high-proof liqueur, not the base).
        const hot = topLine(ctx, (l) => l.ethanolMl);
        if (hot >= 0) push(tryReduce(hot, flagId, ctx, isBase(ctx.d.lines[hot].ing)
          ? 'Less base spirit is the direct way to bring ABV down.'
          : 'This is the biggest source of alcohol in the glass, so trimming it moves ABV the most.'));
      }
      if (ctx.recipe.ice !== 'crushed') push(tryIce(ctx.recipe.ice === 'large' ? 'standard' : 'crushed', flagId, ctx, 'Smaller ice melts faster, so you get more dilution for the same time on ice.'));
      {
        const mod = topLine(ctx, (l) => l.ml, (i) => !isBase(i) && Number(i.abv) < 25 && i.category !== 'bitters');
        if (mod >= 0) push(tryAdd(ctx.d.lines[mod].ing, flagId, ctx, 'Leaning on a lower-proof part of the spec softens the drink without changing its character.'));
        // Spirit-forward drinks: an in-stock vermouth or fortified wine as the softener.
        if (ctx.family === 'spirit_forward') for (const v of preferInRecipe(inStock(ctx, (i) => i.category === 'vermouth_fortified'), ctx).slice(0, 2))
          push(tryAdd(v, flagId, ctx, 'A fortified-wine modifier lowers the proof and adds body, the way a wetter Martini does.'));
      }
      break;
    case 'too_watery':
    case 'thin':
      push(tryIce('large', flagId, ctx, 'A large cube has less surface area, so it melts slower and waters the drink less.'));
      {
        const mix = topLine(ctx, (l) => l.ml, isMixerish);
        if (mix >= 0) push(tryReduce(mix, flagId, ctx, 'Less top-off concentrates everything else in the glass.'));
      }
      if (!zero && baseLine >= 0) push(tryAdd(ctx.d.lines[baseLine].ing, flagId, ctx, 'More base spirit restores strength lost to water.'));
      if (zero) {
        const main = topLine(ctx, (l) => l.ml * (l.ing.intensity || 1), (i) => !isMixerish(i));
        if (main >= 0) push(tryAdd(ctx.d.lines[main].ing, flagId, ctx, 'More of the main flavor ingredient gives the drink something to say.'));
      }
      break;
    case 'flat': {
      const verjus = inStock(ctx, (i) => i.id === 'verjus');
      const tonic = inStock(ctx, (i) => i.id === 'tonic');
      const bitters = inStock(ctx, (i) => i.category === 'bitters' && (!ctx.strict || Number(i.abv) === 0))
        .sort((a, b) => Number(a.abv) - Number(b.abv));
      const spicy = inStock(ctx, (i) => i.id === 'ginger_beer');
      for (const v of verjus) push(tryAdd(v, flagId, ctx, 'Verjus brings wine-like acidity and grip, which stands in for alcohol\'s backbone.'));
      for (const t of tonic) push(tryAdd(t, flagId, ctx, 'Tonic adds quinine bitterness and bubbles, both of which give a zero-proof drink structure.'));
      for (const b of bitters.slice(0, 1)) push(tryAdd(b, flagId, ctx, Number(b.abv) > 0
        ? 'A dash of bitters adds bitterness and spice. Most bitters contain alcohol, but a dash leaves the drink well under 0.5%.'
        : 'A dash of glycerin-based bitters adds bitterness and spice with no alcohol.'));
      for (const s of spicy.slice(0, 1)) push(tryAdd(s, flagId, ctx, 'Ginger heat gives the drink a bite that reads like a spirit.'));
      if (salt) push({ text: `Add a pinch of salt (2-3 drops ${name(salt)})`, why: 'Salt makes flavors pop and rounds out a flat drink. It will not move the numbers.', patch: { type: 'add', ingredientId: salt.id, amount: 3, unit: 'drop' } });
      break;
    }
  }
  return out;
}

/* Strict 0.0%: suggest swapping each alcohol-bearing line for an NA alternative in stock. */
function swapNaFixes(boozyLines, ctx) {
  const out = [];
  for (const l of boozyLines) {
    const idx = ctx.d.lines.indexOf(l);
    if (l.ing.category === 'bitters') {
      const na = inStock({ ...ctx, strict: true }, (i) => i.category === 'bitters' && Number(i.abv) === 0)[0];
      if (na) out.push({ text: `Swap ${l.ing.name} for ${na.name}`, why: 'Glycerin-based bitters give a similar bitterness with no alcohol.',
        patch: { type: 'swap', index: idx, ingredientId: na.id } });
      else out.push({ text: `Drop ${l.ing.name}`, why: 'No 0.0% bitters are in stock; leave them out or add an NA bitters to the inventory.', patch: { type: 'set', index: idx, amount: 0 } });
    } else {
      out.push({ text: `Drop ${l.ing.name}`, why: 'It carries a little alcohol, which a strictly 0.0% guest may want to avoid.', patch: { type: 'set', index: idx, amount: 0 } });
    }
  }
  return out.slice(0, 3);
}


/* ---------- Shaker verdict: one color for the drink's balance ----------
 *   balanced  green   no problems, nothing to polish
 *   polish    purple  balanced, but it sits near the edge of a range and a small change centres it
 *   close     blue    technically off, but within a whisker of the range: still a good drink
 *   easy      yellow  off, and a single change (one amount or one ingredient) balances it
 *   off       red     off, and no single change fixes everything
 * `a` is analyze()'s result for the same recipe. Only the Build screen calls this. */
export const VERDICTS = {
  balanced: { label: 'Balanced', color: 'green', say: 'Sits where classic drinks of its kind do. Nothing to fix.' },
  polish:   { label: 'Balanced, could be better', color: 'purple', say: 'Balanced. A small tweak could make it even better.' },
  close:    { label: 'Close enough', color: 'blue', say: 'Just outside the usual range, but close enough to be a good drink.' },
  easy:     { label: 'One change away', color: 'yellow', say: 'Off balance, but one change fixes it.' },
  off:      { label: 'Off balance', color: 'red', say: 'Off balance, and it needs more than one change.' },
  none:     { label: '', color: 'none', say: '' }
};

const NEAR_LABELS = {
  too_sweet: 'On the sweet side', too_sour: 'On the tart side', too_bitter: 'On the bitter side',
  too_boozy: 'On the strong side', too_watery: 'On the light side', cloying: 'On the sweet side',
  flat: 'A little flat', thin: 'A little thin'
};

export function verdict(a, recipe, inventory, assumptions, opts = {}) {
  if (!a || a.empty) return { level: 'none', tips: [] };
  const m = a.metrics, fam = a.family;
  const ctx = { recipe, inv: indexInventory(inventory), assumptions, family: fam, strict: !!opts.strictZero,
    pref: opts.pref === 'ml' ? 'ml' : 'oz', d: a.result };

  if (a.balanced) {
    // Near an edge: would it be flagged if every range were 12% narrower? Then offer a nudge
    // that lands it well inside (20%, else 12%).
    const near = flagIds(m, fam, 0.12);
    const tips = near.map((id) => ({ id, label: NEAR_LABELS[id] || FLAG_LABELS[id], detail: FLAG_DETAIL[id](m, a.bands),
      fixes: fixesFor(id, { ...ctx, margins: [0.2, 0.12] }) })).filter((t) => t.fixes.length);
    return tips.length ? { level: 'polish', tips } : { level: 'balanced', tips: [] };
  }

  const hard = a.flags.some((f) => f.id === 'missing' || f.id === 'contains_alcohol');
  // Close enough: no flag left if every range were 8% wider on each side.
  if (!hard && flagIds(m, fam, -0.08).length === 0) return { level: 'close', tips: a.flags };

  // One change away: some single suggested fix leaves no problems at all.
  for (const f of a.flags) {
    for (const fx of f.fixes) {
      const after = analyze(applyFix(recipe, fx.patch), inventory, assumptions, opts);
      if (!after.empty && after.flags.length === 0) return { level: 'easy', tips: a.flags, oneFix: fx };
    }
  }
  return { level: 'off', tips: a.flags };
}

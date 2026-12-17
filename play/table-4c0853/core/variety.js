// Variety engine: story slots, event decks, loot, quirk items, NPC generation,
// and encounter building. Everything draws from the seeded "world" stream.
import { when } from './text.js';
import { rollDamage } from './rules.js';

// Choose a variant for every slot. Respects requires/excludes between slots.
// chaos: 'authored' = always the first (canonical) variant.
export function pickSlots(slotDefs, rng, chaos, forced = {}) {
  const out = {};
  for (const [sid, def] of Object.entries(slotDefs || {})) {
    if (forced[sid]) { out[sid] = forced[sid]; continue; }
    const ok = def.variants.filter((v) => !v.requires || Object.entries(v.requires).every(([s, vid]) => [].concat(vid).includes(out[s])));
    const pool = ok.length ? ok : def.variants;
    out[sid] = chaos === 'authored' ? pool[0].id : rng.weighted(pool, (v) => v.weight ?? 1).id;
  }
  return out;
}

// Every combination of slot variants (for the consistency checker).
export function allSlotCombos(slotDefs, limit = 5000) {
  const ids = Object.keys(slotDefs || {});
  let combos = [{}];
  for (const sid of ids) {
    const next = [];
    for (const c of combos) for (const v of slotDefs[sid].variants) {
      if (v.requires && !Object.entries(v.requires).every(([s, vid]) => [].concat(vid).includes(c[s]))) continue;
      next.push({ ...c, [sid]: v.id });
      if (next.length > limit) return null;
    }
    combos = next;
  }
  return combos;
}

export function slotVariant(slotDefs, slots, sid) {
  const def = slotDefs?.[sid];
  return def?.variants.find((v) => v.id === slots[sid]) || null;
}

// Draw an event card from a deck, honoring coherence tags and tension weighting.
export function drawEvent(deck, S, ctx, rng, sceneTags = []) {
  const usable = deck.filter((c) => !S.drawn.includes(c.id) && when(c.when, S, ctx) &&
    (!c.sceneTags || c.sceneTags.some((t) => sceneTags.includes(t))) &&
    (!c.notSceneTags || !c.notSceneTags.some((t) => sceneTags.includes(t))));
  if (!usable.length) return null;
  const hurt = ctx.partyHurt(S);
  return rng.weighted(usable, (c) => {
    let w = c.weight ?? 1;
    if (c.kind === 'complication') w *= S.tension <= 3 ? 2 : S.tension >= 7 ? 0.4 : 1;
    if (c.kind === 'windfall') w *= hurt || S.tension >= 7 ? 2 : 1;
    return w;
  });
}

export function rollLoot(table, rng, common) {
  const entry = rng.weighted(table);
  if (entry.gold) return { gold: rollDamage(String(entry.gold), rng).total };
  if (entry.item) return { item: entry.item };
  if (entry.quirk) return { quirk: makeQuirkItem(rng, common) };
  return { gold: 1 };
}

export function makeQuirkItem(rng, common) {
  const q = common.quirkItems;
  const object = rng.pick(q.objects), material = rng.pick(q.materials), owner = rng.pick(q.owners), adj = rng.pick(q.adjectives), eff = rng.pick(q.effects);
  return {
    id: `quirk-${eff.id}-${object}-${rng.int(1e6)}`, quirk: true, homebrew: true,
    name: `The ${adj} ${object[0].toUpperCase() + object.slice(1)} of ${owner}`,
    desc: `A ${material} ${object} that ${eff.text}. Gives advantage when ${eff.when}.`,
    adv: eff.adv || [], initiative: eff.initiative || 0, effect: eff.id
  };
}

export function makeNpc(rng, common, overrides = {}) {
  const n = common.names;
  return {
    name: `${rng.pick(n.first)} ${rng.pick(n.last)}`, look: rng.pick(n.looks), voice: rng.pick(n.voices),
    quirk: rng.pick(n.quirks), secret: rng.pick(n.secrets), attitude: 0, memory: [], ...overrides
  };
}

// Build an encounter from a template + an XP budget scaled to party size and level.
export function buildEncounter(enc, partyLevel, partySize, rng, srd, chaos) {
  if (enc.enemies && !enc.template) return enc.enemies.map((e) => ({ ...e }));
  const budget = srd.xpBudgetPerCharacter[Math.min(5, Math.max(1, partyLevel))] * partySize * (enc.difficulty ?? 1);
  const t = enc.template;
  const mixes = chaos === 'authored' ? [t.mixes[0]] : t.mixes;
  const mix = rng.pick(mixes);
  const result = [];
  let spent = 0;
  // Leader first if affordable
  if (mix.leader && srd.monsters[mix.leader].xp <= budget * 0.6) { result.push({ monster: mix.leader, count: 1 }); spent += srd.monsters[mix.leader].xp; }
  const counts = {};
  let guard = 0;
  while (guard++ < 40) {
    const mid = rng.pick(mix.minions);
    const xp = srd.monsters[mid].xp;
    const total = Object.values(counts).reduce((s, x) => s + x, 0) + result.length;
    if (spent + xp > budget && total >= 1) break;
    if (total >= (t.max ?? 8)) break;
    counts[mid] = (counts[mid] || 0) + 1; spent += xp;
  }
  for (const [m, c] of Object.entries(counts)) result.push({ monster: m, count: c });
  if (!result.length) result.push({ monster: mix.minions[0], count: 1 });
  return result;
}

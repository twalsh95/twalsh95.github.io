// Narration helpers: condition checks, templating, and anti-repeat variant picking.
// Pure functions over (state, ctx). No DOM.

// Short name for narration: first word, unless the name starts with an article ("The Duke").
export const shortName = (full) => { const w = String(full || '').split(' '); return /^(the|a|an)$/i.test(w[0]) && w.length > 1 ? w.slice(0, 2).join(' ') : w[0]; };

const PRON = {
  she: { they: 'she', them: 'her', their: 'her', theyre: "she's", s: 's' },
  he: { they: 'he', them: 'him', their: 'his', theyre: "he's", s: 's' },
  they: { they: 'they', them: 'them', their: 'their', theyre: "they're", s: '' },
  it: { they: 'it', them: 'it', their: 'its', theyre: "it's", s: 's' }
};
export const pron = (p) => PRON[p] || PRON.they;

function cmp(val, spec) {
  if (typeof spec === 'number' || typeof spec === 'boolean') return val === spec;
  const m = String(spec).match(/^(>=|<=|>|<|==|!=)?\s*(-?\d+(?:\.\d+)?)$/);
  if (!m) return String(val) === String(spec);
  const n = +m[2];
  switch (m[1] || '==') { case '>=': return val >= n; case '<=': return val <= n; case '>': return val > n; case '<': return val < n; case '!=': return val !== n; default: return val === n; }
}

// Evaluate a `when` condition against the game state. ctx supplies helpers.
export function when(cond, S, ctx) {
  if (cond == null) return true;
  if (Array.isArray(cond)) return cond.every((c) => when(c, S, ctx));
  for (const [k, v] of Object.entries(cond)) {
    let ok = true;
    switch (k) {
      case 'all': ok = v.every((c) => when(c, S, ctx)); break;
      case 'any': ok = v.some((c) => when(c, S, ctx)); break;
      case 'not': ok = !when(v, S, ctx); break;
      case 'flag': ok = [].concat(v).every((f) => !!S.flags[f]); break;
      case 'notFlag': ok = [].concat(v).every((f) => !S.flags[f]); break;
      case 'anyFlag': ok = [].concat(v).some((f) => !!S.flags[f]); break;
      case 'clue': ok = [].concat(v).every((c) => S.clues.includes(c)); break;
      case 'clues': ok = cmp(ctx.cluesFor ? ctx.cluesFor(S) : S.clues.length, v); break;
      case 'tension': ok = cmp(S.tension, v); break;
      case 'time': ok = [].concat(v).includes(ctx.timeOfDay(S)); break;
      case 'hourAtLeast': ok = S.time.hour >= v; break;
      case 'weather': ok = [].concat(v).includes(S.weather); break;
      case 'hpLow': ok = ctx.partyHurt(S) === v; break;
      case 'present': ok = [].concat(v).every((id) => ctx.partyIds(S).includes(id)); break;
      case 'absent': ok = [].concat(v).every((id) => !ctx.partyIds(S).includes(id)); break;
      case 'companion': ok = (Object.keys(S.companions).length > 0) === v; break;
      case 'companionSize': ok = Object.values(S.companions).some((c) => c.size === v && c.hp > 0); break;
      case 'companionHere': ok = Object.values(S.companions).some((c) => c.hp > 0 && !c.waiting) === v; break;
      case 'class': ok = ctx.partyIds(S).some((id) => S.chars[id].sheet.class === v); break;
      case 'slot': ok = Object.entries(v).every(([sid, vid]) => [].concat(vid).includes(S.slots[sid])); break;
      case 'attitude': ok = Object.entries(v).every(([npc, spec]) => cmp(S.npcs[npc]?.attitude ?? 0, spec)); break;
      case 'rep': ok = Object.entries(v).every(([f, spec]) => cmp(S.rep[f] ?? 0, spec)); break;
      case 'clock': ok = Object.entries(v).every(([id, spec]) => cmp(S.clocks[id]?.value ?? 0, spec)); break;
      case 'item': ok = ctx.partyHasItem(S, v); break;
      case 'spell': ok = ctx.partyCanCast(S, v); break;
      case 'skill': ok = true; break;
      case 'chapter': ok = cmp(S.chapterIdx + 1, v); break;
      case 'chaos': ok = [].concat(v).includes(S.settings.chaos); break;
      case 'partySize': ok = cmp(ctx.partyIds(S).length, v); break;
      case 'visited': ok = [].concat(v).every((s) => (S.visited[s] || 0) > 0); break;
      case 'pack': ok = !!(S.packHooks && S.packHooks.length); break;
      default: ok = true;
    }
    if (!ok) return false;
  }
  return true;
}

// Replace {tokens}. ctx.vars supplies actor/leader etc.
export function fill(text, S, ctx, vars = {}) {
  return String(text).replace(/\{([a-zA-Z0-9_.:-]+)\}/g, (m, key) => {
    if (key in vars) return vars[key];
    const [head, tail] = key.split('.');
    if ((head === 'actor' || head === 'leader' || head === 'target') && vars[head + 'Id']) {
      const c = S.chars[vars[head + 'Id']];
      if (!tail) return shortName(c.sheet.name);
      if (tail === 'full') return c.sheet.name;
      return pron(c.sheet.pronouns)[tail] ?? m;
    }
    if (head.startsWith('npc:')) { const id = head.slice(4); return ctx.npcName(S, id, tail); }
    if (head.startsWith('slot:')) { const sid = head.slice(5); return ctx.slotValue(S, sid, tail) ?? m; }
    if (head === 'companion') return ctx.companionName(S) ?? 'the beast';
    if (head === 'party') return ctx.partyNames(S);
    if (head === 'scene') return ctx.sceneTitle(S);
    if (head === 'random') { const ids = ctx.partyIds(S); return shortName(S.chars[ids[ctx.rand(ids.length)]].sheet.name); }
    return m;
  });
}

// Pick a variant from a list of strings or {text, when}, preferring lines not yet
// seen this playthrough, then lines not seen in earlier playthroughs.
export function pickVariant(list, S, ctx, rng, keyPrefix = '') {
  if (!list) return null;
  if (typeof list === 'string') return list;
  const opts = list.map((v, i) => (typeof v === 'string' ? { text: v, i } : { ...v, i })).filter((v) => when(v.when, S, ctx));
  if (!opts.length) return null;
  const key = (v) => keyPrefix + '#' + v.i;
  const fresh = opts.filter((v) => !S.seen[key(v)]);
  const pool = fresh.length ? fresh : opts;
  const unseenBefore = pool.filter((v) => !(S.replaySeen || []).includes(key(v)));
  const finalPool = unseenBefore.length ? unseenBefore : pool;
  const v = rng.weighted(finalPool, (x) => x.weight ?? 1);
  S.seen[key(v)] = 1;
  return v.text;
}

// Compose a fallback line from a/b/c grammar fragments, avoiding repeats.
export function compose(parts, S, rng, keyPrefix) {
  for (let tries = 0; tries < 12; tries++) {
    const a = rng.int(parts.a.length), b = rng.int(parts.b.length), c = rng.int(parts.c.length);
    const k = `${keyPrefix}:${a}.${b}.${c}`;
    if (!S.seen[k]) { S.seen[k] = 1; return `${parts.a[a]} ${parts.b[b]} ${parts.c[c]}`; }
  }
  return null;
}

export function hashLine(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36);
}

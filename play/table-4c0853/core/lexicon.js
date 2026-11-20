// "Try something creative": map free text to an approach, spell, item, or a
// scene's custom handler. The DM always confirms the interpretation before rolling.
// Whole-word match, allowing simple endings ("sneaks", "lied", "searching").
const wordRe = (w) => new RegExp('\\s' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + "(s|es|ed|d|ing|'s)?\\s");
const norm = (s) => ' ' + String(s).toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim() + ' ';

export function interpret(text, { common, srd, party = [], items = [], custom = [] }) {
  const t = norm(text);
  if (t.trim().length < 2) return null;
  // 1. scene-specific handlers
  for (let i = 0; i < custom.length; i++) {
    const h = custom[i];
    if ((h.match || []).some((m) => t.includes(norm(m).trim()))) return { approach: h.approach || 'investigate', custom: { idx: i }, label: h.label || 'Your idea', why: `matched "${h.match.find((m) => t.includes(norm(m).trim()))}"` };
  }
  // 2. a named spell someone in the party knows
  for (const p of party) for (const sid of [...p.d.cantrips, ...p.d.prepared]) {
    const sp = srd.spells[sid];
    if (sp && t.includes(norm(sp.name).trim())) return { approach: 'spell', spell: sid, caster: p.id, label: `Cast ${sp.name}`, why: `you named the spell ${sp.name}` };
  }
  // 3. a named item the party carries
  for (const id of new Set(items)) {
    const it = common.items[id];
    if (!it) continue;
    const words = norm(it.name).trim().split(' ').filter((w) => w.length > 3);
    if (words.some((w) => t.includes(' ' + w))) return { approach: it.tags?.[0] || 'item', item: id, label: `Use the ${it.name}`, why: `you mentioned the ${it.name}` };
  }
  // 4. keyword lexicon, longest phrase wins
  let best = null;
  for (const [approach, words] of Object.entries(common.lexicon)) for (const w of words) {
    const nw = norm(w).trim();
    if (wordRe(nw).test(t)) if (!best || nw.length > best.len) best = { approach, len: nw.length, word: w };
  }
  if (!best) return null;
  const a = common.approaches[best.approach];
  return { approach: best.approach, label: a?.label || best.approach, why: `you said "${best.word}"`, skill: a?.skill };
}

// ---- matching free text against the scene's own options ----
const STOP = new Set('a an the to of and or at in on into onto with for from by up down out over off about as is are be am i we you he she they it him her them us our my your his their its me this that these those there here then so just very really try tries trying go goes let lets do does want wanna would could should will can see some any all what who how why when where'.split(' '));
const stem = (w) => w.replace(/'s$/, '').replace(/(ing|edly|ed|ies|es|s|ly)$/, (m) => (m === 'ies' ? 'y' : '')).replace(/(.)\1$/, '$1');
let SYN = null;
function synMap(common) { if (SYN && SYN.src === common.synonyms) return SYN.map; const map = {}; for (const [k, list] of Object.entries(common.synonyms || {})) { map[stem(k)] = stem(k); for (const w of list) map[stem(w)] = stem(k); } SYN = { src: common.synonyms, map }; return map; }
export function tokens(s, common) { const m = common ? synMap(common) : {}; return norm(s).trim().split(' ').filter((w) => w.length > 2 && !STOP.has(w)).map(stem).map((w) => m[w] || w); }

// Which approaches do these words suggest? (lexicon phrases, whole words)
export function approachHints(text, common) {
  const t = norm(text); const hits = {};
  for (const [approach, words] of Object.entries(common.lexicon)) for (const w of words) { const nw = norm(w).trim(); if (wordRe(nw).test(t)) hits[approach] = Math.max(hits[approach] || 0, 1 + nw.split(' ').length); }
  return hits;
}

// Score each available option against the player's words: shared content words in the
// option's label and its text, plus agreement on the kind of approach.
export function rankOptions(text, options, choices, { common, srd }) {
  const want = new Set(tokens(text, common));
  // remember the player's own word for each match, to explain the reading in their terms
  const said = {}; for (const w of norm(text).trim().split(' ')) { const t = tokens(w, common)[0]; if (t && !said[t]) said[t] = w; }
  const hints = approachHints(text, common);
  const out = [];
  const live = options.filter((o) => !o.locked && o.id !== '__onward');
  // words shared by several options (like a character's name) say less about intent
  const df = {};
  for (const o of live) for (const w of new Set(tokens(o.label, common))) df[w] = (df[w] || 0) + 1;
  for (const o of live) {
    const src = choices.find((c) => c.id === o.id) || {};
    const label = tokens(o.label, common);
    const body = tokens([].concat(src.text || []).map((x) => (typeof x === 'string' ? x : x.text)).join(' '), common);
    let score = 0; const shared = [];
    for (const w of new Set(label)) if (want.has(w)) { score += 3 / (df[w] || 1); shared.push(w); }
    for (const w of new Set(body)) if (want.has(w) && !label.includes(w)) { score += 1; shared.push(w); }
    if (hints[o.approach]) score += hints[o.approach];
    const sk = o.check?.skill && srd.skillNames[o.check.skill];
    if (sk && want.has(stem(sk.toLowerCase().split(' ')[0]))) score += 3;
    if (score > 0) out.push({ id: o.id, label: o.label, score, why: shared.length ? `you said ${[...new Set(shared)].slice(0, 3).map((w) => `"${said[w] || w}"`).join(', ')}` : `it's the same kind of move (${common.approaches[o.approach]?.label?.toLowerCase() || o.approach})` });
  }
  return out.sort((a, b) => b.score - a.score);
}

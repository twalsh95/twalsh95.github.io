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

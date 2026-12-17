// Validators: campaigns (structure, references, fail-forward, companion fallbacks,
// slot/mystery consistency) and packs. Each returns { errors: [], warnings: [] }.
import { validateSheet, completeSheet, extendSrd } from './characters.js';
import { allSlotCombos } from './variety.js';
import { parseMap } from './combat.js';

const EFFECT_KEYS = new Set(['flag', 'unflag', 'attitude', 'memory', 'reveal', 'rep', 'tension', 'clock', 'time', 'weather', 'gold', 'item', 'loseItem', 'loot', 'clue', 'hp', 'rest', 'goto', 'combat', 'endChapter', 'private', 'edge', 'companion', 'npcGen', 'say', 'levelUp', 'leaderNext', 'mysteryClue', 'accuse', 'when']);
const TIER_KEYS = ['critFail', 'failBig', 'fail', 'success', 'successBig', 'critSuccess'];
const TEXT_TOKEN = /\{([a-zA-Z0-9_.:-]+)\}/g;

function texts(v) { if (!v) return []; if (typeof v === 'string') return [v]; if (Array.isArray(v)) return v.flatMap(texts); if (typeof v === 'object' && v.text) return texts(v.text); return []; }

export function validateCampaign(camp, { srd, common }) {
  const errors = [], warnings = [];
  const E = (m) => errors.push(`${camp.id || '?'}: ${m}`);
  const W = (m) => warnings.push(`${camp.id || '?'}: ${m}`);
  if (camp.schema !== 'campaign') E('schema must be "campaign"');
  for (const k of ['id', 'title', 'tone', 'premise', 'chapters']) if (!camp[k]) E(`missing ${k}`);
  if (!['full', 'outline'].includes(camp.status)) E('status must be full or outline');
  if (!Array.isArray(camp.chapters) || !camp.chapters.length) { E('needs chapters'); return { errors, warnings }; }
  if (camp.chapters.length < 5 || camp.chapters.length > 10) W(`has ${camp.chapters.length} chapters (target is 5-10)`);
  if (camp.status === 'outline') {
    camp.chapters.forEach((c, i) => { if (!c.id || !c.title || !c.summary) E(`outline chapter ${i + 1} needs id, title, summary`); });
    return { errors, warnings };
  }
  const npcs = camp.npcs || {}; const slots = camp.slots || {};
  const checkText = (where, t) => {
    for (const m of String(t).matchAll(TEXT_TOKEN)) {
      const key = m[1]; const [head, tail] = key.split('.');
      if (head.startsWith('npc:') && !npcs[head.slice(4)]) E(`${where}: unknown npc in {${key}}`);
      if (head.startsWith('slot:')) {
        const sid = head.slice(5); const def = slots[sid];
        if (!def) E(`${where}: unknown slot in {${key}}`);
        else for (const v of def.variants) if (!(v.values && (tail ? tail in v.values : 'name' in v.values))) E(`${where}: slot ${sid} variant ${v.id} lacks "${tail || 'name'}"`);
      }
    }
    const words = String(t).replace(TEXT_TOKEN, 'x').split(/\s+/).length;
    return words;
  };
  const checkEffects = (where, effs, ch) => {
    for (const e of [].concat(effs || [])) for (const [k, v] of Object.entries(e)) {
      if (!EFFECT_KEYS.has(k)) E(`${where}: unknown effect "${k}"`);
      if (k === 'item' || k === 'loseItem') [].concat(v).forEach((i) => { if (!common.items[i]) E(`${where}: unknown item ${i}`); });
      if (k === 'combat' && !(ch.encounters?.[v] || camp.encounters?.[v])) E(`${where}: unknown encounter ${v}`);
      if (k === 'goto' && v !== '__end' && !ch.scenes[v]) E(`${where}: goto unknown scene ${v}`);
      if (k === 'attitude') for (const n of Object.keys(v)) if (!npcs[n]) E(`${where}: attitude for unknown npc ${n}`);
      if (k === 'loot' && !common.loot[v]) E(`${where}: unknown loot table ${v}`);
      if (k === 'clock') for (const id of Object.keys(v)) if (!(ch.clocks || []).some((c) => c.id === id)) E(`${where}: unknown clock ${id}`);
      if (k === 'say') checkText(where, v);
      if (k === 'private') checkText(where, v.text);
    }
  };
  const ids = new Set();
  for (const ch of camp.chapters) {
    const cw = `chapter ${ch.id}`;
    if (ids.has(ch.id)) E(`${cw}: duplicate id`); ids.add(ch.id);
    if (!ch.title || !ch.summary) E(`${cw}: needs title and summary`);
    if (!ch.scenes || !ch.scenes[ch.start]) { E(`${cw}: start scene "${ch.start}" missing`); continue; }
    // reachability
    const edges = {};
    for (const [sid, sc] of Object.entries(ch.scenes)) {
      const out = new Set();
      const addNext = (n) => { if (n) out.add(n); };
      for (const c of sc.choices || []) {
        addNext(c.next);
        for (const t of TIER_KEYS) addNext(c.check?.tiers?.[t]?.next);
        for (const e of [...[].concat(c.effects || []), ...TIER_KEYS.flatMap((t) => [].concat(c.check?.tiers?.[t]?.effects || []))]) addNext(e.goto);
      }
      for (const cu of sc.custom || []) addNext(cu.next);
      for (const e of [].concat(sc.enter || [])) addNext(e.goto);
      if (sc.end) out.add('__end');
      for (const c of sc.choices || []) for (const e of [].concat(c.effects || [])) if (e.combat) { const enc = ch.encounters?.[e.combat]; addNext(enc?.onWin?.next); addNext(enc?.onLose?.next); }
      if (sc.fallbackNext) out.add(sc.fallbackNext);
      edges[sid] = out;
    }
    for (const cl of ch.clocks || []) for (const e of [].concat(cl.onFull?.effects || [])) if (e.goto) for (const s of Object.keys(edges)) edges[s].add(e.goto);
    const seen = new Set([ch.start]); const q = [ch.start];
    while (q.length) { const s = q.shift(); for (const n of edges[s] || []) if (!seen.has(n)) { seen.add(n); if (n !== '__end') q.push(n); } }
    for (const sid of Object.keys(ch.scenes)) if (!seen.has(sid)) E(`${cw}: scene ${sid} is unreachable`);
    if (!seen.has('__end')) E(`${cw}: the chapter can never end`);
    for (const [sid, out] of Object.entries(edges)) for (const n of out) if (n !== '__end' && !ch.scenes[n]) E(`${cw}/${sid}: next "${n}" does not exist`);
    // per scene
    for (const [sid, sc] of Object.entries(ch.scenes)) {
      const w = `${cw}/${sid}`;
      if (!sc.title) E(`${w}: needs a title`);
      const tx = texts(sc.text);
      if (!tx.length) E(`${w}: needs text`);
      for (const t of tx) { const n = checkText(w, t); if (n < 15 || n > 140) W(`${w}: beat is ${n} words (target 40-120)`); }
      if (!sc.end && !(sc.choices || []).length && !sc.combat) E(`${w}: no choices and not an end scene (dead end)`);
      if (sc.talk) for (const n of [].concat(sc.talk)) if (!npcs[n]) E(`${w}: talk to unknown npc ${n}`);
      checkEffects(w, sc.enter, ch);
      let companionOnly = 0, open = 0;
      for (const c of sc.choices || []) {
        const cw2 = `${w}/${c.id}`;
        if (!c.id || !c.label) E(`${cw2}: needs id and label`);
        checkText(cw2, c.label); texts(c.text).forEach((t) => checkText(cw2, t));
        checkEffects(cw2, c.effects, ch);
        const needsComp = !!(c.companionRequest || c.requires?.companion || c.requires?.companionSize);
        if (needsComp) companionOnly++; else if (!c.requires) open++;
        if (c.requires?.spell && !srd.spells[c.requires.spell]) E(`${cw2}: unknown spell ${c.requires.spell}`);
        for (const s of c.requires?.anySpell || []) if (!srd.spells[s]) E(`${cw2}: unknown spell ${s}`);
        if (c.requires?.item) [].concat(c.requires.item).forEach((i) => { if (!common.items[i]) E(`${cw2}: unknown item ${i}`); });
        if (c.check) checkCheck(cw2, c.check, ch);
      }
      for (const h of sc.hidden || []) { if (!srd.skills[h.skill]) E(`${w}/hidden ${h.id}: unknown skill`); }
      if (companionOnly && !open) E(`${w}: companion-specific options need a non-companion fallback option`);
      if (sc.tightSpace && sc.companionAllowed === true) W(`${w}: tightSpace and companionAllowed both set`);
    }
    for (const [eid, enc] of Object.entries(ch.encounters || {})) {
      const w = `${cw}/encounter ${eid}`;
      const mapIds = enc.mapSlot ? slots[enc.mapSlot]?.variants.map((v) => v.values.map) : [enc.map];
      for (const m of mapIds || []) {
        const def = ch.maps?.[m] || camp.maps?.[m];
        if (!def) { E(`${w}: unknown map ${m}`); continue; }
        const pm = parseMap(def);
        if (!pm.spawns.party.length) E(`${w}: map ${m} has no party spawns`);
        if (!pm.spawns.foe.length && !pm.spawns.leader.length) E(`${w}: map ${m} has no enemy spawns`);
        if (['escape'].includes(enc.goal?.type) && !pm.tiles.includes('X')) E(`${w}: escape goal but map ${m} has no exit`);
        if (['steal', 'stop'].includes(enc.goal?.type) && !pm.tiles.includes('G')) E(`${w}: ${enc.goal.type} goal but map ${m} has no goal tile`);
        if (enc.goal?.type === 'protect' && !pm.spawns.npc.length) E(`${w}: protect goal but map ${m} has no N spawn`);
      }
      for (const g of [...(enc.enemies || []), ...Object.values(enc.enemiesBySlot || {}).flatMap((o) => Object.values(o).flat())]) if (!srd.monsters[g.monster]) E(`${w}: unknown monster ${g.monster}`);
      for (const mix of enc.template?.mixes || []) for (const m of [...mix.minions, mix.leader].filter(Boolean)) if (!srd.monsters[m]) E(`${w}: unknown monster ${m}`);
      if (!enc.enemies && !enc.template) E(`${w}: needs enemies or a template`);
      if (!enc.onLose) E(`${w}: needs an onLose outcome (fail forward)`);
      if (!enc.onWin) E(`${w}: needs an onWin outcome`);
    }
    for (const card of ch.deck || []) { if (!card.id || !texts(card.text).length) E(`${cw}: deck card needs id and text`); checkEffects(`${cw}/card ${card.id}`, card.effects, ch); }
  }
  function checkCheck(w, chk, ch) {
    if (!chk.skill && !chk.save && !chk.ability) E(`${w}: check needs skill, save, or ability`);
    if (chk.skill && !srd.skills[chk.skill]) E(`${w}: unknown skill ${chk.skill}`);
    if (!(chk.dc >= 5 && chk.dc <= 30)) E(`${w}: DC ${chk.dc} out of range`);
    const t = chk.tiers || {};
    for (const k of Object.keys(t)) if (!TIER_KEYS.includes(k)) E(`${w}: unknown tier ${k}`);
    for (const k of TIER_KEYS) if (t[k]) { checkEffects(`${w}/${k}`, t[k].effects, ch); texts(t[k].text).forEach((x) => checkText(`${w}/${k}`, x)); }
    const fails = ['fail', 'failBig', 'critFail'].map((k) => t[k]).filter(Boolean);
    if (!fails.length && !chk.fail) E(`${w}: no failure outcome (fail forward)`);
    else if (!chk.hidden && !fails.some((f) => (f.effects && f.effects.length) || f.next) && !chk.failClock) E(`${w}: failure must change the situation (effects or next)`);
    if (!t.success && !chk.success && !t.successBig && !t.critSuccess) E(`${w}: no success outcome`);
    for (const a of [...(chk.adv || []), ...(chk.dis || [])]) if (!a.why) E(`${w}: advantage/disadvantage needs a "why"`);
    for (const d of chk.dcMod || []) if (!d.why) E(`${w}: dcMod needs a "why"`);
  }
  // slots
  for (const [sid, def] of Object.entries(slots)) {
    if (!def.variants || def.variants.length < 2) E(`slot ${sid}: needs at least 2 variants`);
    else if (def.variants.length < 3 && !def.variants.some((v) => v.requires)) W(`slot ${sid}: only ${def.variants.length} variants (target 3+)`);
    if (def.scope && def.scope !== 'campaign' && !camp.chapters.some((c) => c.id === def.scope)) E(`slot ${sid}: unknown scope ${def.scope}`);
  }
  const combos = allSlotCombos(slots);
  if (combos === null) W('too many slot combinations to enumerate; tests will sample');
  else if (!combos.length) E('no valid slot combination');
  // mystery consistency
  if (camp.mystery) errors.push(...checkMystery(camp, combos).map((m) => `${camp.id}: ${m}`));
  return { errors, warnings, combos: combos ? combos.length : null };
}

// Every culprit/layout combination must be solvable: each culprit's three clue kinds
// must sit at spots the chapter can actually search, and every suspect can be accused.
export function checkMystery(camp, combos) {
  const M = camp.mystery; const out = [];
  const ch = camp.chapters.find((c) => c.id === M.chapter);
  if (!ch) return [`mystery chapter ${M.chapter} missing`];
  const spots = new Set(); const accusable = new Set();
  const walk = (o) => { if (!o || typeof o !== 'object') return; if (Array.isArray(o)) return o.forEach(walk); if (o.mysteryClue) spots.add(o.mysteryClue); if (o.accuse) accusable.add(o.accuse); Object.values(o).forEach(walk); };
  walk(ch.scenes);
  const cul = camp.slots[M.culpritSlot]; const lay = camp.slots[M.layoutSlot];
  if (!cul || !lay) return ['mystery slots missing'];
  for (const s of M.suspects) if (!accusable.has(s)) out.push(`suspect ${s} can never be accused`);
  for (const v of cul.variants) {
    if (!M.suspects.includes(v.id)) out.push(`culprit ${v.id} is not a listed suspect`);
    const c = M.clues[v.id];
    if (!c) { out.push(`no clues for culprit ${v.id}`); continue; }
    for (const L of lay.variants) {
      const layout = M.layouts[L.id];
      if (!layout) { out.push(`no layout for ${L.id}`); continue; }
      const found = Object.entries(layout).filter(([spot, kind]) => spots.has(spot) && c[kind]).length;
      if (found < (M.minClues || 2)) out.push(`culprit ${v.id} with layout ${L.id} has only ${found} findable clues`);
      for (const [spot] of Object.entries(layout)) if (!spots.has(spot)) out.push(`layout ${L.id} uses spot "${spot}" that no scene searches`);
      for (const [, kind] of Object.entries(layout)) if (!['herring', 'motive'].includes(kind) && !c[kind]) out.push(`culprit ${v.id} has no "${kind}" clue`);
    }
  }
  // motives must exist for each culprit
  const mot = camp.slots[M.motiveSlot];
  if (mot) for (const v of cul.variants) if (!mot.variants.some((m) => !m.requires || [].concat(m.requires[M.culpritSlot]).includes(v.id))) out.push(`no motive available for culprit ${v.id}`);
  if (combos) for (const c of combos) if (!M.clues[c[M.culpritSlot]]) out.push(`combo ${JSON.stringify(c)} has an unsolvable culprit`);
  return [...new Set(out)];
}

// ---- packs ----
export function validatePack(pack, { srd, campaigns = {}, rosterIds = [] }) {
  const errors = [];
  const E = (m) => errors.push(m);
  if (!pack || pack.schema !== 'pack') return { errors: ['not a pack'] };
  if (!pack.id || !pack.v) E('pack needs id and v');
  srd = extendSrd(srd, pack.rules);
  const charIds = new Set();
  for (const raw of pack.characters || []) {
    const s = completeSheet(raw, srd);
    charIds.add(s.id);
    for (const e of validateSheet(s, srd)) E(`character ${s.id}: ${e}`);
    if (!s.template) E(`character ${s.id}: pack characters must be read-only templates (template: true)`);
  }
  for (const c of pack.companions || []) {
    if (!c.id || !c.name || !c.owner) E('companion needs id, name, owner');
    if (!charIds.has(c.owner) && !rosterIds.includes(c.owner)) E(`companion ${c.id}: owner ${c.owner} not found`);
    if (c.baseMonster && !srd.monsters[c.baseMonster]) E(`companion ${c.id}: unknown base monster`);
  }
  for (const h of pack.hooks || []) {
    const camp = campaigns[h.campaign];
    if (!camp) { E(`hook: unknown campaign ${h.campaign}`); continue; }
    for (const sid of Object.keys(h.scenes || {})) if (!camp.chapters.some((ch) => ch.scenes?.[sid])) E(`hook: unknown scene ${sid}`);
    for (const [sid, sh] of Object.entries(h.scenes || {})) for (const c of sh.choices || []) { const ch = camp.chapters.find((x) => x.scenes?.[sid]); if (c.next && c.next !== '__end' && !ch?.scenes[c.next]) E(`hook choice ${c.id}: unknown next ${c.next}`); }
    for (const cid of Object.keys(h.chapterTitles || {})) if (!camp.chapters.some((ch) => ch.id === cid)) E(`hook: unknown chapter ${cid}`);
    for (const [sid, sh] of Object.entries(h.scenes || {})) for (const c of sh.choices || []) {
      if (!c.id || !c.label) E(`hook choice in ${sid} needs id and label`);
      if (c.check && !['fail', 'failBig', 'critFail'].some((k) => c.check.tiers?.[k])) E(`hook choice ${c.id}: needs a failure outcome`);
    }
  }
  for (const p of pack.presets || []) for (const m of p.members || []) if (!charIds.has(m) && !rosterIds.includes(m)) E(`preset ${p.id}: unknown member ${m}`);
  return { errors };
}

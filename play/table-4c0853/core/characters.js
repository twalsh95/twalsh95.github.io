// Character sheets: completing templates, validating against the SRD data,
// building balanced parties, and companion stat scaling.
import { derive, mod } from './rules.js';

export const SHEET_VERSION = 1;
const ABIL = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
export const ROLES = ['tank', 'healer', 'striker', 'controller', 'scout', 'face', 'support'];
export const FRONT = ['tank'];
export const SUPPORTISH = ['healer', 'support'];

// Standard array by class priority, then background +2/+1 (highest-priority eligible abilities).
export function autoScores(sheet, srd) {
  const cls = srd.classes[sheet.class];
  const order = sheet.primary || cls.primary;
  const scores = {};
  order.forEach((ab, i) => { scores[ab] = srd.standardArray[i]; });
  const bg = srd.backgrounds[sheet.background];
  if (bg) {
    const elig = order.filter((a) => bg.abilities.includes(a));
    if (elig[0]) scores[elig[0]] += 2;
    if (elig[1]) scores[elig[1]] += 1;
  }
  return scores;
}

export function completeSheet(raw, srd) {
  const s = JSON.parse(JSON.stringify(raw));
  if (!s.scores) s.scores = autoScores(s, srd);
  s.v = SHEET_VERSION;
  s.level = s.level || 1;
  s.banter = s.banter || {};
  s.personality = s.personality || { bravery: 5, honesty: 5, greed: 5, curiosity: 5, caution: 5, loyalty: 5 };
  s.role = s.role || srd.classes[s.class]?.role || 'support';
  return s;
}

// Returns a list of problems (empty = valid) for levels 1..5.
export function validateSheet(sheet, srd, { allowHouse = [] } = {}) {
  const errs = [];
  const cls = srd.classes[sheet.class];
  if (!sheet.id || !sheet.name) errs.push('missing id or name');
  if (!cls) return [...errs, `unknown class ${sheet.class}`];
  if (!srd.species[sheet.species]) errs.push(`unknown species ${sheet.species}`);
  if (sheet.background && !srd.backgrounds[sheet.background]) errs.push(`unknown background ${sheet.background}`);
  if (sheet.subclass && !cls.subclasses[sheet.subclass]) errs.push(`unknown subclass ${sheet.subclass}`);
  for (const a of ABIL) if (!(sheet.scores?.[a] >= 3 && sheet.scores[a] <= 20)) errs.push(`bad score ${a}`);
  for (const sk of [...(sheet.skills || []), ...Object.values(sheet.expertise || {}).flat(), ...Object.values(sheet.skillsByLevel || {}).flat()]) if (!srd.skills[sk]) errs.push(`unknown skill ${sk}`);
  for (const w of sheet.weapons || []) if (!srd.weapons[w]) errs.push(`unknown weapon ${w}`);
  if (sheet.armor && !srd.armor[sheet.armor]) errs.push(`unknown armor ${sheet.armor}`);
  for (const f of sheet.feats || []) if (!srd.feats[f.id]) errs.push(`unknown feat ${f.id}`);
  if (!ROLES.includes(sheet.role)) errs.push(`bad role ${sheet.role}`);
  const house = new Set([...(sheet.houseExceptions || []), ...allowHouse]);
  const mi = (sheet.feats || []).some((f) => f.id === 'magicInitiate');
  for (let L = 1; L <= 5; L++) {
    let d;
    try { d = derive(sheet, srd, L); } catch (e) { errs.push(`L${L}: ${e.message}`); continue; }
    if (d.hpMax < 1) errs.push(`L${L}: hp`);
    if (cls.caster) {
      const domain = new Set(cls.subclasses[sheet.subclass]?.domainSpells || []);
      const speciesCantrips = new Set((srd.species[sheet.species]?.traits || []).map((t) => t.grantsCantrip).filter(Boolean));
      const ownCantrips = d.cantrips.filter((c) => !speciesCantrips.has(c) && !house.has(c));
      const maxC = cls.caster.cantrips[L] + (mi ? 2 : 0);
      if (ownCantrips.length > maxC) errs.push(`L${L}: ${ownCantrips.length} cantrips > ${maxC}`);
      const prepared = d.prepared.filter((s) => !domain.has(s));
      const maxP = cls.caster.prepared[L] + (mi ? 1 : 0);
      if (prepared.length > maxP) errs.push(`L${L}: ${prepared.length} prepared > ${maxP}`);
      for (const sid of [...d.cantrips, ...d.prepared]) {
        const sp = srd.spells[sid];
        if (!sp) { errs.push(`L${L}: unknown spell ${sid}`); continue; }
        if (sp.level > d.slots.length) errs.push(`L${L}: ${sid} is level ${sp.level}, no slot`);
        if (!sp.classes.includes(sheet.class) && !speciesCantrips.has(sid) && !house.has(sid) && !mi) errs.push(`L${L}: ${sid} not on ${sheet.class} list`);
        if (sp.level === 0 && !d.cantrips.includes(sid)) errs.push(`L${L}: cantrip ${sid} listed as prepared spell`);
      }
    } else if (Object.keys(sheet.spells || {}).length && !(sheet.species === 'tiefling')) {
      errs.push('non-caster has spells');
    }
  }
  return errs;
}

// Packs may carry extra homebrew rules (subclasses, feats). Returns a merged copy.
export function extendSrd(srd, rules) {
  if (!rules) return srd;
  const out = { ...srd, classes: { ...srd.classes }, feats: { ...srd.feats, ...(rules.feats || {}) } };
  for (const [cls, subs] of Object.entries(rules.subclasses || {})) {
    if (!out.classes[cls]) continue;
    out.classes[cls] = { ...out.classes[cls], subclasses: { ...out.classes[cls].subclasses } };
    for (const [id, sub] of Object.entries(subs)) out.classes[cls].subclasses[id] = { ...sub, homebrew: true };
  }
  return out;
}

// ---- Party building ----
export function partyScore(chars) {
  const roles = chars.map((c) => c.role);
  let s = 0;
  if (roles.some((r) => FRONT.includes(r))) s += 3;
  if (roles.some((r) => SUPPORTISH.includes(r))) s += 3;
  s += new Set(roles).size;
  return s;
}

// Fill up to `size` using a pick function (rng.pick or deterministic).
export function autoFill(current, pool, size, rng) {
  const party = [...current];
  const avail = pool.filter((c) => !party.some((p) => p.id === c.id));
  const need = () => {
    const roles = party.map((c) => c.role);
    if (!roles.some((r) => FRONT.includes(r))) return FRONT;
    if (!roles.some((r) => SUPPORTISH.includes(r))) return SUPPORTISH;
    return null;
  };
  while (party.length < size && avail.length) {
    const want = need();
    let options = want ? avail.filter((c) => want.includes(c.role)) : avail.filter((c) => !party.some((p) => p.role === c.role));
    if (!options.length) options = avail;
    const pick = rng ? rng.pick(options) : options[0];
    party.push(pick);
    avail.splice(avail.indexOf(pick), 1);
  }
  return party;
}

// ---- Companions ----
// Companions scale with party level so they never outshine the party at levels 1-5.
export function scaleCompanion(comp, srd, partyLevel) {
  const base = comp.statBlock || srd.monsters[comp.baseMonster] || {};
  const L = Math.max(1, Math.min(5, partyLevel));
  const capHp = 12 + 9 * L;
  const hp = Math.min(base.hp ?? 30, capHp);
  const toHit = Math.min(base.attacks?.[0]?.toHit ?? 4, 3 + Math.ceil(L / 2));
  const dmgDie = L <= 2 ? '1d8' : L <= 4 ? '1d10' : '2d6';
  const strMod = mod(base.abilities?.[0] ?? 14);
  return {
    hpMax: hp, ac: Math.min(base.ac ?? 13, 12 + Math.ceil(L / 2)), speed: base.speed ?? 30, size: comp.size || base.size || 'M',
    attacks: [{ name: comp.attackName || base.attacks?.[0]?.name || 'Strike', toHit, dmg: `${dmgDie}+${Math.min(3, Math.max(1, strMod))}`, type: base.attacks?.[0]?.type || 'bludgeoning', range: 5 }],
    regen: (comp.traits || []).includes('regeneration') ? Math.min(5, 1 + L) : 0,
    weakTo: comp.weakTo || [], resist: comp.resist || []
  };
}

export function companionsFor(partyIds, companions) {
  return companions.filter((c) => partyIds.includes(c.owner));
}

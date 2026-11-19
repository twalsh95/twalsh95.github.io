// Rules math (SRD 5.2 lite). Pure functions, no DOM.
export const mod = (score) => Math.floor((score - 10) / 2);
export const fmt = (n) => (n >= 0 ? '+' + n : String(n));
const ABIL = ['str', 'dex', 'con', 'int', 'wis', 'cha'];

export function parseDice(expr) {
  // "2d6+3", "1d8", "4", "3d4+3"
  const m = String(expr).replace(/\s/g, '').match(/^(?:(\d*)d(\d+))?([+-]\d+)?$|^(\d+)$/);
  if (!m) throw new Error('bad dice ' + expr);
  if (m[4]) return { count: 0, sides: 0, bonus: +m[4] };
  return { count: m[2] ? +(m[1] || 1) : 0, sides: m[2] ? +m[2] : 0, bonus: m[3] ? +m[3] : 0 };
}

export function rollDamage(expr, rng, { crit = false, extraMod = 0, gwf = false } = {}) {
  const d = parseDice(expr);
  const n = d.count * (crit ? 2 : 1);
  const dice = [];
  for (let i = 0; i < n; i++) { let v = rng.die(d.sides); if (gwf && v < 3) v = 3; dice.push(v); }
  return { dice, total: Math.max(0, dice.reduce((s, x) => s + x, 0) + d.bonus + extraMod) };
}

function formula(f, ctx) {
  // tiny safe evaluator for "2*level+int", "max(1,cha)", "pb"
  const src = f.replace(/[a-z]+/g, (w) => (w === 'max' ? 'Math.max' : w === 'min' ? 'Math.min' : (w in ctx ? `(${ctx[w]})` : '0')));
  if (!/^[\d\s+\-*/(),.]*$/.test(src.replace(/Math\.(max|min)/g, ''))) return 0;
  return Function(`"use strict";return (${src});`)();
}

// Build the full derived sheet for a character at a given level.
export function derive(sheet, srd, levelOverride) {
  const level = Math.max(1, Math.min(5, levelOverride ?? sheet.level ?? 1));
  const cls = srd.classes[sheet.class];
  if (!cls) throw new Error(`Unknown class ${sheet.class} on ${sheet.name}`);
  const sub = sheet.subclass && level >= 3 ? cls.subclasses[sheet.subclass] : null;
  const species = srd.species[sheet.species];
  const pb = srd.proficiencyByLevel[level];
  const scores = { ...sheet.scores };
  for (const [lv, inc] of Object.entries(sheet.asi || {})) if (+lv <= level) for (const k of ABIL) scores[k] = Math.min(20, scores[k] + (inc[k] || 0));
  const feats = (sheet.feats || []).filter((f) => (f.level || 1) <= level).map((f) => f.id);
  for (const fid of feats) { const ft = srd.feats[fid]; if (ft?.abilityBonus) for (const k of ABIL) scores[k] = Math.min(20, scores[k] + (ft.abilityBonus[k] || 0)); }
  const m = Object.fromEntries(ABIL.map((k) => [k, mod(scores[k])]));
  const ctx = { level, pb, ...m };

  const features = [...cls.features.filter((f) => f.level <= level), ...(sub ? sub.features.filter((f) => f.level <= level) : [])];
  const traits = species?.traits || [];

  // HP
  let hpMax;
  if (sheet.hpByLevel && sheet.hpByLevel[level - 1]) hpMax = sheet.hpByLevel[level - 1];
  else {
    hpMax = cls.hitDie + m.con;
    for (let l = 2; l <= level; l++) hpMax += cls.hitDie / 2 + 1 + m.con;
    for (const t of traits) if (t.hpPerLevel) hpMax += t.hpPerLevel * level;
  }

  // Skills
  const skills = new Set(sheet.skills || []);
  for (const t of traits) if (t.grantsSkill) skills.add(t.grantsSkill);
  const expertise = new Set();
  for (const [lv, list] of Object.entries(sheet.expertise || {})) if (+lv <= level) list.forEach((s) => expertise.add(s));
  for (const [lv, list] of Object.entries(sheet.skillsByLevel || {})) if (+lv <= level) list.forEach((s) => skills.add(s));
  const jack = features.some((f) => f.id === 'jackOfAllTrades');
  const skillMods = {};
  for (const [sk, ab] of Object.entries(srd.skills)) {
    let v = m[ab];
    if (expertise.has(sk)) v += pb * 2; else if (skills.has(sk)) v += pb; else if (jack) v += Math.floor(pb / 2);
    skillMods[sk] = v;
  }
  const saveMods = Object.fromEntries(ABIL.map((k) => [k, m[k] + (cls.saves.includes(k) ? pb : 0)]));

  // AC
  const armor = srd.armor[sheet.armor || 'none'] || srd.armor.none;
  let ac = armor.base + Math.min(m.dex, armor.dexMax);
  if (sheet.shield) ac += 2;
  if (sheet.fightingStyle === 'defense' && armor.type !== 'none') ac += 1;
  const mageArmorAC = 13 + m.dex;

  // Spellcasting
  const casterInfo = cls.caster;
  let spellAbility = casterInfo?.ability || null;
  const slots = casterInfo ? [...srd.fullCasterSlots[level]] : [];
  const cantrips = new Set();
  const prepared = new Set();
  for (const [lv, list] of Object.entries(sheet.cantrips || {})) if (+lv <= level) list.forEach((s) => cantrips.add(s));
  for (const [lv, list] of Object.entries(sheet.spells || {})) if (+lv <= level) list.forEach((s) => prepared.add(s));
  for (const t of traits) if (t.grantsCantrip) { cantrips.add(t.grantsCantrip); if (!spellAbility) spellAbility = 'cha'; }
  if (sub?.domainSpells) sub.domainSpells.forEach((s) => { const sp = srd.spells[s]; if (sp && (sp.level <= slots.length)) prepared.add(s); });
  const spellMod = spellAbility ? m[spellAbility] : 0;
  const spellAttack = pb + spellMod;
  const spellDC = 8 + pb + spellMod;

  // Weapons / attacks
  const attacks = [];
  for (const wid of sheet.weapons || []) {
    const w = srd.weapons[wid];
    if (!w) continue;
    const useDex = w.ranged || (w.props.includes('finesse') && m.dex > m.str);
    const ab = useDex ? m.dex : m.str;
    let toHit = ab + pb;
    if (w.ranged && sheet.fightingStyle === 'archery') toHit += 2;
    const dmgMod = ab;
    attacks.push({ id: wid, name: w.name, toHit, dmg: w.dmg, dmgMod, type: w.type, ranged: !!w.ranged, thrown: w.props.includes('thrown'), range: w.range ? w.range[0] : 5, longRange: w.range ? w.range[1] : 5, finesse: w.props.includes('finesse') || !!w.ranged, twoHanded: w.props.includes('two-handed') || w.props.includes('heavy') });
  }
  if (!attacks.length) attacks.push({ id: 'unarmed', name: 'Unarmed strike', toHit: m.str + pb, dmg: '1', dmgMod: m.str, type: 'bludgeoning', range: 5 });

  // Resources
  const resources = {};
  const addRes = (r) => {
    let max = r.max != null ? (Array.isArray(r.max) ? r.max[level] : r.max) : formula(r.maxFormula, ctx);
    if (max > 0) resources[r.id] = { max, recharge: level >= 5 && r.rechargeAt5 ? r.rechargeAt5 : r.recharge };
  };
  for (const f of features) if (f.resource) addRes(f.resource);
  for (const t of traits) if (t.resource) addRes(t.resource);
  for (const fid of feats) if (srd.feats[fid]?.resource) addRes(srd.feats[fid].resource);

  const critRange = features.find((f) => f.critRange)?.critRange || 20;
  const sneak = features.find((f) => f.id === 'sneakAttack');
  const inspireDie = level >= 5 ? 8 : 6;
  const has = (id) => features.some((f) => f.id === id) || traits.some((t) => t.id === id) || feats.includes(id);
  const resist = traits.flatMap((t) => t.resist || []);

  return {
    id: sheet.id, name: sheet.name, level, pb, scores, mods: m, hpMax, ac, mageArmorAC, speed: species?.speed || 30, size: species?.size || 'M',
    skills: [...skills], expertise: [...expertise], skillMods, saveMods, saves: cls.saves, features, traits, feats,
    caster: !!spellAbility, spellAbility, spellMod, spellAttack, spellDC, slots, cantrips: [...cantrips], prepared: [...prepared],
    attacks, resources, critRange, sneakDice: sneak ? sneak.dice[level] : 0, inspireDie, has, resist,
    initiative: m.dex + (feats.includes('alert') ? pb : 0), initAdv: has('remarkableAthlete'),
    rerollOnes: traits.some((t) => t.rerollOnes), role: sheet.role || cls.role, className: cls.name, subclassName: sub?.name || null,
    speciesName: species?.name || sheet.species, darkvision: species?.darkvision || 0
  };
}

// A d20 test. mode: 'adv' | 'dis' | null. Returns a full, explainable result.
export function d20Test({ bonus = 0, mode = null, rng, rerollOnes = false, critRange = 20 }) {
  const one = () => { let r = rng.die(20); let rerolled = false; if (rerollOnes && r === 1) { r = rng.die(20); rerolled = true; } return { r, rerolled }; };
  const a = one();
  let b = null, nat = a.r;
  if (mode) { b = one(); nat = mode === 'adv' ? Math.max(a.r, b.r) : Math.min(a.r, b.r); }
  return { rolls: b ? [a.r, b.r] : [a.r], nat, bonus, total: nat + bonus, mode, crit: nat >= critRange, fumble: nat === 1, rerolled: a.rerolled || (b && b.rerolled) };
}

export function combineMode(advReasons, disReasons) {
  if (advReasons.length && !disReasons.length) return 'adv';
  if (disReasons.length && !advReasons.length) return 'dis';
  return null; // both or neither cancel out
}

// Six-tier margin outcome for a check vs DC.
export function tierOf(result, dc) {
  if (result.nat === 20) return 'critSuccess';
  if (result.nat === 1) return 'critFail';
  const margin = result.total - dc;
  if (margin >= 5) return 'successBig';
  if (margin >= 0) return 'success';
  if (margin <= -5) return 'failBig';
  return 'fail';
}
export const isSuccessTier = (t) => t === 'success' || t === 'successBig' || t === 'critSuccess';

export function explainRoll(res, dc) {
  const dice = res.rolls.length > 1 ? `${res.rolls.join(' and ')} (${res.mode === 'adv' ? 'advantage: keep higher' : 'disadvantage: keep lower'}) → ${res.nat}` : `${res.nat}`;
  const s = `You rolled ${dice}, ${fmt(res.bonus)} = ${res.total}`;
  return dc != null ? `${s} vs DC ${dc}.` : s + '.';
}

// Runtime character state (what changes during play).
export function newRuntime(sheet, srd, level) {
  const d = derive(sheet, srd, level);
  return {
    id: sheet.id, sheet, level: d.level, hp: d.hpMax, tempHp: 0, slotsUsed: d.slots.map(() => 0),
    res: Object.fromEntries(Object.keys(d.resources).map((k) => [k, 0])), conditions: [], concentration: null,
    mageArmor: false, deathSaves: { s: 0, f: 0 }, stable: false, items: [...(sheet.items || [])], gold: sheet.gold ?? 10,
    lattice: d.resources.lattice ? d.resources.lattice.max : 0
  };
}

export function slotsLeft(rt, d) { return d.slots.map((n, i) => n - (rt.slotsUsed[i] || 0)); }
export function resLeft(rt, d, id) { return d.resources[id] ? d.resources[id].max - (rt.res[id] || 0) : 0; }
export function hasSlot(rt, d, level) { return slotsLeft(rt, d).some((n, i) => i + 1 >= level && n > 0); }
export function spendSlot(rt, d, level) {
  const left = slotsLeft(rt, d);
  for (let i = level - 1; i < left.length; i++) if (left[i] > 0) { rt.slotsUsed[i] = (rt.slotsUsed[i] || 0) + 1; return i + 1; }
  return 0;
}

export function rest(rt, d, kind, rng) {
  if (kind === 'long') {
    rt.hp = d.hpMax; rt.tempHp = 0; rt.slotsUsed = d.slots.map(() => 0);
    for (const k of Object.keys(rt.res)) rt.res[k] = 0;
    rt.conditions = rt.conditions.filter((c) => c === 'exhaustion');
    rt.deathSaves = { s: 0, f: 0 }; rt.stable = false; rt.concentration = null;
    if (d.resources.lattice) rt.lattice = d.resources.lattice.max;
  } else {
    // short rest: spend hit dice loosely as "half of missing HP back", recharge short resources
    const missing = d.hpMax - rt.hp;
    rt.hp = Math.min(d.hpMax, rt.hp + Math.ceil(missing / 2));
    for (const [k, r] of Object.entries(d.resources)) {
      if (r.recharge === 'short') rt.res[k] = 0;
      if (r.recharge === 'short1') rt.res[k] = Math.max(0, (rt.res[k] || 0) - 1);
    }
    if (d.resources.arcaneRecovery && !rt.res.arcaneRecovery) {
      let budget = Math.ceil(d.level / 2);
      for (let i = rt.slotsUsed.length - 1; i >= 0; i--) while (rt.slotsUsed[i] > 0 && budget >= i + 1) { rt.slotsUsed[i]--; budget -= i + 1; }
      rt.res.arcaneRecovery = 1;
    }
  }
}

export function levelUp(rt, srd, newLevel) {
  const before = derive(rt.sheet, srd, rt.level);
  const after = derive(rt.sheet, srd, newLevel);
  rt.level = after.level;
  rt.hp = Math.min(after.hpMax, rt.hp + (after.hpMax - before.hpMax));
  rt.slotsUsed = after.slots.map((_, i) => rt.slotsUsed[i] || 0);
  for (const k of Object.keys(after.resources)) if (rt.res[k] == null) rt.res[k] = 0;
  if (after.resources.lattice && !before.resources.lattice) rt.lattice = after.resources.lattice.max;
  return { before, after, gained: after.features.filter((f) => !before.features.some((g) => g.id === f.id)) };
}

// Concentration: dropping when damaged (DC 10 or half damage) — returns whether kept.
export function concentrationCheck(rt, d, dmg, rng) {
  if (!rt.concentration) return true;
  const dc = Math.max(10, Math.floor(dmg / 2));
  const r = d20Test({ bonus: d.saveMods.con, rng });
  if (r.total < dc) { rt.concentration = null; return false; }
  return true;
}

// Apply damage with temp HP, resistances, ward lattice. Returns details.
export function applyDamage(rt, d, amount, type, rng) {
  let dmg = amount;
  if (d.resist.includes(type)) dmg = Math.floor(dmg / 2);
  let soaked = 0;
  if (rt.lattice > 0) { soaked = Math.min(rt.lattice, dmg); rt.lattice -= soaked; dmg -= soaked; }
  const fromTemp = Math.min(rt.tempHp, dmg); rt.tempHp -= fromTemp; dmg -= fromTemp;
  const before = rt.hp;
  rt.hp = Math.max(0, rt.hp - dmg);
  let relentless = false;
  if (rt.hp === 0 && before > 0 && d.resources.relentless && !rt.res.relentless) { rt.hp = 1; rt.res.relentless = 1; relentless = true; }
  const keptConc = concentrationCheck(rt, d, amount, rng);
  if (rt.hp === 0 && !rt.conditions.includes('unconscious')) rt.conditions.push('unconscious', 'prone');
  return { dealt: before - rt.hp, soaked, relentless, droppedConcentration: !keptConc };
}

export function heal(rt, d, amount) {
  const before = rt.hp;
  rt.hp = Math.min(d.hpMax, rt.hp + amount);
  if (rt.hp > 0) { rt.conditions = rt.conditions.filter((c) => c !== 'unconscious'); rt.deathSaves = { s: 0, f: 0 }; rt.stable = false; }
  return rt.hp - before;
}

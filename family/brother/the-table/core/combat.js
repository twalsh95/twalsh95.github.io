// Tactical combat on a square grid (5-foot squares). Pure state transitions.
// House rule (homebrew): nobody dies at this table. A character who fails three
// death saves is "taken out" and wakes after the fight with 1 HP.
import { derive, d20Test, rollDamage, applyDamage, heal, spendSlot, hasSlot, resLeft, mod } from './rules.js';
import { buildEncounter } from './variety.js';
import { shortName } from './text.js';

export const LEGEND = {
  '.': { t: 'floor' }, '#': { t: 'wall', block: true, los: true }, '~': { t: 'water', cost: 2 }, '*': { t: 'ice', cost: 2, slick: true },
  '^': { t: 'rubble', cost: 2 }, 's': { t: 'snow', cost: 2 }, 'c': { t: 'crate', block: true, cover: true }, 'h': { t: 'lowwall', cost: 2, cover: true },
  'D': { t: 'door' }, 'X': { t: 'exit' }, 'G': { t: 'goal' }, 'f': { t: 'fire', hazard: 'fire' }, 'P': { t: 'floor', spawn: 'party' },
  'E': { t: 'floor', spawn: 'foe' }, 'N': { t: 'floor', spawn: 'npc' }, 'L': { t: 'floor', spawn: 'leader' }, 'C': { t: 'floor', spawn: 'companion' }
};

export function parseMap(def) {
  const rows = def.rows;
  const h = rows.length, w = Math.max(...rows.map((r) => r.length));
  const tiles = [];
  const spawns = { party: [], foe: [], npc: [], leader: [], companion: [] };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const ch = rows[y][x] || '#';
    const L = LEGEND[ch] || LEGEND['.'];
    tiles.push(ch);
    if (L.spawn) spawns[L.spawn].push([x, y]);
  }
  return { w, h, tiles, spawns, name: def.name || '', theme: def.theme || 'stone' };
}
export const tileAt = (map, x, y) => (x < 0 || y < 0 || x >= map.w || y >= map.h ? LEGEND['#'] : LEGEND[map.tiles[y * map.w + x]] || LEGEND['.']);
export const dist = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

export function lineOfSight(map, a, b) {
  let x0 = a.x, y0 = a.y; const x1 = b.x, y1 = b.y;
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  while (!(x0 === x1 && y0 === y1)) {
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
    if (x0 === x1 && y0 === y1) break;
    if (tileAt(map, x0, y0).los) return false;
  }
  return true;
}
function coverBonus(map, from, to) {
  // Half cover if a cover tile sits next to the target on the attacker's side.
  const sx = Math.sign(from.x - to.x), sy = Math.sign(from.y - to.y);
  for (const [dx, dy] of [[sx, sy], [sx, 0], [0, sy]]) if ((dx || dy) && tileAt(map, to.x + dx, to.y + dy).cover && dist(from, to) > 1) return 2;
  return 0;
}

const alive = (u) => u && !u.out && u.hp > 0;
const conscious = (u) => alive(u) && !u.conds.includes('unconscious');
const foesOf = (C, u) => Object.values(C.units).filter((v) => v.team !== u.team && alive(v) && !v.escaped);
const friendsOf = (C, u) => Object.values(C.units).filter((v) => v.team === u.team && v.id !== u.id && alive(v) && !v.escaped);
const occupied = (C, x, y, except) => Object.values(C.units).some((v) => v.id !== except && alive(v) && !v.escaped && v.x === x && v.y === y);

export function reachable(C, u) {
  const budget = Math.floor(u.moveLeft / 5);
  const best = new Map([[`${u.x},${u.y}`, 0]]);
  const q = [[u.x, u.y, 0]];
  const blocked = (x, y) => tileAt(C.map, x, y).block || Object.values(C.units).some((v) => v.team !== u.team && alive(v) && !v.escaped && v.x === x && v.y === y);
  while (q.length) {
    q.sort((a, b) => a[2] - b[2]);
    const [x, y, c] = q.shift();
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      if (!dx && !dy) continue;
      const nx = x + dx, ny = y + dy;
      if (blocked(nx, ny)) continue;
      let cost = tileAt(C.map, nx, ny).cost || 1;
      if (u.conds.includes('prone')) cost += 0;
      const nc = c + cost;
      if (nc > budget) continue;
      const k = `${nx},${ny}`;
      if (best.has(k) && best.get(k) <= nc) continue;
      best.set(k, nc); q.push([nx, ny, nc]);
    }
  }
  const out = [];
  for (const [k, c] of best) { const [x, y] = k.split(',').map(Number); if (!occupied(C, x, y, u.id)) out.push({ x, y, cost: c }); }
  return out;
}

// ---------- setup ----------
export function startCombat(S, enc, ctx, rng) {
  const map = parseMap(ctx.campaignMap(S, enc.map));
  const C = { encId: enc.id, round: 1, map, units: {}, order: [], turn: 0, goal: enc.goal || { type: 'defeat' }, log: [], result: null, title: enc.title || 'Fight!' };
  const partyIds = ctx.partyIds(S);
  const sp = [...map.spawns.party];
  const pickSpot = (list, i) => list[i % Math.max(1, list.length)] || [1, 1];
  partyIds.forEach((id, i) => {
    const rt = S.chars[id], d = ctx.derived(S, id);
    const [x, y] = pickSpot(sp, i);
    C.units[id] = { id, kind: 'pc', ref: id, team: 'party', name: shortName(rt.sheet.name), x, y, hp: rt.hp, maxHp: d.hpMax, ac: rt.mageArmor ? Math.max(d.ac, d.mageArmorAC) : d.ac, speed: d.speed, conds: rt.hp <= 0 ? ['unconscious', 'prone'] : [], init: 0 };
  });
  const comps = Object.values(S.companions).filter((c) => c.hp > 0 && !c.waiting);
  comps.forEach((c, i) => {
    const [x, y] = pickSpot(map.spawns.companion.length ? map.spawns.companion : sp.slice(partyIds.length).length ? sp.slice(partyIds.length) : sp, i);
    C.units[c.id] = { id: c.id, kind: 'comp', ref: c.id, team: 'party', name: c.name, x, y, hp: c.hp, maxHp: c.hpMax, ac: c.ac, speed: c.speed, conds: [], big: c.size === 'L', init: 0, attacks: c.attacks };
  });
  // nudge overlapping spawns
  const fixOverlap = (u) => {
    if (!occupied(C, u.x, u.y, u.id) && !tileAt(map, u.x, u.y).block) return;
    for (let r = 1; r < 6; r++) for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) {
      const x = u.x + dx, y = u.y + dy;
      if (!tileAt(map, x, y).block && !occupied(C, x, y, u.id) && x >= 0 && y >= 0 && x < map.w && y < map.h) { u.x = x; u.y = y; return; }
    }
  };
  Object.values(C.units).forEach(fixOverlap);
  const level = ctx.partyLevel(S);
  const roster = buildEncounter(enc, level, partyIds.length, rng.world, ctx.srd, S.settings.chaos);
  let n = 0;
  const foeSpots = [...map.spawns.leader, ...map.spawns.foe];
  for (const grp of roster) {
    const m = ctx.srd.monsters[grp.monster];
    for (let i = 0; i < (grp.count || 1); i++) {
      const id = `foe${++n}`;
      const [x, y] = pickSpot(foeSpots, n - 1);
      const name = (grp.name || m.name) + ((grp.count || 1) > 1 ? ` ${i + 1}` : '');
      C.units[id] = { id, kind: 'enemy', team: 'foe', monster: grp.monster, name, x, y, hp: m.hp, maxHp: m.hp, ac: m.ac, speed: m.speed, conds: [], init: 0, attacks: m.attacks, traits: m.traits || [], ritual: !!grp.ritual, abilities: m.abilities };
      fixOverlap(C.units[id]);
    }
  }
  if (C.goal.type === 'protect' && map.spawns.npc.length) {
    const [x, y] = map.spawns.npc[0];
    C.units.npc = { id: 'npc', kind: 'npc', team: 'party', name: C.goal.npcName || 'Ally', x, y, hp: C.goal.hp || 12, maxHp: C.goal.hp || 12, ac: 11, speed: 30, conds: [], init: -99, passive: true };
  }
  // initiative (dice stream)
  for (const u of Object.values(C.units)) {
    if (u.passive) continue;
    let bonus = 0, mode = null;
    if (u.kind === 'pc') { const d = ctx.derived(S, u.ref); bonus = d.initiative + ctx.quirkInit(S, u.ref); mode = d.initAdv ? 'adv' : null; }
    else bonus = mod(u.abilities?.[1] ?? 12);
    u.init = d20Test({ bonus, mode, rng: rng.dice }).total + (u.kind === 'pc' ? 0.1 : 0);
  }
  C.order = Object.values(C.units).filter((u) => !u.passive).sort((a, b) => b.init - a.init || a.id.localeCompare(b.id)).map((u) => u.id);
  S.combat = C;
  beginTurn(S, ctx, rng);
  return C;
}

function say(S, text, vis = 'all') { S.combat.log.push(text); S.log.push({ k: 'combat', text, vis, step: S.step, sc: S.sceneId, ch: S.chapterIdx }); }

export function currentUnit(S) { const C = S.combat; return C ? C.units[C.order[C.turn]] : null; }

function syncOut(S, u) {
  if (u.kind === 'pc') S.chars[u.ref].hp = u.hp;
  if (u.kind === 'comp') S.companions[u.ref].hp = u.hp;
}

export function beginTurn(S, ctx, rng) {
  const C = S.combat; const u = currentUnit(S);
  if (!u) return;
  u.moveLeft = u.speed; u.action = true; u.bonus = true; u.attacksLeft = 0; u.sneakUsed = false; u.disengaged = false; u.moved = false;
  u.conds = u.conds.filter((c) => c !== 'dodging');
  if (u.slowed) { u.moveLeft = Math.max(0, u.moveLeft - u.slowed); u.slowed = 0; }
  if (u.frozen) { u.frozen--; u.moveLeft = 0; if (!u.frozen) { u.conds = u.conds.filter((c) => c !== 'frozen'); say(S, `${u.name} cracks free of the ice.`); } }
  if (u.kind === 'comp') {
    const comp = S.companions[u.ref];
    if (comp.regen && !u.burned && u.hp > 0 && u.hp < u.maxHp) { u.hp = Math.min(u.maxHp, u.hp + comp.regen); syncOut(S, u); say(S, `${u.name}'s wounds knit closed (+${comp.regen}).`); }
    u.burned = false;
  }
  if (u.kind === 'pc' && u.hp <= 0 && !u.out) {
    const r = rng.dice.die(20);
    const rt = S.chars[u.ref];
    if (r === 20) { u.hp = 1; rt.hp = 1; u.conds = u.conds.filter((c) => c !== 'unconscious'); say(S, `${u.name} gasps awake! (death save: natural 20)`); }
    else if (r >= 10) { rt.deathSaves.s++; say(S, `${u.name} clings on (death save ${r}: success ${rt.deathSaves.s}/3).`); if (rt.deathSaves.s >= 3) { rt.stable = true; say(S, `${u.name} is stable.`); } }
    else { rt.deathSaves.f += r === 1 ? 2 : 1; say(S, `${u.name} slips further (death save ${r}: failure ${Math.min(3, rt.deathSaves.f)}/3).`); if (rt.deathSaves.f >= 3) { u.out = true; say(S, `${u.name} is taken out of the fight. (House rule: they'll wake up afterward.)`); } }
    u.action = false; u.bonus = false; u.moveLeft = 0;
  }
  if (u.conds.includes('incapacitated') || u.conds.includes('paralyzed') || u.conds.includes('stunned') || u.conds.includes('unconscious')) { u.action = false; u.bonus = false; u.moveLeft = 0; }
  if (u.conds.includes('prone') && u.hp > 0 && !u.conds.includes('unconscious') && u.moveLeft > 0) { u.conds = u.conds.filter((c) => c !== 'prone'); u.moveLeft = Math.floor(u.moveLeft / 2); }
}

function endOfTurnSaves(S, ctx, rng, u) {
  for (const [cond, ab] of [['paralyzed', 'wis'], ['incapacitated', 'wis']]) {
    if (u.conds.includes(cond) && u.heldBy) {
      const r = d20Test({ bonus: u.kind === 'enemy' ? mod(u.abilities?.[4] ?? 10) : 0, rng: rng.dice });
      if (r.total >= u.heldDC) { u.conds = u.conds.filter((c) => c !== cond); u.heldBy = null; say(S, `${u.name} shakes off the spell.`); }
    }
  }
}

export function endTurn(S, ctx, rng) {
  const C = S.combat;
  const u = currentUnit(S);
  if (u) endOfTurnSaves(S, ctx, rng, u);
  if (checkEnd(S, ctx)) return;
  for (let guard = 0; guard < 50; guard++) {
    C.turn++;
    if (C.turn >= C.order.length) {
      C.turn = 0; C.round++;
      if (C.goal.type === 'survive' && C.round > C.goal.rounds) { finish(S, 'win', 'You hold out long enough.'); return; }
      if (C.goal.type === 'stop' && C.round > C.goal.rounds) { finish(S, 'lose', 'The ritual completes before you can stop it.'); return; }
      if (C.goal.type === 'protect' && C.goal.rounds && C.round > C.goal.rounds) { finish(S, 'win', 'Help arrives. The attackers scatter.'); return; }
      if (C.round > 20) { finish(S, partyStronger(C) ? 'win' : 'lose', 'The fight breaks apart in exhaustion.'); return; }
      say(S, `Round ${C.round}.`);
    }
    const nu = currentUnit(S);
    if (nu && alive(nu) && !nu.escaped) break;
    if (nu && nu.kind === 'pc' && !nu.out && !nu.escaped && !S.chars[nu.ref].stable) break; // dying PCs still roll
  }
  beginTurn(S, ctx, rng);
}

function partyStronger(C) {
  const sum = (team) => Object.values(C.units).filter((u) => u.team === team && alive(u)).reduce((s, u) => s + u.hp / u.maxHp, 0);
  return sum('party') >= sum('foe');
}

export function checkEnd(S, ctx) {
  const C = S.combat;
  if (!C || C.result) return true;
  const party = Object.values(C.units).filter((u) => u.team === 'party' && u.kind !== 'npc');
  const foes = Object.values(C.units).filter((u) => u.team === 'foe');
  if (party.every((u) => !conscious(u) || u.escaped) && !party.some((u) => u.escaped)) { finish(S, 'lose', 'The last of you goes down.'); return true; }
  if (C.goal.type === 'escape') {
    const left = party.filter((u) => conscious(u) && !u.escaped);
    if (!left.length && party.some((u) => u.escaped)) { finish(S, 'win', 'You slip away.'); return true; }
  }
  if (C.goal.type === 'protect' && C.units.npc && C.units.npc.hp <= 0) { finish(S, 'lose', `${C.units.npc.name} goes down.`); return true; }
  if (foes.every((u) => !alive(u) || u.fled)) { finish(S, 'win', 'The last enemy falls or flees.'); return true; }
  if (C.goal.type === 'stop' && foes.filter((u) => u.ritual).length && foes.filter((u) => u.ritual).every((u) => !alive(u))) { finish(S, 'win', 'The ritual is broken.'); return true; }
  // morale: most foes down -> the rest surrender
  const up = foes.filter((u) => alive(u) && !u.fled);
  if (foes.length >= 3 && up.length === 1 && up[0].hp < up[0].maxHp / 2) { up[0].fled = true; say(S, `${up[0].name} throws down their weapon and runs.`); finish(S, 'win', 'The last enemy breaks and runs.'); return true; }
  return false;
}

function finish(S, result, why) {
  const C = S.combat;
  C.result = result; C.why = why;
  say(S, why);
  for (const u of Object.values(C.units)) {
    if (u.kind === 'pc') { const rt = S.chars[u.ref]; rt.hp = Math.max(u.out ? 1 : 0, u.hp); if (rt.hp <= 0 && result === 'win') rt.hp = 1; if (rt.hp > 0) rt.conditions = rt.conditions.filter((c) => c !== 'unconscious' && c !== 'prone'); rt.deathSaves = { s: 0, f: 0 }; rt.stable = false; }
    if (u.kind === 'comp') S.companions[u.ref].hp = Math.max(1, u.hp);
  }
}

// ---------- actions ----------
export function moveTo(S, ctx, rng, uid, x, y) {
  const C = S.combat; const u = C.units[uid];
  const opt = reachable(C, u).find((p) => p.x === x && p.y === y);
  if (!opt) return { error: 'Out of reach.' };
  // opportunity attacks from foes whose reach we leave
  if (!u.disengaged) for (const f of foesOf(C, u)) {
    if (f.kind === 'npc' || !conscious(f) || f.reactionUsed || f.conds.includes('charmed')) continue;
    if (dist(f, u) <= 1 && dist(f, { x, y }) > 1) { f.reactionUsed = true; say(S, `${f.name} swings as ${u.name} pulls away!`); attackRoll(S, ctx, rng, f, u, 0, { opportunity: true }); if (!alive(u)) return { ok: true }; }
  }
  u.x = x; u.y = y; u.moveLeft -= opt.cost * 5; u.moved = true;
  const t = tileAt(C.map, x, y);
  if (t.hazard === 'fire') { const dmg = rng.dice.die(4); damageUnit(S, ctx, rng, u, dmg, 'fire'); say(S, `${u.name} steps through flames (${dmg} fire).`); }
  if (t.t === 'exit' && C.goal.type === 'escape' && u.team === 'party') { u.escaped = true; say(S, `${u.name} gets clear!`); }
  checkEnd(S, ctx);
  return { ok: true };
}

function advState(S, att, tgt, ranged) {
  const adv = [], dis = [];
  const C = S.combat;
  if (tgt.conds.some((c) => ['restrained', 'paralyzed', 'stunned', 'unconscious', 'frozen'].includes(c))) adv.push('target helpless');
  if (tgt.conds.includes('prone')) (ranged ? dis : adv).push('target prone');
  if (att.conds.includes('invisible')) adv.push('unseen attacker');
  if (att.hidden) adv.push('hidden');
  if (tgt.conds.includes('invisible')) dis.push('target invisible');
  if (tgt.conds.includes('dodging')) dis.push('target dodging');
  if (att.conds.includes('poisoned') || att.conds.includes('frightened') || att.conds.includes('restrained')) dis.push('attacker hampered');
  if (tgt.markAdv) adv.push('opening');
  if (att.disNext) dis.push('rattled');
  if (att.aimed) adv.push('steady aim');
  if (ranged && foesOf(C, att).some((f) => dist(f, att) <= 1 && conscious(f))) dis.push('enemy too close');
  if ((att.traits || []).includes('packTactics') && friendsOf(C, att).some((f) => dist(f, tgt) <= 1 && conscious(f))) adv.push('pack tactics');
  return { mode: adv.length && !dis.length ? 'adv' : dis.length && !adv.length ? 'dis' : null, adv, dis };
}

function damageUnit(S, ctx, rng, u, amount, type) {
  if (u.kind === 'pc') {
    const rt = S.chars[u.ref]; const d = ctx.derived(S, u.ref);
    const wasUp = rt.hp > 0;
    if (!wasUp) { rt.deathSaves.f += 1; if (rt.deathSaves.f >= 3) u.out = true; return; }
    const r = applyDamage(rt, d, amount, type, rng.dice);
    u.hp = rt.hp;
    if (r.soaked) say(S, `${u.name}'s ward soaks ${r.soaked}.`);
    if (r.relentless) say(S, `${u.name} refuses to fall!`);
    if (r.droppedConcentration) { say(S, `${u.name} loses concentration.`); dropConcentration(S, u.ref); }
    if (rt.hp <= 0) { u.conds = [...new Set([...u.conds, 'unconscious', 'prone'])]; say(S, `${u.name} drops!`); }
  } else if (u.kind === 'comp') {
    const comp = S.companions[u.ref];
    let dmg = amount;
    if ((comp.weakTo || []).includes(type)) { dmg = Math.ceil(dmg * 1.5); u.burned = true; comp.comfort = Math.max(-5, (comp.comfort || 0) - 1); }
    if ((comp.resist || []).includes(type)) dmg = Math.floor(dmg / 2);
    u.hp = Math.max(0, u.hp - dmg); comp.hp = u.hp;
    if (u.hp <= 0) { u.conds.push('unconscious'); say(S, `${u.name} is knocked out!`); }
  } else {
    let dmg = amount;
    u.hp = Math.max(0, u.hp - dmg);
    if (u.conds.includes('charmed') || u.asleep) { u.conds = u.conds.filter((c) => c !== 'charmed' && c !== 'unconscious'); u.asleep = false; }
    if (type === 'fire' && u.frozen) { u.frozen = 0; u.conds = u.conds.filter((c) => c !== 'frozen'); }
    if (u.hp <= 0) say(S, `${u.name} goes down.`);
  }
}

function dropConcentration(S, charId) {
  const C = S.combat; if (!C) return;
  for (const v of Object.values(C.units)) if (v.heldBy === charId) { v.conds = v.conds.filter((c) => !['paralyzed', 'incapacitated', 'unconscious', 'charmed'].includes(c)); v.heldBy = null; v.asleep = false; }
  for (const v of Object.values(C.units)) if (v.invisBy === charId) { v.conds = v.conds.filter((c) => c !== 'invisible'); v.invisBy = null; }
  if (S.chars[charId]) S.chars[charId].concentration = null;
}

export function attackRoll(S, ctx, rng, att, tgt, attackIdx = 0, opts = {}) {
  const C = S.combat;
  let toHit, dmg, dmgMod = 0, type, ranged = false, critRange = 20, finesse = false, name, gwf = false;
  if (att.kind === 'pc') {
    const d = ctx.derived(S, att.ref);
    const a = d.attacks[attackIdx] || d.attacks[0];
    toHit = a.toHit; dmg = a.dmg; dmgMod = a.dmgMod; type = a.type; ranged = a.ranged || (a.thrown && dist(att, tgt) > 1); critRange = d.critRange; finesse = a.finesse; name = a.name;
    gwf = a.twoHanded && d.feats.includes('greatWeaponFighting');
  } else {
    const a = att.attacks[attackIdx] || att.attacks[0];
    toHit = a.toHit; dmg = a.dmg; type = a.type; ranged = (a.range || 5) > 5 && dist(att, tgt) > 1; name = a.name;
  }
  const { mode, adv, dis } = advState(S, att, tgt, ranged);
  const r = d20Test({ bonus: toHit, mode, rng: rng.dice, critRange, rerollOnes: att.kind === 'pc' && ctx.derived(S, att.ref).rerollOnes });
  const ac = tgt.ac + coverBonus(C.map, att, tgt) + (tgt.shielded ? 5 : 0);
  att.hidden = false; att.disNext = false; att.aimed = false; tgt.markAdv = false;
  if (att.conds.includes('invisible') && att.invisBy) { att.conds = att.conds.filter((c) => c !== 'invisible'); }
  const modeTxt = mode ? ` (${mode === 'adv' ? 'advantage: ' + adv.join(', ') : 'disadvantage: ' + dis.join(', ')})` : '';
  if (att.blessed && !r.fumble) { const b = rng.dice.die(4); r.total += b; say(S, `Bless adds ${b}.`); }
  if (att.inspired && !r.fumble && !r.crit && r.total < ac) { const b = rng.dice.die(att.inspired); r.total += b; att.inspired = 0; say(S, `${att.name} spends Bardic Inspiration: +${b}.`); }
  const hit = !r.fumble && (r.crit || r.total >= ac);
  // Wizard Shield reaction for PCs: AI auto-casts if it would turn a hit into a miss.
  if (hit && !r.crit && tgt.kind === 'pc' && !tgt.reactionUsed) {
    const d = ctx.derived(S, tgt.ref); const rt = S.chars[tgt.ref];
    if (d.prepared.includes('shield') && hasSlot(rt, d, 1) && r.total < ac + 5) { spendSlot(rt, d, 1); tgt.shielded = true; tgt.reactionUsed = true; say(S, `${tgt.name} snaps up a shimmering Shield! The ${name} glances off.`); return { hit: false }; }
  }
  if (!hit) { say(S, `${att.name} ${name ? 'attacks with ' + name : 'attacks'} ${tgt.name}: ${r.total} vs AC ${ac}${modeTxt}. Miss.`); return { hit: false, roll: r }; }
  let extra = 0;
  if (att.kind === 'pc') {
    const d = ctx.derived(S, att.ref);
    if (d.sneakDice && finesse && !att.sneakUsed && (mode === 'adv' || (mode !== 'dis' && friendsOf(C, att).some((f) => dist(f, tgt) <= 1 && conscious(f))))) {
      extra += rollDamage(`${d.sneakDice}d6`, rng.dice, { crit: r.crit }).total; att.sneakUsed = true;
    }
    const rt = S.chars[att.ref];
    if (d.resources.gambitDice && resLeft(rt, d, 'gambitDice') > 0 && !opts.opportunity) {
      rt.res.gambitDice++; const g = rng.dice.die(8); extra += g; tgt.markAdv = true; say(S, `${att.name} spends a gambit die (+${g}) and sets up an opening.`);
    }
  }
  const dm = rollDamage(dmg, rng.dice, { crit: r.crit, extraMod: dmgMod + extra, gwf });
  say(S, `${att.name} ${r.crit ? 'CRITS' : 'hits'} ${tgt.name} with ${name}: ${r.total} vs AC ${ac}${modeTxt}. ${dm.total} ${type} damage${extra ? ' (with extra dice)' : ''}.`);
  damageUnit(S, ctx, rng, tgt, dm.total, type);
  if (att.kind === 'enemy' && (att.attacks[attackIdx] || att.attacks[0]).knockProne && alive(tgt) && !tgt.big) {
    const sv = d20Test({ bonus: tgt.kind === 'pc' ? ctx.derived(S, tgt.ref).saveMods.str : 1, rng: rng.dice });
    if (sv.total < 11) { tgt.conds.push('prone'); say(S, `${tgt.name} is knocked prone.`); }
  }
  return { hit: true, roll: r, damage: dm.total };
}

function saveFor(S, ctx, u, ab) {
  if (u.kind === 'pc') return ctx.derived(S, u.ref).saveMods[ab];
  const idx = ['str', 'dex', 'con', 'int', 'wis', 'cha'].indexOf(ab);
  return mod(u.abilities?.[idx] ?? 10);
}

export function castSpell(S, ctx, rng, caster, spellId, target, slotLevel) {
  const C = S.combat; const sp = ctx.srd.spells[spellId]; const rt = S.chars[caster.ref]; const d = ctx.derived(S, caster.ref);
  if (!sp) return { error: 'Unknown spell.' };
  let used = 0;
  if (sp.level > 0) { used = spendSlot(rt, d, slotLevel || sp.level); if (!used) return { error: 'No spell slot left.' }; }
  if (sp.concentration) { if (rt.concentration) dropConcentration(S, caster.ref); rt.concentration = spellId; }
  const lvl = Math.max(used, sp.level);
  const cantripDice = (expr) => (sp.scales && d.level >= 5 ? expr.replace(/^1d/, '2d') : expr);
  const upcast = (expr) => (lvl > sp.level && sp.level > 0 ? expr.replace(/^(\d+)d/, (m, n) => `${+n + (lvl - sp.level)}d`) : expr);
  const tName = target?.name || 'the area';
  say(S, `${caster.name} casts ${sp.name}${used > sp.level ? ` (level ${used})` : ''}${target ? ' at ' + tName : ''}.`);
  if (sp.heal) {
    const targets = sp.massHeal ? Object.values(C.units).filter((v) => v.team === 'party' && alive(v) || (v.kind === 'pc' && !v.out)).slice(0, 6) : [target];
    for (const t of targets) {
      if (!t) continue;
      let amt = rollDamage(upcast(sp.heal), rng.dice).total + (sp.healMod ? d.spellMod : 0) + (d.has('discipleOfLife') ? 2 + lvl : 0);
      healUnit(S, ctx, t, amt);
    }
    return { ok: true };
  }
  if (sp.acSet) { rt.mageArmor = true; caster.ac = Math.max(caster.ac, d.mageArmorAC); return { ok: true }; }
  if (sp.acBonusAlly && target) { target.ac += 2; target.sof = caster.ref; return { ok: true }; }
  if (sp.buff === 'bless') { for (const v of Object.values(C.units).filter((v) => v.team === 'party' && alive(v)).slice(0, 3)) v.blessed = true; say(S, 'A warm certainty settles over the party (Bless).'); return { ok: true }; }
  if (sp.buff === 'aid') { for (const v of Object.values(C.units).filter((v) => v.team === 'party' && v.kind === 'pc').slice(0, 3)) { v.maxHp += 5; healUnit(S, ctx, v, 5); } return { ok: true }; }
  if (sp.buff === 'heroism' && target) { target.tempHp = (target.tempHp || 0) + d.spellMod; if (target.kind === 'pc') S.chars[target.ref].tempHp += d.spellMod; return { ok: true }; }
  if (sp.condition === 'invisible' && target) { target.conds.push('invisible'); target.invisBy = caster.ref; return { ok: true }; }
  if (sp.teleport) return { ok: true, teleport: sp.teleport / 5 };
  if (sp.stabilize && target && target.kind === 'pc') { S.chars[target.ref].stable = true; say(S, `${target.name} is stabilized.`); return { ok: true }; }
  if (!target) return { ok: true };
  // area targets: the target plus other foes within `area` squares of it
  const targets = sp.area ? foesOf(C, caster).filter((f) => dist(f, target) <= sp.area) : [target];
  if (sp.attack) {
    const rays = sp.rays ? sp.rays + Math.max(0, lvl - sp.level) : 1;
    for (let i = 0; i < rays; i++) {
      if (!alive(target)) break;
      const { mode, adv, dis } = advState(S, caster, target, sp.attack === 'ranged');
      const r = d20Test({ bonus: d.spellAttack, mode, rng: rng.dice, rerollOnes: d.rerollOnes });
      const ac = target.ac + coverBonus(C.map, caster, target);
      target.markAdv = false;
      if (!r.fumble && (r.crit || r.total >= ac)) {
        const dm = rollDamage(upcast(cantripDice(sp.dmg)), rng.dice, { crit: r.crit, extraMod: sp.addMod ? d.spellMod : 0 });
        say(S, `${sp.name} ${r.crit ? 'critically ' : ''}hits ${target.name} (${r.total} vs AC ${ac}): ${dm.total} ${sp.dmgType}.`);
        damageUnit(S, ctx, rng, target, dm.total, sp.dmgType);
        if (sp.slow) { target.slowed = sp.slow; if ((target.traits || []).includes('freezable') && sp.dmgType === 'cold') { target.frozen = 2; target.conds.push('frozen'); say(S, `Frost races over ${target.name}'s joints. It locks up, frozen!`); } }
        if (sp.markAdv) target.markAdv = true;
      } else say(S, `${sp.name} misses ${target.name} (${r.total} vs AC ${ac}).`);
    }
    return { ok: true };
  }
  if (sp.autoHit) {
    const dm = rollDamage(sp.dmg.replace(/^3d4/, `${3 + Math.max(0, lvl - 1)}d4`).replace('+3', `+${3 + Math.max(0, lvl - 1)}`), rng.dice);
    say(S, `${sp.name} slams into ${target.name}: ${dm.total} force.`); damageUnit(S, ctx, rng, target, dm.total, sp.dmgType); return { ok: true };
  }
  if (sp.save) {
    for (const t of targets) {
      if (!alive(t)) continue;
      const sv = d20Test({ bonus: saveFor(S, ctx, t, sp.save), rng: rng.dice });
      const ok = sv.total >= d.spellDC;
      if (sp.dmg) {
        let total = rollDamage(upcast(cantripDice(sp.dmg)), rng.dice).total;
        if (ok) total = sp.half ? Math.floor(total / 2) : (sp.level === 0 && d.has('potentCantrip') ? Math.floor(total / 2) : 0);
        say(S, `${t.name} ${ok ? 'resists' : 'fails'} the ${sp.save.toUpperCase()} save (${sv.total} vs DC ${d.spellDC}): ${total} ${sp.dmgType}.`);
        if (total) damageUnit(S, ctx, rng, t, total, sp.dmgType);
        if (!ok && sp.debuff === 'disOnNextAttack') t.disNext = true;
        if (!ok && sp.push && alive(t)) { const dx = Math.sign(t.x - caster.x), dy = Math.sign(t.y - caster.y); for (let k = 0; k < 2; k++) if (!tileAt(C.map, t.x + dx, t.y + dy).block && !occupied(C, t.x + dx, t.y + dy, t.id)) { t.x += dx; t.y += dy; } }
      } else if (sp.condition) {
        say(S, `${t.name} ${ok ? 'resists' : 'succumbs'} (${sv.total} vs DC ${d.spellDC}).`);
        if (!ok) {
          if (sp.condition === 'unconscious') { t.conds.push('unconscious'); t.asleep = true; t.heldBy = caster.ref; }
          else if (sp.condition === 'incapacitated') { t.conds.push('incapacitated', 'prone'); t.heldBy = caster.ref; t.heldDC = d.spellDC; }
          else if (sp.condition === 'paralyzed') { t.conds.push('paralyzed'); t.heldBy = caster.ref; t.heldDC = d.spellDC; }
          else if (sp.condition === 'charmed') { t.conds.push('charmed'); t.heldBy = caster.ref; }
        }
      }
    }
    return { ok: true };
  }
  return { ok: true };
}

function healUnit(S, ctx, t, amt) {
  if (t.kind === 'pc') { const rt = S.chars[t.ref]; const got = heal(rt, ctx.derived(S, t.ref), amt); t.hp = rt.hp; t.conds = t.conds.filter((c) => c !== 'unconscious'); say(S, `${t.name} regains ${got} HP.`); }
  else { const before = t.hp; t.hp = Math.min(t.maxHp, t.hp + amt); if (t.kind === 'comp') S.companions[t.ref].hp = t.hp; t.conds = t.conds.filter((c) => c !== 'unconscious'); say(S, `${t.name} regains ${t.hp - before} HP.`); }
}

// Non-attack actions and features. Returns {ok} or {error}.
export function doAction(S, ctx, rng, u, act) {
  const C = S.combat;
  const tgt = act.target ? C.units[act.target] : null;
  const pc = u.kind === 'pc';
  const d = pc ? ctx.derived(S, u.ref) : null; const rt = pc ? S.chars[u.ref] : null;
  const needAction = () => { if (!u.action) return 'You have already used your action.'; u.action = false; return null; };
  const needBonus = () => { if (!u.bonus) return 'You have already used your bonus action.'; u.bonus = false; return null; };
  let e;
  switch (act.kind) {
    case 'attack': {
      if (!tgt || !alive(tgt)) return { error: 'Pick a target.' };
      const a = pc ? d.attacks[act.idx || 0] : u.attacks[act.idx || 0];
      const range = a ? Math.floor((a.longRange || a.range || 5) / 5) : 1;
      if (dist(u, tgt) > Math.max(1, range)) return { error: 'Target is out of range.' };
      if (a && (a.ranged || (a.range || 5) > 5) && !lineOfSight(C.map, u, tgt)) return { error: 'No line of sight.' };
      if (u.attacksLeft > 0) u.attacksLeft--;
      else { if ((e = needAction())) return { error: e }; u.attacksLeft = (pc && d.has('extraAttack')) ? 1 : (a?.multi ? a.multi - 1 : 0); }
      if (u.conds.includes('charmed') && tgt.ref === u.heldBy) return { error: 'You can\'t bring yourself to attack them.' };
      attackRoll(S, ctx, rng, u, tgt, act.idx || 0);
      break;
    }
    case 'cast': {
      const sp = ctx.srd.spells[act.id];
      if (!sp || !pc || !(d.cantrips.includes(act.id) || d.prepared.includes(act.id))) return { error: 'You don\'t have that spell ready.' };
      if (sp.level > 0 && !hasSlot(rt, d, sp.level)) return { error: 'No spell slot left for that.' };
      const rangeSq = Math.floor((sp.range || 5) / 5);
      if (tgt && dist(u, tgt) > Math.max(1, rangeSq) && !sp.self) return { error: 'Target is out of range.' };
      if (tgt && sp.range > 5 && !lineOfSight(C.map, u, tgt)) return { error: 'No line of sight.' };
      if (sp.bonus) { if ((e = needBonus())) return { error: e }; } else if (!sp.reaction) { if ((e = needAction())) return { error: e }; }
      const r = castSpell(S, ctx, rng, u, act.id, tgt, act.slot);
      if (r.ok && sp.level > 0 && (sp.tags || []).some((t) => t === 'enchantment' || t === 'illusion') && d.has('beguilingEncore')) {
        const foe = (tgt && tgt.team !== u.team && alive(tgt)) ? tgt : foesOf(C, u).filter((f) => dist(f, u) <= 6).sort((a, b) => dist(a, u) - dist(b, u))[0];
        if (foe) { const sv = d20Test({ bonus: saveFor(S, ctx, foe, 'wis'), rng: rng.dice }); if (sv.total < d.spellDC) { foe.conds.push('charmed'); foe.heldBy = u.ref; say(S, `Beguiling Encore: ${foe.name} is left dazzled and charmed (${sv.total} vs DC ${d.spellDC}).`); } else say(S, `Beguiling Encore: ${foe.name} shrugs it off.`); }
      }
      if (r.teleport && act.x != null) { if (!tileAt(C.map, act.x, act.y).block && !occupied(C, act.x, act.y, u.id) && dist(u, { x: act.x, y: act.y }) <= r.teleport) { u.x = act.x; u.y = act.y; } }
      break;
    }
    case 'dash': if ((e = needAction())) return { error: e }; u.moveLeft += u.speed; say(S, `${u.name} dashes.`); break;
    case 'dodge': if ((e = needAction())) return { error: e }; u.conds.push('dodging'); say(S, `${u.name} takes a defensive stance.`); break;
    case 'disengage': if ((e = needAction())) return { error: e }; u.disengaged = true; say(S, `${u.name} disengages carefully.`); break;
    case 'hide': {
      if ((e = needAction())) return { error: e };
      const st = d20Test({ bonus: pc ? d.skillMods.stealth : 2, rng: rng.dice });
      const watch = Math.max(10, ...foesOf(C, u).map((f) => 10 + mod(f.abilities?.[4] ?? 10)));
      if (st.total >= watch) { u.hidden = true; say(S, `${u.name} slips out of sight (Stealth ${st.total}).`); } else say(S, `${u.name} tries to hide but is spotted (Stealth ${st.total}).`);
      break;
    }
    case 'help': if ((e = needAction())) return { error: e }; if (tgt) { tgt.markAdv = true; say(S, `${u.name} creates an opening against ${tgt.name}.`); } break;
    case 'grab': {
      if (tileAt(C.map, u.x, u.y).t !== 'goal') return { error: 'Stand on the goal square first.' };
      if ((e = needAction())) return { error: e };
      say(S, `${u.name} ${C.goal.type === 'stop' ? 'smashes the ritual focus' : 'grabs the prize'}!`);
      if (C.goal.type === 'steal' || C.goal.type === 'stop') finish(S, 'win', C.goal.type === 'stop' ? 'The ritual is broken.' : 'You have what you came for.');
      break;
    }
    case 'secondWind': {
      if (!pc || resLeft(rt, d, 'secondWind') <= 0) return { error: 'No Second Wind left.' };
      if ((e = needBonus())) return { error: e };
      rt.res.secondWind++; healUnit(S, ctx, u, rng.dice.die(10) + d.level); break;
    }
    case 'actionSurge': if (!pc || resLeft(rt, d, 'actionSurge') <= 0) return { error: 'No Action Surge left.' }; rt.res.actionSurge++; u.action = true; say(S, `${u.name} surges forward with a burst of effort!`); break;
    case 'inspire': {
      if (!pc || resLeft(rt, d, 'bardicInspiration') <= 0 || !tgt) return { error: 'No inspiration to give.' };
      if ((e = needBonus())) return { error: e };
      rt.res.bardicInspiration++; tgt.inspired = d.inspireDie; say(S, `${u.name} inspires ${tgt.name} (d${d.inspireDie}).`); break;
    }
    case 'rally': {
      if (!pc || !d.has('shimmeringRally') || resLeft(rt, d, 'bardicInspiration') <= 0) return { error: 'Not available.' };
      if ((e = needBonus())) return { error: e };
      rt.res.bardicInspiration++;
      const allies = Object.values(C.units).filter((v) => v.team === 'party' && v.kind === 'pc' && alive(v) && dist(v, u) <= 12).slice(0, Math.max(1, d.mods.cha));
      for (const v of allies) { const t = rng.dice.die(d.inspireDie) + d.level; S.chars[v.ref].tempHp = Math.max(S.chars[v.ref].tempHp, t); say(S, `${v.name} shimmers with ${t} temporary HP.`); }
      break;
    }
    case 'cunning': if (!pc || !d.has('cunningAction')) return { error: 'You don\'t have Cunning Action.' }; if ((e = needBonus())) return { error: e }; if (act.id === 'dash') u.moveLeft += u.speed; else if (act.id === 'disengage') u.disengaged = true; else { const st = d20Test({ bonus: d.skillMods.stealth, rng: rng.dice }); u.hidden = st.total >= 12; } say(S, `${u.name} uses Cunning Action (${act.id || 'hide'}).`); break;
    case 'aim': if (!pc || !d.has('steadyAim') || u.moved) return { error: 'You need Steady Aim and to not have moved.' }; if ((e = needBonus())) return { error: e }; u.aimed = true; u.moveLeft = 0; say(S, `${u.name} takes careful aim.`); break;
    case 'breath': {
      if (!pc || resLeft(rt, d, 'breathWeapon') <= 0 || !tgt) return { error: 'No breath left.' };
      if ((e = needAction())) return { error: e };
      rt.res.breathWeapon++;
      for (const f of foesOf(C, u).filter((f) => dist(f, u) <= 3 && dist(f, tgt) <= 1)) {
        const sv = d20Test({ bonus: saveFor(S, ctx, f, 'dex'), rng: rng.dice });
        let dm = rollDamage(d.level >= 5 ? '2d10' : '1d10', rng.dice).total; if (sv.total >= 8 + d.mods.con + d.pb) dm = Math.floor(dm / 2);
        say(S, `${u.name} breathes fire over ${f.name}: ${dm}.`); damageUnit(S, ctx, rng, f, dm, 'fire');
      }
      break;
    }
    case 'potion': {
      const i = rt?.items.indexOf('potionHealing');
      if (!pc || i < 0) return { error: 'No potion.' };
      if ((e = needAction())) return { error: e };
      rt.items.splice(i, 1); healUnit(S, ctx, tgt || u, rollDamage('2d4+2', rng.dice).total); break;
    }
    case 'preserve': {
      if (!pc || !d.has('preserveLife') || resLeft(rt, d, 'channelDivinity') <= 0) return { error: 'Not available.' };
      if ((e = needAction())) return { error: e };
      rt.res.channelDivinity++; let pool = 5 * d.level;
      for (const v of Object.values(C.units).filter((v) => v.team === 'party' && (alive(v) || v.kind === 'pc') && !v.out).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)) {
        const cap = Math.floor(v.maxHp / 2) - v.hp; if (cap <= 0 || pool <= 0) continue; const amt = Math.min(cap, pool); pool -= amt; healUnit(S, ctx, v, amt);
      }
      break;
    }
    case 'spark': {
      if (!pc || !d.resources.channelDivinity || resLeft(rt, d, 'channelDivinity') <= 0 || !tgt) return { error: 'Not available.' };
      if ((e = needAction())) return { error: e };
      rt.res.channelDivinity++; const amt = rollDamage('1d8', rng.dice).total + d.mods.wis;
      if (tgt.team === u.team) healUnit(S, ctx, tgt, amt); else { say(S, `${u.name}'s Divine Spark sears ${tgt.name}: ${amt}.`); damageUnit(S, ctx, rng, tgt, amt, 'radiant'); }
      break;
    }
    default: return { error: 'Unknown action.' };
  }
  checkEnd(S, ctx);
  return { ok: true };
}

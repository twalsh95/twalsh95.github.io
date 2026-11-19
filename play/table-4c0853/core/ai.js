// Computer characters: rule-based, personality-driven.
//  - computerCommand(view, seatId) decides out-of-combat moves using ONLY that
//    seat's view (so a computer character never acts on hidden campaign info).
//  - aiCombatTurn(...) plays one combat turn from board-visible information.
import { mixWords } from './rng.js';
import { dist, reachable, moveTo, doAction, lineOfSight, tileAt } from './combat.js';
import { hasSlot, resLeft } from './rules.js';

export const RUN_QUIRKS = [
  'is convinced today is lucky', 'keeps humming the same three notes', 'is quietly nursing a cold', 'has a pebble in one boot and refuses to stop to fix it',
  'is in an unusually good mood', 'keeps glancing at the sky', 'is hungry and mentions it', 'is trying out a new catchphrase', 'slept badly and says so',
  'is superstitious about crows today', 'is counting every coin twice', 'wants to be asked for advice'
];

const W = {
  persuade: (p) => p.honesty * 0.5 + p.loyalty * 0.3 + (10 - p.bravery) * 0.1,
  deceive: (p) => (10 - p.honesty) * 0.7 + p.curiosity * 0.1,
  intimidate: (p) => p.bravery * 0.6 + (10 - p.caution) * 0.2,
  sneak: (p) => p.caution * 0.6 + p.greed * 0.2,
  force: (p) => p.bravery * 0.6 + (10 - p.caution) * 0.3,
  investigate: (p) => p.curiosity * 0.7 + p.caution * 0.2,
  perceive: (p) => p.caution * 0.5 + p.curiosity * 0.3,
  insight: (p) => p.honesty * 0.3 + p.curiosity * 0.4,
  perform: (p) => (10 - p.caution) * 0.4 + p.curiosity * 0.2 + 1,
  sleight: (p) => p.greed * 0.6 + (10 - p.honesty) * 0.3,
  fight: (p) => p.bravery * 0.7 + (10 - p.caution) * 0.2 - 1,
  wait: (p) => p.caution * 0.4,
  spell: (p) => p.curiosity * 0.5 + 1,
  item: (p) => p.curiosity * 0.3 + p.caution * 0.3
};
export function approachScore(approach, tags = [], p) {
  if (!p) return 4;
  let s = (W[approach] || ((x) => 4))(p);
  if (tags.includes('loot')) s += p.greed * 0.3;
  if (tags.includes('protect') || tags.includes('help')) s += p.loyalty * 0.3;
  if (tags.includes('risky')) s += (p.bravery - p.caution) * 0.3;
  if (tags.includes('honest')) s += (p.honesty - 5) * 0.3;
  if (tags.includes('rest')) s += p.caution * 0.2;
  return s;
}

function noise(view, seat, salt) { return mixWords(`${view.seed}|${view.step}|${seat}|${salt}`, 1)[0] / 0x100000000; }

// ---------- out of combat ----------
export function computerCommand(view, seatId) {
  const p = view.pending;
  if (!p || p.waiting) return null;
  const me = view.party.find((c) => c.seat === seatId);
  const pers = me?.personality || {};
  const bestMod = (chk) => Math.max(...view.party.filter((c) => c.hp > 0).map((c) => modOf(c, chk)));
  switch (p.kind) {
    case 'choice':
    case 'vote': {
      const opts = p.options.filter((o) => !o.locked);
      let best = null, bestS = -1e9;
      opts.forEach((o, i) => {
        let s = approachScore(o.approach, o.tags, pers);
        if (o.check) s += 6 * Math.max(0.05, Math.min(0.95, (21 - (o.check.dc - bestMod(o.check))) / 20));
        if (o.spotlight) s += 1;
        if (o.id === 'breather') s += view.tension * 0.8;
        if (o.id === 'feedCompanion') s += 3;
        s += noise(view, seatId, i) * 2;
        if (s > bestS) { bestS = s; best = o; }
      });
      if (!best) return null;
      return p.kind === 'vote' ? { t: 'vote', seat: seatId, choice: best.id } : { t: 'choose', seat: seatId, choice: best.id };
    }
    case 'actor': return { t: 'actor', seat: seatId, char: p.candidates[0].id };
    case 'roll': return { t: 'roll', seat: seatId };
    case 'reroll': return { t: 'reroll', seat: seatId, use: p.dc - p.total <= 6 ? p.options[0].id : 'none' };
    case 'confirm': return { t: 'confirm', seat: seatId, ok: !!p.interp, approach: p.interp ? undefined : 'investigate' };
    case 'chapterEnd': return { t: 'next', seat: seatId };
    case 'combatEnd': return { t: 'continue', seat: seatId };
    case 'combat': return { t: 'autoTurn', seat: seatId };
    default: return null;
  }
}
function modOf(c, chk) { if (chk.skill) return c.skillMods[chk.skill]; if (chk.save) return c.saveMods[chk.save]; return 0; }

// ---------- combat ----------
const up = (u) => u && !u.out && u.hp > 0 && !u.escaped && !u.fled;
const awake = (u) => up(u) && !u.conds.includes('unconscious');

function stepToward(S, ctx, rng, u, target, want = 1) {
  if (u.moveLeft <= 0) return;
  const C = S.combat;
  const opts = reachable(C, u);
  if (!opts.length) return;
  const here = { x: u.x, y: u.y, cost: 0 };
  const score = (p) => Math.abs(dist(p, target) - want) * 10 + p.cost + (tileAt(C.map, p.x, p.y).hazard ? 30 : 0);
  let best = here, bs = score(here);
  for (const p of opts) { const s = score(p); if (s < bs) { bs = s; best = p; } }
  if (best !== here) moveTo(S, ctx, rng, u.id, best.x, best.y);
}

function nearestFoe(C, u, filter = () => true) {
  return Object.values(C.units).filter((v) => v.team !== u.team && awake(v) && v.kind !== 'npc' && filter(v)).sort((a, b) => dist(u, a) - dist(u, b) || a.hp - b.hp)[0] ||
    Object.values(C.units).filter((v) => v.team !== u.team && up(v) && filter(v)).sort((a, b) => dist(u, a) - dist(u, b))[0];
}

export function aiCombatTurn(S, ctx, r, u) {
  const rng = { dice: r.dice, world: r.world };
  const C = S.combat;
  if (!u || C.result) return;
  if (!up(u) || u.conds.includes('unconscious')) return;
  if (u.conds.some((c) => ['charmed', 'incapacitated', 'paralyzed', 'stunned'].includes(c)) && u.kind === 'enemy') return;
  if (u.kind === 'enemy') return enemyTurn(S, ctx, rng, u);
  if (u.kind === 'comp') return companionTurn(S, ctx, rng, u);
  return pcTurn(S, ctx, rng, u);
}

function attackBest(S, ctx, rng, u, target) {
  for (let i = 0; i < 4 && !C_done(S) && up(target); i++) {
    const res = doAction(S, ctx, rng, u, { kind: 'attack', target: target.id, idx: pickAttackIdx(S, ctx, u, target) });
    if (res.error) break;
    if (!(u.attacksLeft > 0)) break;
    if (!up(target)) { const nt = nearestFoe(S.combat, u); if (nt && dist(u, nt) <= 1) target = nt; else break; }
  }
}
const C_done = (S) => !S.combat || S.combat.result;
function pickAttackIdx(S, ctx, u, target) {
  const list = u.kind === 'pc' ? ctx.derived(S, u.ref).attacks : u.attacks;
  const d = dist(u, target);
  let best = 0, bestScore = -1;
  list.forEach((a, i) => {
    const reach = Math.floor((a.range || 5) / 5);
    const ok = d <= Math.max(1, reach) || (a.thrown && d <= Math.floor((a.longRange || 5) / 5));
    if (!ok) return;
    const melee = (a.range || 5) <= 5 && !a.ranged;
    const s = (d <= 1 ? (melee ? 3 : 0) : (melee ? 0 : 3)) + (a.toHit || 0) * 0.1;
    if (s > bestScore) { bestScore = s; best = i; }
  });
  return best;
}

function enemyTurn(S, ctx, rng, u) {
  const C = S.combat;
  let target;
  if (C.goal.type === 'protect' && C.units.npc && up(C.units.npc) && rng.world.chance(0.5)) target = C.units.npc;
  else target = nearestFoe(C, u);
  if (!target) return;
  const ranged = u.attacks.some((a) => (a.range || 5) > 5);
  const meleeWant = !ranged || dist(u, target) <= 2;
  if (meleeWant) { if (dist(u, target) > 1) stepToward(S, ctx, rng, u, target, 1); }
  else if (dist(u, target) > Math.floor(u.attacks.find((a) => (a.range || 5) > 5).range / 5) || !lineOfSight(C.map, u, target)) stepToward(S, ctx, rng, u, target, 4);
  if (C_done(S)) return;
  const inReach = Object.values(C.units).filter((v) => v.team !== u.team && up(v) && dist(u, v) <= 1);
  if (inReach.length && meleeWant) target = inReach.sort((a, b) => a.hp - b.hp)[0];
  attackBest(S, ctx, rng, u, target);
}

function companionTurn(S, ctx, rng, u) {
  const C = S.combat; const comp = S.companions[u.ref];
  const owner = C.units[comp.owner];
  const order = u.order || 'attack';
  if (order === 'hold') { const t = nearestFoe(C, u, (v) => dist(u, v) <= 1); if (t) attackBest(S, ctx, rng, u, t); return; }
  if (order === 'guard' && owner && up(owner)) {
    if (dist(u, owner) > 1) stepToward(S, ctx, rng, u, owner, 1);
    const t = nearestFoe(C, u, (v) => dist(u, v) <= 1); if (t) attackBest(S, ctx, rng, u, t); return;
  }
  const t = nearestFoe(C, u);
  if (!t) return;
  if (dist(u, t) > 1) stepToward(S, ctx, rng, u, t, 1);
  if (!C_done(S) && dist(u, t) <= 1) attackBest(S, ctx, rng, u, t);
}

function pcTurn(S, ctx, rng, u) {
  const C = S.combat; const d = ctx.derived(S, u.ref); const rt = S.chars[u.ref];
  const allies = Object.values(C.units).filter((v) => v.team === 'party' && v.kind !== 'npc' && !v.escaped);
  const downed = allies.filter((v) => v.kind === 'pc' && v.hp <= 0 && !v.out);
  const hurt = allies.filter((v) => up(v) && v.hp < v.maxHp / 2).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
  const can = (sid) => (d.cantrips.includes(sid) || (d.prepared.includes(sid) && hasSlot(rt, d, ctx.srd.spells[sid].level)));
  // 1) emergency healing
  const needy = downed[0] || hurt[0];
  if (needy) {
    if (can('healingWord') && dist(u, needy) <= 12 && u.bonus) doAction(S, ctx, rng, u, { kind: 'cast', id: 'healingWord', target: needy.id });
    else if (d.has('preserveLife') && resLeft(rt, d, 'channelDivinity') > 0 && (downed.length || hurt.length >= 2) && u.action) doAction(S, ctx, rng, u, { kind: 'preserve' });
    else if (can('cureWounds') && u.action) { if (dist(u, needy) > 1) stepToward(S, ctx, rng, u, needy, 1); if (dist(u, needy) <= 1) doAction(S, ctx, rng, u, { kind: 'cast', id: 'cureWounds', target: needy.id }); }
    else if (needy.id === u.id && resLeft(rt, d, 'secondWind') > 0 && u.bonus) doAction(S, ctx, rng, u, { kind: 'secondWind' });
    else if (u.action && rt.items.includes('potionHealing') && dist(u, needy) <= 1) doAction(S, ctx, rng, u, { kind: 'potion', target: needy.id });
  }
  if (C_done(S)) return;
  // 2) goal play
  if (['escape', 'steal', 'stop'].includes(C.goal.type)) {
    const want = C.goal.type === 'escape' ? 'exit' : 'goal';
    let best = null, bd = 1e9;
    for (let y = 0; y < C.map.h; y++) for (let x = 0; x < C.map.w; x++) if (tileAt(C.map, x, y).t === want) { const dd = dist(u, { x, y }); if (dd < bd) { bd = dd; best = { x, y }; } }
    const closestPc = allies.filter((v) => awake(v) && v.kind === 'pc').sort((a, b) => (best ? dist(a, best) - dist(b, best) : 0))[0];
    if (best && (C.goal.type === 'escape' || closestPc?.id === u.id)) {
      if (dist(u, best) > 0 && u.moveLeft < dist(u, best) * 5 && u.action && !foesAdj(C, u)) doAction(S, ctx, rng, u, { kind: 'dash' });
      stepToward(S, ctx, rng, u, best, 0);
      if (C_done(S)) return;
      if (C.goal.type !== 'escape' && u.x === best.x && u.y === best.y && u.action) { doAction(S, ctx, rng, u, { kind: 'grab' }); return; }
      if (C.goal.type === 'escape') return;
    }
  }
  if (C_done(S) || !u.action && u.attacksLeft <= 0) return finishBonus(S, ctx, rng, u, d, rt);
  // 3) offense by role
  const target = nearestFoe(C, u);
  if (!target) return;
  const isCaster = d.caster && ['controller', 'striker', 'healer', 'support', 'face'].includes(d.role) && !['fighter', 'rogue'].includes(rt.sheet.class);
  if (isCaster) {
    const foes = Object.values(C.units).filter((v) => v.team === 'foe' && up(v));
    const clustered = foes.filter((f) => foes.filter((g) => dist(f, g) <= 1).length >= 3)[0];
    const plan = [];
    if (clustered) for (const s of ['fireball', 'hypnoticPattern', 'shatter', 'sleep', 'burningHands', 'thunderwave']) if (can(s)) { plan.push([s, clustered]); break; }
    if (!plan.length && foes.length >= 2 && target.hp > 10) for (const s of ['holdPerson', 'hideousLaughter', 'guidingBolt', 'scorchingRay', 'magicMissile']) if (can(s) && rng.world.chance(0.6)) { plan.push([s, target]); break; }
    if (!plan.length) for (const s of ['fireBolt', 'rayOfFrost', 'sacredFlame', 'viciousMockery', 'shockingGrasp']) if (d.cantrips.includes(s)) { plan.push([s, target]); break; }
    if (rt.sheet.class === 'cleric' && can('spiritualWeapon') && !u.swCast && u.bonus) { doAction(S, ctx, rng, u, { kind: 'cast', id: 'spiritualWeapon', target: target.id }); u.swCast = true; }
    if (plan.length) {
      const [sid, t] = plan[0]; const sp = ctx.srd.spells[sid];
      const rangeSq = Math.floor((sp.range || 5) / 5);
      if (t.ref === undefined && t.team === 'foe') {
        const keep = Math.min(rangeSq, 6);
        if (dist(u, t) > rangeSq || !lineOfSight(C.map, u, t) || (rangeSq > 1 && dist(u, t) <= 1)) stepToward(S, ctx, rng, u, t, Math.max(1, Math.min(keep, rangeSq)));
      }
      if (!C_done(S) && up(t) && dist(u, t) <= Math.max(1, rangeSq)) { const res = doAction(S, ctx, rng, u, { kind: 'cast', id: sid, target: t.id }); if (!res.error) return finishBonus(S, ctx, rng, u, d, rt); }
    }
  }
  if (C_done(S)) return;
  // martial
  const atk = d.attacks[0];
  const rangedMain = atk.ranged;
  let t = target;
  if (d.role === 'tank') { const squishy = allies.filter((a) => up(a) && a.kind === 'pc' && a.id !== u.id).sort((a, b) => a.ac - b.ac)[0]; if (squishy) t = nearestFoe(C, squishy) || t; }
  if (rangedMain) { if (dist(u, t) <= 1 && d.has('cunningAction') && u.bonus) doAction(S, ctx, rng, u, { kind: 'cunning', id: 'disengage' }); if (dist(u, t) <= 1 || !lineOfSight(C.map, u, t)) stepToward(S, ctx, rng, u, t, 5); }
  else if (dist(u, t) > 1) { stepToward(S, ctx, rng, u, t, 1); if (dist(u, t) > 1 && u.action && !foesAdj(C, u) && dist(u, t) <= (u.speed * 2) / 5 + 1) { doAction(S, ctx, rng, u, { kind: 'dash' }); stepToward(S, ctx, rng, u, t, 1); } }
  if (C_done(S)) return;
  const adj = Object.values(C.units).filter((v) => v.team === 'foe' && up(v) && dist(u, v) <= 1);
  if (!rangedMain && adj.length && dist(u, t) > 1) t = adj[0];
  if (d.has('steadyAim') && !u.moved && u.bonus && rangedMain) doAction(S, ctx, rng, u, { kind: 'aim' });
  if (rt.sheet.species === 'dragonborn' && resLeft(rt, d, 'breathWeapon') > 0 && adj.length >= 2 && u.action) doAction(S, ctx, rng, u, { kind: 'breath', target: adj[0].id });
  else if (u.action || u.attacksLeft > 0) attackBest(S, ctx, rng, u, t);
  if (!C_done(S) && d.resources.actionSurge && resLeft(rt, d, 'actionSurge') > 0 && !u.action && Object.values(C.units).some((v) => v.team === 'foe' && up(v) && dist(u, v) <= 1) && S.tension >= 5) {
    doAction(S, ctx, rng, u, { kind: 'actionSurge' });
    const nt = nearestFoe(C, u, (v) => dist(u, v) <= 1); if (nt) attackBest(S, ctx, rng, u, nt);
  }
  finishBonus(S, ctx, rng, u, d, rt);
}
function foesAdj(C, u) { return Object.values(C.units).some((v) => v.team !== u.team && v.kind !== 'npc' && up(v) && !v.conds.includes('unconscious') && dist(u, v) <= 1); }

function finishBonus(S, ctx, rng, u, d, rt) {
  if (C_done(S) || !u.bonus) return;
  const C = S.combat;
  if (d.resources.bardicInspiration && resLeft(rt, d, 'bardicInspiration') > 0) {
    const ally = Object.values(C.units).filter((v) => v.team === 'party' && v.kind === 'pc' && v.id !== u.id && up(v) && !v.inspired && dist(u, v) <= 12)[0];
    if (ally) { doAction(S, ctx, rng, u, { kind: 'inspire', target: ally.id }); return; }
  }
  if (d.resources.secondWind && resLeft(rt, d, 'secondWind') > 0 && u.hp < u.maxHp * 0.4) { doAction(S, ctx, rng, u, { kind: 'secondWind' }); return; }
  if (d.has('cunningAction') && foesAdj(C, u)) doAction(S, ctx, rng, u, { kind: 'cunning', id: 'disengage' });
}

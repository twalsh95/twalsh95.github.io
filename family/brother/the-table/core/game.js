// The game core: a pure, deterministic state machine.
//   const game = createGame(data);
//   let S = game.init(options);
//   S = game.reduce(S, command);      // never touches the DOM
//   const v = game.view(S, seatId);   // what one seat is allowed to see
// A saved game is (initial options + command log); replaying it gives the same state.
import { Rng, newRngState } from './rng.js';
import { derive, d20Test, tierOf, isSuccessTier, explainRoll, newRuntime, rest, levelUp, heal, rollDamage, fmt, resLeft, hasSlot, spendSlot } from './rules.js';
import { when, fill, pickVariant, compose, pron, shortName } from './text.js';
import { pickSlots, slotVariant, drawEvent, rollLoot, makeNpc } from './variety.js';
import { startCombat, currentUnit, moveTo, doAction, endTurn, checkEnd, beginTurn } from './combat.js';
import { aiCombatTurn, approachScore, RUN_QUIRKS } from './ai.js';
import { interpret, rankOptions, approachHints } from './lexicon.js';
import { validateAiAnswer, validateFlavor, namesFromText } from './interp.js';
import { scaleCompanion } from './characters.js';

export const STATE_VERSION = 3;
// Capitalize sentence starts (slot values like "the chapel loft" often open a sentence).
export const capitalize = (s) => String(s).replace(/(^|[.!?]\s+|^["“]|[.!?]\s+["“]|:\s+["“])([a-z])/g, (m, a, b) => a + b.toUpperCase());
const TIERS = ['critFail', 'failBig', 'fail', 'success', 'successBig', 'critSuccess'];
const TIER_LABEL = { critFail: 'critical failure', failBig: 'failure by 5 or more', fail: 'failure', success: 'success', successBig: 'success by 5 or more', critSuccess: 'critical success' };

export function createGame(data) {
  const { srd, common } = data;
  const dcache = new Map();
  const campaignOf = (S) => data.campaigns[S.campaignId];
  const chapterOf = (S) => campaignOf(S).chapters[S.chapterIdx];
  const sceneOf = (S, id = S.sceneId) => chapterOf(S).scenes[id];
  // Written encounters, plus the one improvised fight a Smarter DM reading may have started.
  const encOf = (S, id) => (S.improvEnc?.id === id ? S.improvEnc : chapterOf(S).encounters?.[id] || campaignOf(S).encounters?.[id]);
  const R = (S) => ({ dice: new Rng(S.rng, 'dice'), world: new Rng(S.rng, 'world'), flavor: new Rng(S.rng, 'flavor') });

  const ctx = {
    srd, common,
    partyIds: (S) => S.seats.map((s) => s.charId),
    derived: (S, id) => {
      const rt = S.chars[id]; const k = `${id}|${rt.level}|${rt.sheet.v}|${rt.sheet._rev || 0}`;
      let d = dcache.get(k); if (!d) { d = derive(rt.sheet, srd, rt.level); dcache.set(k, d); if (dcache.size > 400) dcache.delete(dcache.keys().next().value); }
      return d;
    },
    partyLevel: (S) => Math.max(...S.seats.map((s) => S.chars[s.charId].level)),
    partyHurt: (S) => { const ids = ctx.partyIds(S); return ids.reduce((s, id) => s + S.chars[id].hp / ctx.derived(S, id).hpMax, 0) / ids.length < 0.5; },
    timeOfDay: (S) => { const h = S.time.hour % 24; return h < 5 ? 'night' : h < 8 ? 'dawn' : h < 17 ? 'day' : h < 20 ? 'dusk' : 'night'; },
    npcName: (S, id, tail) => { const n = S.npcs[id]; if (!n) return id; if (tail === 'first') return n.name.split(' ')[0]; if (tail && n[tail]) return n[tail]; return n.name; },
    slotValue: (S, sid, key) => { const v = slotVariant(campaignOf(S).slots, S.slots, sid); return v ? (key ? v.values?.[key] : v.values?.name ?? v.id) : null; },
    companionName: (S) => Object.values(S.companions)[0]?.name ?? null,
    partyNames: (S) => { const n = ctx.partyIds(S).map((id) => shortName(S.chars[id].sheet.name)); return n.length > 1 ? n.slice(0, -1).join(', ') + ' and ' + n[n.length - 1] : n[0]; },
    sceneTitle: (S) => sceneOf(S)?.title || '',
    rand: (n) => ctx._rng ? ctx._rng.int(n) : 0,
    partyHasItem: (S, id) => [].concat(id).every((i) => S.items.includes(i) || ctx.partyIds(S).some((c) => S.chars[c].items.includes(i))),
    partyCanCast: (S, sid) => ctx.partyIds(S).some((id) => canCast(S, id, sid)),
    campaignMap: (S, id) => chapterOf(S).maps?.[id] || campaignOf(S).maps?.[id] || common.maps?.[id],
    quirkInit: (S, id) => S.quirks.filter((q) => q.holder === id).reduce((s, q) => s + (q.initiative || 0), 0),
    cluesFor: (S) => S.clues.length
  };

  function canCast(S, id, sid) {
    const d = ctx.derived(S, id); const rt = S.chars[id]; const sp = srd.spells[sid];
    if (!sp) return false;
    if (sp.level === 0) return d.cantrips.includes(sid);
    return d.prepared.includes(sid) && hasSlot(rt, d, sp.level) && rt.hp > 0;
  }

  // ---------------- narration ----------------
  function narrate(S, text, opts = {}) {
    if (!text) return;
    const filled = capitalize(fill(text, S, ctx, opts.vars || {}));
    const k = opts.kind || 'narr';
    if (k === 'narr' || k === 'banter') {
      if (S.lines[filled]) return; // never repeat a line within a playthrough
      S.lines[filled] = 1;
    }
    S.log.push({ k, text: filled, vis: opts.vis || 'all', step: S.step, who: opts.who, sc: S.sceneId, ch: S.chapterIdx });
  }
  const rngs = (S) => { const r = R(S); ctx._rng = r.flavor; return r; };

  function seatOfChar(S, charId) { return S.seats.find((s) => s.charId === charId); }
  function humans(S) { return S.seats.filter((s) => s.controller === 'human'); }
  function leaderSeat(S) {
    const hs = humans(S);
    if (hs.length === 1) return hs[0].id;
    if (!hs.length) return S.seats[S.leaderIdx % S.seats.length].id;
    if (S.settings.decision === 'single') return (hs.find((h) => h.id === S.settings.leaderSeat) || hs[0]).id;
    return hs[S.leaderIdx % hs.length].id;
  }

  function banter(S, r, charId, event, chance = 1) {
    const rt = S.chars[charId]; if (!rt || rt.hp <= 0) return;
    const lines = rt.sheet.banter?.[event]; if (!lines?.length) return;
    if (r.flavor.float() > chance) return;
    const fresh = lines.map((l, i) => i).filter((i) => !S.seen[`b:${charId}:${event}#${i}`]);
    if (!fresh.length) return;
    const i = r.flavor.pick(fresh); S.seen[`b:${charId}:${event}#${i}`] = 1;
    narrate(S, lines[i], { kind: 'banter', who: charId });
  }
  function companionBanter(S, r, event) {
    for (const c of Object.values(S.companions)) {
      if (c.waiting || c.hp <= 0) continue;
      const mood = companionMood(c);
      const lines = c.banter?.[event + ':' + mood] || c.banter?.[event]; if (!lines?.length) continue;
      const fresh = lines.map((l, i) => i).filter((i) => !S.seen[`cb:${c.id}:${event}:${mood}#${i}`]);
      if (!fresh.length) continue;
      const i = r.flavor.pick(fresh); S.seen[`cb:${c.id}:${event}:${mood}#${i}`] = 1;
      narrate(S, lines[i], { kind: 'banter', who: c.id, vars: { companion: c.name, owner: S.chars[c.owner] ? shortName(S.chars[c.owner].sheet.name) : 'its friend' } });
    }
  }
  const companionMood = (c) => (c.hunger >= 4 ? 'hungry' : c.comfort <= -2 ? 'grumpy' : c.loyalty >= 7 ? 'happy' : 'calm');

  // ---------------- effects ----------------
  function applyEffects(S, r, effects, vars = {}) {
    for (const e of [].concat(effects || [])) {
      if (!when(e.when, S, ctx)) continue;
      for (const [k, v] of Object.entries(e)) {
        switch (k) {
          case 'flag': [].concat(v).forEach((f) => { S.flags[f] = true; }); break;
          case 'unflag': [].concat(v).forEach((f) => { delete S.flags[f]; }); break;
          case 'attitude': for (const [n, dv] of Object.entries(v)) if (S.npcs[n]) S.npcs[n].attitude = Math.max(-3, Math.min(3, S.npcs[n].attitude + dv)); break;
          case 'memory': if (S.npcs[v.npc]) S.npcs[v.npc].memory.push(fill(v.note, S, ctx, vars)); break;
          case 'reveal': if (S.npcs[v]) S.npcs[v].revealed = true; break;
          case 'npcGone': if (S.npcs[v]) S.npcs[v].gone = true; break;
          case 'rep': for (const [f, dv] of Object.entries(v)) S.rep[f] = (S.rep[f] || 0) + dv; break;
          case 'tension': setTension(S, S.tension + v); break;
          case 'clock': for (const [id, dv] of Object.entries(v)) tickClock(S, r, id, dv); break;
          case 'time': advanceTime(S, r, v); break;
          case 'weather': S.weather = v; break;
          case 'gold': { const n = typeof v === 'number' ? v : rollDamage(String(v), r.world).total; S.gold += n; if (n > 0) narrate(S, `(+${n} gold)`, { kind: 'sys' }); break; }
          case 'item': [].concat(v).forEach((i) => { if (!S.items.includes(i)) S.items.push(i); narrate(S, `(Gained: ${common.items[i]?.name || i})`, { kind: 'sys' }); }); break;
          case 'loseItem': S.items = S.items.filter((i) => i !== v); break;
          case 'loot': grantLoot(S, r, v, vars.actorId); break;
          case 'clue': [].concat(v).forEach((c) => { if (!S.clues.includes(c)) { S.clues.push(c); const cl = campaignOf(S).clues?.[c]; if (cl) { S.clueInfo[c] = fill(cl.label, S, ctx); narrate(S, `Clue found: ${S.clueInfo[c]}`, { kind: 'sys' }); } } }); break;
          case 'mysteryClue': mysteryClue(S, r, v); break;
          case 'accuse': accuse(S, v); break;
          case 'hp': {
            const ids = v.who === 'party' ? ctx.partyIds(S) : [vars.actorId || ctx.partyIds(S)[0]];
            for (const id of ids) { const rt = S.chars[id]; const d = ctx.derived(S, id); const amt = rollDamage(String(v.amount).replace('-', ''), r.dice).total;
              if (String(v.amount).startsWith('-')) { rt.hp = Math.max(1, rt.hp - amt); narrate(S, `(${shortName(rt.sheet.name)} takes ${amt} damage.)`, { kind: 'sys' }); const ally = ctx.partyIds(S).find((x) => x !== id); if (ally) banter(S, r, ally, 'allyHurt', 0.5); }
              else heal(rt, d, amt); }
            break;
          }
          case 'rest': ctx.partyIds(S).forEach((id) => rest(S.chars[id], ctx.derived(S, id), v, r.dice)); if (v === 'long') setTension(S, S.tension - 3); else setTension(S, S.tension - 1); break;
          case 'goto': S.next = v; break;
          case 'combat': S.nextCombat = v; break;
          case 'endChapter': S.next = '__end'; break;
          case 'private': { const to = v.to === 'actor' ? vars.actorId : v.to; const seat = seatOfChar(S, to); if (seat) narrate(S, `🔒 ${fill(v.text, S, ctx, vars)}`, { kind: 'private', vis: seat.id }); break; }
          case 'edge': S.edge = { why: fill(v, S, ctx, vars) }; break;
          case 'companion': for (const c of Object.values(S.companions)) for (const [kk, dv] of Object.entries(v)) c[kk] = Math.max(-5, Math.min(10, (c[kk] || 0) + dv)); break;
          case 'npcGen': if (!S.npcs[v.id]) S.npcs[v.id] = makeNpc(r.world, common, v.overrides || {}); break;
          case 'say': narrate(S, v, { vars }); break;
          case 'levelUp': doLevelUp(S, r, v); break;
          case 'leaderNext': S.leaderIdx++; break;
          default: break;
        }
      }
    }
  }
  function setTension(S, t) { S.tension = Math.max(0, Math.min(10, t)); }

  // Mystery generator: the culprit/motive/layout slots decide which clue sits where.
  function mysteryClue(S, r, spot) {
    const M = campaignOf(S).mystery; if (!M) return;
    const culprit = S.slots[M.culpritSlot]; const layout = M.layouts[S.slots[M.layoutSlot]] || Object.values(M.layouts)[0];
    const kind = layout[spot]; if (!kind) return;
    let id, label, text;
    if (kind === 'herring') {
      const left = M.herrings.map((h, i) => i).filter((i) => !S.clues.includes('herring-' + i));
      if (!left.length) return;
      const i = r.world.pick(left); id = 'herring-' + i; label = M.herrings[i].label; text = M.herrings[i].text;
    } else if (kind === 'motive') { id = 'motive'; label = fill(M.motiveClue.label + ': {slot:motive.name}', S, ctx); text = M.motiveClue.text; }
    else { const c = M.clues[culprit][kind]; id = `${culprit}-${kind}`; label = c.label; text = c.text; }
    if (S.clues.includes(id)) return;
    S.clues.push(id); S.clueInfo[id] = label;
    narrate(S, text);
    narrate(S, `Clue found: ${label}`, { kind: 'sys' });
  }
  function accuse(S, suspect) {
    const M = campaignOf(S).mystery; const culprit = S.slots[M.culpritSlot];
    const evidence = S.clues.filter((c) => c.startsWith(culprit + '-')).length;
    S.flags['accused_' + suspect] = true;
    if (suspect === culprit) { S.flags.accuseRight = true; delete S.flags.accuseWrong; } else { S.flags.accuseWrong = true; delete S.flags.accuseRight; }
    if (evidence >= 2) S.flags.evidence2 = true;
    if (evidence >= 3) S.flags.evidence3 = true;
  }
  function grantLoot(S, r, table, actorId) {
    const res = rollLoot(common.loot[table] || common.loot.minor, r.world, common);
    if (res.gold) { S.gold += res.gold; narrate(S, `(Found ${res.gold} gold.)`, { kind: 'sys' }); }
    if (res.item) { S.items.push(res.item); narrate(S, `(Found: ${common.items[res.item]?.name || res.item})`, { kind: 'sys' }); }
    if (res.quirk) { res.quirk.holder = actorId || ctx.partyIds(S)[0]; S.quirks.push(res.quirk); narrate(S, `Found: ${res.quirk.name}. ${res.quirk.desc}`); }
    const greedy = ctx.partyIds(S).slice().sort((a, b) => (S.pers[b].greed - S.pers[a].greed))[0];
    banter(S, r, greedy, 'treasure', 0.7);
  }
  function tickClock(S, r, id, dv) {
    const c = S.clocks[id]; if (!c || c.done) return;
    c.value = Math.max(0, c.value + dv);
    if (dv > 0) setTension(S, S.tension + 1);
    if (c.value >= c.max) fireClock(S, r, c);
  }
  function fireClock(S, r, c) {
    c.done = true;
    const def = chapterOf(S).clocks?.find((x) => x.id === c.id);
    if (def?.onFull) { narrate(S, pickVariant(def.onFull.text, S, ctx, r.flavor, 'clock:' + c.id)); applyEffects(S, r, def.onFull.effects); }
  }
  function advanceTime(S, r, hours) {
    S.time.hour += hours;
    while (S.time.hour >= 24) { S.time.hour -= 24; S.time.day++; }
    if (S.time.hour < 0) S.time.hour = 0;
    for (const c of Object.values(S.clocks)) {
      if (c.done || c.deadline == null) continue;
      const def = chapterOf(S).clocks?.find((x) => x.id === c.id);
      c.value = Math.min(c.max, Math.max(0, Math.round((S.time.hour - (def.startHour ?? 0)) / ((c.deadline - (def.startHour ?? 0)) / c.max))));
      if (S.time.hour >= c.deadline) fireClock(S, r, c);
    }
  }

  // ---------------- levels & companions ----------------
  function doLevelUp(S, r, level) {
    for (const id of ctx.partyIds(S)) {
      const rt = S.chars[id]; if (rt.level >= level) continue;
      const res = levelUp(rt, srd, level);
      narrate(S, pickVariant(common.grammar.levelUp, S, ctx, r.flavor, 'lvl:' + id + level)?.replace('{name}', shortName(rt.sheet.name)).replace('{level}', level) || `${rt.sheet.name} reaches level ${level}.`, { kind: 'sys' });
      if (res.gained.length) narrate(S, `New for ${shortName(rt.sheet.name)}: ${res.gained.map((f) => f.name).join(', ')}.`, { kind: 'sys' });
    }
    for (const c of Object.values(S.companions)) rescaleCompanion(S, c);
  }
  function rescaleCompanion(S, c) {
    const def = data.companions.find((x) => x.id === c.id);
    if (!def) return; // pack was forgotten on this device; keep the saved numbers
    const st = scaleCompanion(def, srd, ctx.partyLevel(S));
    const frac = c.hpMax ? c.hp / c.hpMax : 1;
    Object.assign(c, { hpMax: st.hpMax, ac: st.ac, speed: st.speed, attacks: st.attacks, regen: st.regen, weakTo: st.weakTo, resist: st.resist, size: st.size });
    c.hp = Math.max(1, Math.round(st.hpMax * frac));
  }
  function syncCompanions(S) {
    const present = new Set(ctx.partyIds(S));
    for (const id of Object.keys(S.companions)) if (!present.has(S.companions[id].owner)) delete S.companions[id];
    for (const def of data.companions || []) {
      if (!present.has(def.owner) || S.companions[def.id]) continue;
      S.companions[def.id] = { id: def.id, name: def.name, owner: def.owner, pronouns: def.pronouns || 'they', hunger: def.hunger ?? 1, comfort: def.comfort ?? 0, loyalty: def.loyalty ?? 7, waiting: false, banter: def.banter || {}, mount: def.mount || 0, likes: def.likes || [], hates: def.hates || [], hp: 1, hpMax: 0 };
      rescaleCompanion(S, S.companions[def.id]);
      S.companions[def.id].hp = S.companions[def.id].hpMax;
    }
  }

  // ---------------- scenes ----------------
  function enterScene(S, r, id, depth = 0) {
    if (depth > 8) throw new Error('scene goto loop at ' + id);
    if (id === '__end') return endChapter(S, r);
    const sc = sceneOf(S, id);
    if (!sc) throw new Error(`Missing scene ${id} in chapter ${chapterOf(S).id}`);
    S.sceneId = id; S.next = null; S.nextCombat = null; S.edgeUsedHere = false;
    S.visited[id] = (S.visited[id] || 0) + 1;
    S.saveTick++;
    advanceTime(S, r, sc.time ?? 0.25);
    if (S.next && S.next !== id) return enterScene(S, r, S.next, depth + 1);
    if (sc.weather) S.weather = sc.weather;
    if (S.visited[id] > 1) {
      const t = (sc.revisit && pickVariant(sc.revisit, S, ctx, r.flavor, 'rv:' + id)) || pickVariant(common.grammar.revisit, S, ctx, r.flavor, 'rvg:' + id + ':' + S.visited[id]);
      narrate(S, t);
    } else {
      narrate(S, pickVariant(sc.text, S, ctx, r.flavor, 'sc:' + chapterOf(S).id + ':' + id));
      for (const h of activeHooks(S)) { const hs = h.scenes?.[id]; if (hs?.append) narrate(S, pickVariant(hs.append, S, ctx, r.flavor, 'hk:' + id)); }
      // state-aware flavor
      // at most one short flavor line, so the scene's own text stays in front
      if (ctx.partyHurt(S) && r.flavor.chance(0.5)) narrate(S, pickVariant(common.grammar.hurt, S, ctx, r.flavor, 'gh'));
      else if (sc.flavor !== false && r.flavor.chance(0.35)) narrate(S, sc.outdoor && r.flavor.chance(0.5) ? pickVariant(common.grammar.weather[S.weather] || [], S, ctx, r.flavor, 'gw:' + S.weather) : pickVariant(common.grammar.time[ctx.timeOfDay(S)], S, ctx, r.flavor, 'gt:' + ctx.timeOfDay(S)));
      else if (S.tension >= 7 && r.flavor.chance(0.4)) narrate(S, pickVariant(common.grammar.tenseHigh, S, ctx, r.flavor, 'gth'));
      const ids = ctx.partyIds(S); banter(S, r, ids[r.flavor.int(ids.length)], 'enter', 0.45);
    }
    // companion fit
    for (const c of Object.values(S.companions)) {
      if (sc.tightSpace && !c.waiting) { c.waiting = true; narrate(S, pickVariant(sc.companionWaits || common.grammar.companionWaits, S, ctx, r.flavor, 'cw:' + (sc.companionWaits ? id : 'g'))); }
      else if (!sc.tightSpace && c.waiting && sc.companionAllowed !== false) { c.waiting = false; narrate(S, pickVariant(common.grammar.companionRejoins, S, ctx, r.flavor, 'cr')); }
      if (!sc.tightSpace && S.visited[id] === 1 && r.flavor.chance(0.4)) companionBanter(S, r, 'enter');
    }
    applyEffects(S, r, sc.enter);
    for (const h of activeHooks(S)) applyEffects(S, r, h.scenes?.[id]?.enter);
    if (S.next) return enterScene(S, r, S.next, depth + 1);
    // hidden DM rolls
    for (const hc of sc.hidden || []) if (S.visited[id] === 1) hiddenCheck(S, r, hc);
    if (sc.travel) travelEvent(S, r, sc);
    // event deck
    const ch = chapterOf(S); const lim = ch.events || { min: 1, max: 3 };
    const extraDraw = S.settings.chaos === 'surprising' ? 0.35 : S.settings.chaos === 'authored' ? 0 : 0.15;
    if (S.drawsThisChapter < lim.max && S.visited[id] === 1 && (sc.event || (S.tension <= 2 && r.world.chance(0.5)) || r.world.chance(extraDraw))) {
      const card = drawEvent([...(ch.deck || []), ...common.genericEvents], S, ctx, r.world, sc.tags || []);
      if (card) playEvent(S, r, card);
    }
    if (S.next) return enterScene(S, r, S.next, depth + 1);
    if (sc.combat || S.nextCombat) return beginCombat(S, r, sc.combat || S.nextCombat);
    if (sc.end) return endChapter(S, r);
    buildChoices(S, r);
  }

  function playEvent(S, r, card) {
    S.drawn.push(card.id); S.drawsThisChapter++;
    narrate(S, pickVariant(card.text, S, ctx, r.flavor, 'ev:' + card.id));
    if (card.check) {
      const best = bestFor(S, card.check.skill);
      const res = rollCheck(S, r, best, card.check, { auto: true });
      const out = isSuccessTier(res.tier) ? card.win : card.lose;
      if (out) { narrate(S, pickVariant(out.text, S, ctx, r.flavor, 'evo:' + card.id + res.tier), { vars: { actor: name(S, best), actorId: best } }); applyEffects(S, r, out.effects, { actorId: best }); }
    }
    applyEffects(S, r, card.effects);
  }

  function travelEvent(S, r, sc) {
    const comp = Object.values(S.companions).find((c) => c.hp > 0);
    if (comp && comp.mount && comp.size === 'L') { narrate(S, pickVariant(sc.mounted || [`{companion} carries as many of you as will fit, and the miles go by faster.`], S, ctx, r.flavor, 'mnt:' + S.sceneId)); advanceTime(S, r, -0.5); }
    const deck = common.travel.filter((c) => !S.drawn.includes(c.id) && when(c.when, S, ctx));
    if (!deck.length) return;
    const card = r.world.weighted(deck);
    S.drawn.push(card.id);
    narrate(S, pickVariant(card.text, S, ctx, r.flavor, 'tr:' + card.id));
    applyEffects(S, r, card.effects);
    if (card.choices) S.extraChoices = card.choices.map((c, i) => ({ id: `travel:${card.id}:${i}`, label: c.label, check: c.check, tiers: { success: c.win, fail: c.lose }, once: true, travelCard: true }));
  }

  function hiddenCheck(S, r, hc) {
    const who = bestFor(S, hc.skill);
    narrate(S, pickVariant(common.grammar.hiddenRoll, S, ctx, r.flavor, 'hr:' + S.sceneId + hc.id) || 'The DM rolls behind the screen.', { kind: 'hidden' });
    const res = rollCheck(S, r, who, hc, { auto: true, hidden: true });
    S.hidden.push({ id: hc.id, scene: S.sceneId, char: who, skill: hc.skill, dc: hc.dc, rolls: res.roll.rolls, total: res.roll.total, tier: res.tier, step: S.step });
    const out = pickOutcome(hc, res.tier);
    if (out?.text) narrate(S, pickVariant(out.text, S, ctx, r.flavor, 'hc:' + S.sceneId + hc.id + res.tier), { vars: { actor: name(S, who), actorId: who }, vis: out.private ? seatOfChar(S, who)?.id || 'all' : 'all', kind: out.private ? 'private' : 'narr' });
    applyEffects(S, r, out?.effects, { actorId: who });
  }

  const name = (S, id) => (S.chars[id] ? shortName(S.chars[id].sheet.name) : id);
  function modFor(S, id, chk) {
    const d = ctx.derived(S, id);
    if (chk.skill) return d.skillMods[chk.skill];
    if (chk.save) return d.saveMods[chk.save];
    if (chk.ability) return d.mods[chk.ability] + (d.has('jackOfAllTrades') ? Math.floor(d.pb / 2) : 0);
    return 0;
  }
  function bestFor(S, skill, exclude = []) {
    const ids = ctx.partyIds(S).filter((id) => S.chars[id].hp > 0 && !exclude.includes(id));
    const pool = ids.length ? ids : ctx.partyIds(S);
    return pool.slice().sort((a, b) => modFor(S, b, { skill }) - modFor(S, a, { skill }) || a.localeCompare(b))[0];
  }

  function activeHooks(S) { return (S.packHooks || []).filter((h) => h.campaign === S.campaignId && when(h.when, S, ctx)); }

  // ---------------- choices ----------------
  function requiresMet(S, req) {
    if (!req) return { ok: true };
    if (req.spell && !ctx.partyCanCast(S, req.spell)) return { ok: false, why: `Needs someone who can cast ${srd.spells[req.spell]?.name || req.spell}` };
    if (req.anySpell && !req.anySpell.some((s) => ctx.partyCanCast(S, s))) return { ok: false, why: 'Needs a particular spell' };
    if (req.skill && !ctx.partyIds(S).some((id) => ctx.derived(S, id).skills.includes(req.skill) || ctx.derived(S, id).expertise.includes(req.skill))) return { ok: false, why: `Needs someone trained in ${srd.skillNames[req.skill]}` };
    if (req.item && !ctx.partyHasItem(S, req.item)) return { ok: false, why: `Needs: ${[].concat(req.item).map((i) => common.items[i]?.name || i).join(', ')}` };
    if (req.class && !ctx.partyIds(S).some((id) => S.chars[id].sheet.class === req.class)) return { ok: false, why: `Needs a ${req.class}` };
    if (req.gold && S.gold < req.gold) return { ok: false, why: `Needs ${req.gold} gold` };
    if (req.when && !when(req.when, S, ctx)) return { ok: false, why: '' };
    if (req.companionSize && !Object.values(S.companions).some((c) => c.size === req.companionSize && c.hp > 0 && !c.waiting)) return { ok: false, why: 'Needs a large companion' };
    if (req.companion && !Object.values(S.companions).some((c) => c.hp > 0 && !c.waiting)) return { ok: false, why: 'Needs a companion' };
    return { ok: true };
  }

  function sceneChoices(S) {
    const sc = sceneOf(S);
    const list = [...(sc.choices || [])];
    for (const h of activeHooks(S)) list.push(...(h.scenes?.[S.sceneId]?.choices || []));
    for (const npcId of [].concat(sc.talk || [])) {
      if (S.npcs[npcId]?.gone) continue;
      const npcDef = campaignOf(S).npcs[npcId];
      for (const tp of npcDef?.topics || []) list.push({ id: `topic:${npcId}:${tp.id}`, label: fill(tp.label, S, ctx), topic: tp, npc: npcId, once: tp.once !== false, requires: { when: { all: [{ attitude: { [npcId]: `>=${tp.min ?? -3}` } }, tp.when || {}] } } });
    }
    if (S.extraChoices) list.push(...S.extraChoices);
    return list;
  }

  function buildChoices(S, r) {
    const sc = sceneOf(S);
    const used = S.used;
    const opts = [];
    for (const c of sceneChoices(S)) {
      const key = `${chapterOf(S).id}:${S.sceneId}:${c.id}`;
      if (c.once !== false && used[key] && !c.repeat) continue;
      if (c.when && !when(c.when, S, ctx)) continue;
      const rq = requiresMet(S, c.requires);
      if (!rq.ok && c.showLocked !== true) continue;
      const chk = c.check ? { skill: c.check.skill, save: c.check.save, ability: c.check.ability, dc: c.check.dc + dcShift(S, c.check), hidden: !!c.check.hidden, group: !!c.check.group } : null;
      opts.push({ id: c.id, label: fill(c.label, S, ctx), approach: c.approach || approachOfCheck(c.check), check: chk, locked: !rq.ok, why: rq.why, tags: c.tags || [] });
    }
    // pacing: breather when tense and hurt
    if (S.tension >= 7 && ctx.partyHurt(S) && !S.used['breather:' + S.sceneId] && !sc.noRest) {
      narrate(S, pickVariant(common.grammar.breather, S, ctx, r.flavor, 'br:' + S.sceneId));
      opts.push({ id: 'breather', label: 'Take a breather (short rest)', approach: 'wait', tags: ['rest'] });
    }
    // feeding a hungry companion
    const hungry = Object.values(S.companions).find((c) => c.hunger >= 4 && !c.waiting);
    if (hungry) opts.push({ id: 'feedCompanion', label: `Feed ${hungry.name} (2 gold)`, approach: 'animal', tags: ['help'], locked: S.gold < 2, why: S.gold < 2 ? 'Needs 2 gold' : '' });
    if (!opts.filter((o) => !o.locked).length) {
      // safety net: never dead-end
      const nxt = sc.fallbackNext || sc.choices?.find((c) => c.next)?.next;
      opts.push({ id: '__onward', label: 'Press on', approach: 'wait', tags: [], next: nxt });
    }
    // spotlight: surface an option for the least-involved character
    let spotlight = null;
    const ids = ctx.partyIds(S).filter((id) => S.chars[id].hp > 0);
    if (ids.length > 1) {
      const quiet = ids.slice().sort((a, b) => (S.spot[a] || 0) - (S.spot[b] || 0) || a.localeCompare(b))[0];
      const max = Math.max(...ids.map((id) => S.spot[id] || 0));
      if (max - (S.spot[quiet] || 0) >= 2) {
        const cand = opts.filter((o) => o.check?.skill && !o.locked && !o.check.hidden).sort((a, b) => modFor(S, quiet, b.check) - modFor(S, quiet, a.check))[0];
        if (cand && modFor(S, quiet, cand.check) >= modFor(S, bestFor(S, cand.check.skill), cand.check) - 2) {
          spotlight = { charId: quiet, choice: cand.id };
          cand.spotlight = quiet;
          const p = pron(S.chars[quiet].sheet.pronouns);
          const line = pickVariant(common.grammar.spotlight, S, ctx, r.flavor, 'sp:' + quiet + ':' + S.step);
          if (line) narrate(S, line.replace('{name}', name(S, quiet)).replace('{their}', p.their).replace('{they}', p.they));
        }
      }
    }
    for (const o of opts) {
      const src = sceneChoices(S).find((c) => c.id === o.id);
      if (!o.check || o.check.group || !src?.check) continue;
      o.actor = suggestedActor(S, src, o.spotlight);
      o.actorMod = modFor(S, o.actor, src.check);
      o.actorFixed = !!(src.actor && o.actor === src.actor) || (!!o.spotlight && o.actor === o.spotlight);
    }
    const decider = leaderSeat(S);
    const p = { kind: 'choice', seat: decider, options: opts, spotlight, advice: [] };
    // vote mode for 2+ humans
    const hs = humans(S);
    if (hs.length >= 2 && (S.settings.decision || 'vote') === 'vote') { p.kind = 'vote'; p.voters = hs.map((h) => h.id); p.votes = {}; p.seat = p.voters[0]; }
    if (hs.length === 0) { p.kind = 'vote'; p.voters = S.seats.map((s) => s.id); p.votes = {}; p.seat = p.voters[0]; }
    // computer advice for human deciders
    if (hs.length >= 1) {
      const comps = S.seats.filter((s) => s.controller === 'computer');
      for (const cs of comps.slice(0, 2)) {
        if (!r.flavor.chance(0.6)) continue;
        const pick = scoreChoices(S, r, cs.charId, opts)[0];
        if (!pick) continue;
        const line = pickVariant(common.grammar.advice, S, ctx, r.flavor, 'adv:' + cs.charId + ':' + S.step);
        p.advice.push({ charId: cs.charId, choice: pick.id, line: line ? line.replace('{name}', name(S, cs.charId)).replace('{choice}', pick.label) : '' });
        banter(S, r, cs.charId, 'plan', 0.35);
      }
    }
    setPending(S, p);
  }

  function approachOfCheck(chk) {
    if (!chk?.skill) return 'wait';
    return Object.entries(common.approaches).find(([, a]) => a.skill === chk.skill)?.[0] || 'investigate';
  }
  function dcShift(S, chk) {
    let d = 0;
    for (const m of chk.dcMod || []) if (when(m.if, S, ctx)) d += m.by;
    return d;
  }

  // Personality-weighted option scoring, used by the advisor and the computer voters.
  function scoreChoices(S, r, charId, opts) {
    const pers = S.pers[charId];
    return opts.filter((o) => !o.locked).map((o) => {
      let s = approachScore(o.approach, o.tags, pers);
      if (o.check) { const best = Math.max(...ctx.partyIds(S).map((id) => modFor(S, id, o.check))); s += 6 * Math.max(0.05, Math.min(0.95, (21 - (o.check.dc - best)) / 20)); }
      if (o.spotlight) s += 1;
      if (o.id === 'breather') s += S.tension;
      s += r ? r.flavor.float() * 1.5 : 0;
      return { ...o, score: s };
    }).sort((a, b) => b.score - a.score);
  }

  function setPending(S, p) {
    S.pending = p;
    const seat = S.seats.find((s) => s.id === p.seat);
    if (seat && seat.controller === 'human' && humans(S).length > 1 && S.lastHuman && S.lastHuman !== seat.id) S.handoff = { to: seat.id };
    else S.handoff = null;
    if (seat && seat.controller === 'human' && !S.handoff) S.lastHuman = seat.id;
    if (S.handoff) S.saveTick++;
  }

  // ---------------- resolving ----------------
  function resolveChoice(S, r, choiceId, actorId) {
    const sc = sceneOf(S);
    const opt = S.pending.options.find((o) => o.id === choiceId);
    if (!opt || opt.locked) return err(S, 'That option is not available.');
    const choice = sceneChoices(S).find((c) => c.id === choiceId) || opt;
    S.used[`${chapterOf(S).id}:${S.sceneId}:${choiceId}`] = 1;
    S.log.push({ k: 'choice', text: opt.label, vis: 'all', step: S.step, sc: S.sceneId, ch: S.chapterIdx });
    advanceTime(S, r, sc.choiceTime ?? 0.2);
    if (S.next) return enterScene(S, r, S.next);
    if (choiceId === 'breather') {
      S.used['breather:' + S.sceneId] = 1;
      applyEffects(S, r, [{ rest: 'short' }, { time: 1 }]);
      narrate(S, 'You find a corner, pass around a flask, rebind a few bandages. It helps.', { kind: 'narr' });
      ctx.partyIds(S).forEach((id) => banter(S, r, id, 'idle', 0.25));
      return buildChoices(S, r);
    }
    if (choiceId === 'feedCompanion') {
      const c = Object.values(S.companions).find((x) => x.hunger >= 4); if (c) { c.hunger = 0; c.loyalty = Math.min(10, c.loyalty + 1); S.gold -= 2; narrate(S, `{companion} eats with enormous, noisy gratitude.`); companionBanter(S, r, 'fed'); }
      return buildChoices(S, r);
    }
    if (choiceId === '__onward') { if (opt.next) return enterScene(S, r, opt.next); return endChapter(S, r); }
    if (choice.topic) {
      const tp = choice.topic;
      narrate(S, pickVariant(tp.text, S, ctx, r.flavor, `tp:${choice.npc}:${tp.id}`));
      applyEffects(S, r, tp.effects);
      if (S.next) return enterScene(S, r, S.next);
      return buildChoices(S, r);
    }
    if (choice.companionRequest) {
      const c = Object.values(S.companions).find((x) => !x.waiting && x.hp > 0);
      const accept = c && r.world.float() < 0.45 + 0.07 * c.loyalty - 0.08 * Math.max(0, c.hunger - 2) + 0.05 * c.comfort;
      if (!accept) {
        narrate(S, pickVariant(choice.refused || ['{companion} considers the request, then very deliberately sits down. Not today.'], S, ctx, r.flavor, 'rf:' + choiceId));
        S.used[`${chapterOf(S).id}:${S.sceneId}:${choiceId}`] = 1;
        return buildChoices(S, r);
      }
      companionBanter(S, r, 'request');
    }
    if (choice.text) narrate(S, pickVariant(choice.text, S, ctx, r.flavor, 'ct:' + S.sceneId + choiceId), { vars: { actorId: actorId || null } });
    if (!choice.check && !choice.travelCard) {
      applyEffects(S, r, choice.effects);
      if (choice.spend) spendFor(S, choice.spend);
      return afterOutcome(S, r, choice.next);
    }
    if (choice.check?.group) return groupCheck(S, r, choice);
    S.pendingChoice = { id: choiceId, sceneId: S.sceneId };
    // Who attempts it? If the option itself names a character (a fixed actor, or a
    // spotlight idea), that character goes. Otherwise a human decider picks.
    const decider = S.pending.seat;
    const live = ctx.partyIds(S).filter((id) => S.chars[id].hp > 0);
    const deciderSeat = S.seats.find((s) => s.id === decider);
    if (actorId && live.includes(actorId)) return startRoll(S, r, choice, actorId);
    const named = choice.actor && live.includes(choice.actor) ? choice.actor : opt.spotlight && live.includes(opt.spotlight) ? opt.spotlight : null;
    if (named) return startRoll(S, r, choice, named);
    if (live.length > 1 && deciderSeat?.controller === 'human') {
      return setPending(S, { kind: 'actor', seat: decider, choice: choiceId, label: opt.label, candidates: live.map((id) => ({ id, name: name(S, id), mod: modFor(S, id, choice.check) })).sort((a, b) => b.mod - a.mod), check: opt.check });
    }
    return startRoll(S, r, choice, bestFor(S, choice.check.skill || 'perception'));
  }

  // Who would attempt this option if nobody says otherwise.
  function suggestedActor(S, c, spotlightId) {
    const ids = ctx.partyIds(S).filter((id) => S.chars[id].hp > 0);
    if (c.actor && ids.includes(c.actor)) return c.actor;
    if (spotlightId && ids.includes(spotlightId)) return spotlightId;
    return bestFor(S, c.check.skill || 'perception');
  }

  function spendFor(S, spend) {
    if (spend.slot) for (const id of ctx.partyIds(S)) if (canCast(S, id, spend.slot)) { const d = ctx.derived(S, id); spendSlot(S.chars[id], d, srd.spells[spend.slot].level); break; }
    if (spend.item) { const i = S.items.indexOf(spend.item); if (i >= 0) S.items.splice(i, 1); }
    if (spend.gold) S.gold = Math.max(0, S.gold - spend.gold);
  }

  function modeFor(S, charId, chk, approach) {
    const adv = [], dis = [];
    for (const a of chk.adv || []) if (when(a.if, S, ctx)) adv.push(fill(a.why, S, ctx));
    for (const a of chk.dis || []) if (when(a.if, S, ctx)) dis.push(fill(a.why, S, ctx));
    for (const q of S.quirks.filter((q) => q.holder === charId)) if (q.adv.includes(approach)) adv.push(`${q.name} helps`);
    if (S.edge && !S.edgeUsedHere) adv.push(S.edge.why || 'your earlier trick pays off');
    const d = ctx.derived(S, charId);
    if (chk.skill === 'stealth' && ['chainMail', 'splint', 'scale'].includes(S.chars[charId].sheet.armor)) dis.push('noisy armor');
    if (chk.skill === 'athletics' && d.has('remarkableAthlete')) adv.push('Remarkable Athlete');
    if (S.chars[charId].sheet.feats?.some((f) => f.id === 'impostor') && ['deception', 'performance'].includes(chk.skill) && chk.impersonate) adv.push('Borrowed Face');
    return { mode: adv.length && !dis.length ? 'adv' : dis.length && !adv.length ? 'dis' : null, adv, dis };
  }

  function startRoll(S, r, choice, charId) {
    const chk = choice.check;
    const dc = chk.dc + dcShift(S, chk);
    const { mode, adv, dis } = modeFor(S, charId, chk, choice.approach || approachOfCheck(chk));
    const bonus = modFor(S, charId, chk);
    const what = chk.skill ? srd.skillNames[chk.skill] : chk.save ? srd.abilityNames[chk.save] + ' save' : srd.abilityNames[chk.ability] + ' check';
    const reasonTxt = [...adv.map((a) => a + ': advantage'), ...dis.map((a) => a + ': disadvantage')].join('; ');
    const explain = `${what}: d20 ${fmt(bonus)} vs DC ${dc}${mode ? (mode === 'adv' ? ' with advantage' : ' with disadvantage') : ''}${reasonTxt ? ' (' + reasonTxt + ')' : ''}.`;
    S.spot[charId] = (S.spot[charId] || 0) + 1;
    const seat = seatOfChar(S, charId);
    S.pendingChoice = { id: choice.id, sceneId: S.sceneId, charId, dc, mode, adv, dis, bonus, explain, what };
    if (adv.length) narrate(S, `(${adv.join('; ')}: advantage.)`, { kind: 'sys' });
    if (seat && seat.controller === 'human' && !chk.hidden) return setPending(S, { kind: 'roll', seat: seat.id, charId, label: choice.label || '', explain, dc, mode, bonus, what });
    return doRoll(S, r, charId);
  }

  function rollCheck(S, r, charId, chk, { mode = null } = {}) {
    const d = ctx.derived(S, charId);
    const bonus = modFor(S, charId, chk);
    const roll = d20Test({ bonus, mode, rng: r.dice, rerollOnes: d.rerollOnes });
    return { roll, tier: tierOf(roll, chk.dc + dcShift(S, chk)) };
  }

  function doRoll(S, r, charId) {
    const pc = S.pendingChoice;
    const roll = d20Test({ bonus: pc.bonus, mode: pc.mode, rng: r.dice, rerollOnes: ctx.derived(S, charId).rerollOnes });
    if (S.edge) { S.edge = null; S.edgeUsedHere = true; }
    pc.roll = roll;
    const choice = sceneChoices(S).find((c) => c.id === pc.id);
    const hidden = choice?.check?.hidden;
    if (!hidden) narrate(S, `${name(S, charId)} rolls ${pc.what}. ${explainRoll(roll, pc.dc)}${roll.rerolled ? ' (Halfling luck rerolled a 1.)' : ''}`, { kind: 'roll' });
    else { narrate(S, pickVariant(common.grammar.hiddenRoll, S, ctx, r.flavor, 'hr2:' + S.step) || 'The DM rolls behind the screen.', { kind: 'hidden' }); S.hidden.push({ id: pc.id, scene: S.sceneId, char: charId, dc: pc.dc, rolls: roll.rolls, total: roll.total, step: S.step }); }
    const tier = tierOf(roll, pc.dc);
    // offer rerolls on failure
    if (!isSuccessTier(tier) && !hidden) {
      const rt = S.chars[charId]; const d = ctx.derived(S, charId);
      const opts = [];
      if (resLeft(rt, d, 'luck') > 0) opts.push({ id: 'luck', label: `Spend a Luck point (${resLeft(rt, d, 'luck')} left): roll again, take the better` });
      if (resLeft(rt, d, 'heroicInspiration') > 0) opts.push({ id: 'heroic', label: 'Use Heroic Inspiration: reroll' });
      if (d.has('tacticalMind') && resLeft(rt, d, 'secondWind') > 0) opts.push({ id: 'tactical', label: 'Tactical Mind: add 1d10 (spends Second Wind only if it works)' });
      const bard = ctx.partyIds(S).find((id) => id !== charId && S.chars[id].hp > 0 && resLeft(S.chars[id], ctx.derived(S, id), 'bardicInspiration') > 0);
      if (bard) opts.push({ id: 'inspire:' + bard, label: `${name(S, bard)} spends Bardic Inspiration: add d${ctx.derived(S, bard).inspireDie}` });
      if (opts.length) {
        const seat = seatOfChar(S, charId);
        if (seat && seat.controller === 'human') return setPending(S, { kind: 'reroll', seat: seat.id, charId, total: roll.total, dc: pc.dc, options: [...opts, { id: 'none', label: 'Accept the result' }] });
        // computer: use resources if close
        if (pc.dc - roll.total <= 6) return applyReroll(S, r, charId, opts[0].id);
      }
    }
    return finishCheck(S, r, charId, tier);
  }

  function applyReroll(S, r, charId, use) {
    const pc = S.pendingChoice; const rt = S.chars[charId]; const d = ctx.derived(S, charId);
    let roll = pc.roll;
    if (use === 'luck' || use === 'heroic') {
      rt.res[use === 'luck' ? 'luck' : 'heroicInspiration']++;
      const again = d20Test({ bonus: pc.bonus, rng: r.dice, rerollOnes: d.rerollOnes });
      const better = use === 'luck' ? (again.total > roll.total ? again : roll) : again;
      narrate(S, `${use === 'luck' ? 'Luck point' : 'Heroic Inspiration'}: rolled ${again.nat} ${fmt(pc.bonus)} = ${again.total}. Keeping ${better.total}.`, { kind: 'roll' });
      roll = better;
    } else if (use === 'tactical') {
      const add = r.dice.die(10);
      const total = roll.total + add;
      narrate(S, `Tactical Mind: +${add} → ${total}.`, { kind: 'roll' });
      if (total >= pc.dc) rt.res.secondWind++;
      roll = { ...roll, total, bonus: roll.bonus + add };
    } else if (use.startsWith('inspire:')) {
      const bard = use.split(':')[1]; const bd = ctx.derived(S, bard);
      S.chars[bard].res.bardicInspiration++;
      const add = r.dice.die(bd.inspireDie);
      roll = { ...roll, total: roll.total + add, bonus: roll.bonus + add };
      narrate(S, `${name(S, bard)}'s inspiration adds ${add} → ${roll.total}.`, { kind: 'roll' });
      S.spot[bard] = (S.spot[bard] || 0) + 1;
    }
    pc.roll = roll;
    return finishCheck(S, r, charId, tierOf(roll, pc.dc));
  }

  function pickOutcome(chk, tier) {
    const t = chk.tiers || {};
    const order = { critFail: ['critFail', 'failBig', 'fail'], failBig: ['failBig', 'fail'], fail: ['fail'], success: ['success'], successBig: ['successBig', 'success'], critSuccess: ['critSuccess', 'successBig', 'success'] }[tier];
    for (const k of order) if (t[k]) return { ...t[k], tierUsed: k };
    return isSuccessTier(tier) ? (chk.success || t.success || null) : (chk.fail || t.fail || null);
  }

  function finishCheck(S, r, charId, tier) {
    const pc = S.pendingChoice;
    const choice = sceneChoices(S).find((c) => c.id === pc.id);
    const chk = choice.check;
    const out = pickOutcome(choice.travelCard ? { tiers: { success: choice.tiers.success, fail: choice.tiers.fail } } : chk, tier) || {};
    const vars = { actorId: charId, actor: name(S, charId) };
    // narration: authored text for this tier, else a composed fallback
    let text = out.text && (out.tierUsed === tier || !out.tierUsed) ? pickVariant(out.text, S, ctx, r.flavor, `o:${S.sceneId}:${pc.id}:${out.tierUsed || tier}`) : null;
    if (out.text && out.tierUsed && out.tierUsed !== tier) {
      const parts = common.tierFallback[tier];
      const lead = compose({ a: parts.a, b: [''], c: [''] }, S, r.flavor, 'tfa:' + tier)?.trim();
      text = (lead ? lead + ' ' : '') + (pickVariant(out.text, S, ctx, r.flavor, `o:${S.sceneId}:${pc.id}:${out.tierUsed}`) || '');
    }
    if (!text) text = compose(common.tierFallback[tier], S, r.flavor, 'tf:' + tier);
    narrate(S, text, { vars: { ...vars, leaderId: leaderChar(S), leader: name(S, leaderChar(S)) } });
    if (S.settings.beginner && !chk.hidden) narrate(S, `(That was a ${TIER_LABEL[tier]}.)`, { kind: 'sys' });
    // tension & twist
    setTension(S, S.tension + ({ critFail: 2, failBig: 1, fail: 1, success: 0, successBig: -1, critSuccess: -1 })[tier]);
    const chaosMul = { authored: 0.3, balanced: 1, surprising: 2 }[S.settings.chaos] ?? 1;
    if (!chk.hidden && r.world.chance((0.03 + 0.012 * S.tension) * chaosMul)) {
      const kind = isSuccessTier(tier) ? 'successComplication' : 'failBonus';
      const tw = r.world.pick(common.twists.filter((t) => t.kind === kind));
      if (tw) { narrate(S, '✦ Twist! ' + pickVariant(tw.text, S, ctx, r.flavor, 'tw:' + tw.id)); applyEffects(S, r, tw.effects, vars); }
    }
    applyEffects(S, r, out.effects, vars);
    if (!isSuccessTier(tier) && chk.failClock) tickClock(S, r, chk.failClock, 1);
    if (isSuccessTier(tier) && (choice.approach === 'deceive' || chk.skill === 'deception')) { const honest = ctx.partyIds(S).filter((id) => id !== charId).sort((a, b) => S.pers[b].honesty - S.pers[a].honesty)[0]; if (honest) banter(S, r, honest, 'lie', 0.6); }
    S.pendingChoice = null;
    return afterOutcome(S, r, out.next ?? choice.next);
  }

  function leaderChar(S) { const ls = S.seats.find((s) => s.id === leaderSeat(S)) || S.seats[0]; return ls.charId; }

  function groupCheck(S, r, choice) {
    const chk = choice.check; let ok = 0;
    const ids = ctx.partyIds(S).filter((id) => S.chars[id].hp > 0);
    const parts = [];
    for (const id of ids) { const { roll, tier } = rollCheck(S, r, id, chk, modeFor(S, id, chk, choice.approach)); if (isSuccessTier(tier)) ok++; parts.push(`${name(S, id)} ${roll.total}`); S.spot[id] = (S.spot[id] || 0) + 0.5; }
    const tier = ok * 2 >= ids.length ? (ok === ids.length ? 'successBig' : 'success') : (ok === 0 ? 'failBig' : 'fail');
    narrate(S, `Group ${chk.skill ? srd.skillNames[chk.skill] : 'check'} vs DC ${chk.dc}: ${parts.join(', ')}. ${ok} of ${ids.length} succeed.`, { kind: 'roll' });
    S.pendingChoice = { id: choice.id, sceneId: S.sceneId, charId: ids[0], dc: chk.dc };
    return finishCheck(S, r, ids[0], tier);
  }

  function afterOutcome(S, r, next) {
    S.extraChoices = S.extraChoices?.filter((c) => !S.used[`${chapterOf(S).id}:${S.sceneId}:${c.id}`]) || null;
    if (S.status !== 'play') return;
    const target = S.next || next;
    if (S.nextCombat) return beginCombat(S, r, S.nextCombat, target);
    if (target) { S.extraChoices = null; return enterScene(S, r, target); }
    return buildChoices(S, r);
  }

  // ---------------- combat glue ----------------
  function beginCombat(S, r, encId, after) {
    const base = encOf(S, encId);
    if (!base) throw new Error('Missing encounter ' + encId);
    const enc = { ...base, id: encId };
    if (base.mapSlot) enc.map = ctx.slotValue(S, base.mapSlot, 'map');
    for (const [sid, byVar] of Object.entries(base.enemiesBySlot || {})) if (byVar[S.slots[sid]]) enc.enemies = byVar[S.slots[sid]];
    S.nextCombat = null;
    narrate(S, pickVariant(enc.intro || [`Steel comes out. This is a fight.`], S, ctx, r.flavor, 'ci:' + encId));
    startCombat(S, enc, ctx, { dice: r.dice, world: r.world });
    S.combat.after = after || null;
    const goalTxt = { defeat: 'Defeat your enemies.', survive: `Survive ${enc.goal?.rounds} rounds.`, escape: 'Escape: reach an exit square (X).', protect: `Protect ${enc.goal?.npcName || 'your ally'}.`, steal: 'Grab the prize from the goal square (G).', stop: `Stop the ritual within ${enc.goal?.rounds} rounds: reach the goal square (G) or take down the leader.` }[enc.goal?.type || 'defeat'];
    narrate(S, `Goal: ${goalTxt}`, { kind: 'sys' });
    S.saveTick++;
    runCombat(S, r);
  }

  function runCombat(S, r) {
    for (let guard = 0; guard < 200; guard++) {
      const C = S.combat;
      if (C.result) return endCombat(S, r);
      const u = currentUnit(S);
      if (!u) { endTurn(S, ctx, r); continue; }
      if (u.kind === 'pc' && u.hp > 0 && !u.out) {
        const seat = seatOfChar(S, u.ref);
        return setPending(S, { kind: 'combat', seat: seat.id, unit: u.id });
      }
      if (u.kind !== 'pc') aiCombatTurn(S, ctx, r, u);
      if (!S.combat.result) endTurn(S, ctx, r);
    }
    // safety valve
    S.combat.result = 'win'; endCombat(S, r);
  }

  function endCombat(S, r) {
    const C = S.combat;
    const enc = encOf(S, C.encId);
    const win = C.result === 'win';
    const out = win ? enc.onWin : enc.onLose;
    setPending(S, { kind: 'combatEnd', seat: leaderSeat(S), win, why: C.why });
    S.combatOutcome = { win, encId: C.encId, after: C.after };
    narrate(S, pickVariant(out?.text, S, ctx, r.flavor, `ce:${C.encId}:${win}`) || (win ? 'The fight is over.' : 'You come to, bruised, somewhere you did not plan to be.'));
    const ids = ctx.partyIds(S);
    if (win) { banter(S, r, ids[r.flavor.int(ids.length)], 'enemyDown', 0.7); companionBanter(S, r, 'win'); }
    else banter(S, r, ids[r.flavor.int(ids.length)], 'retreat', 0.7);
    setTension(S, S.tension + (win ? -2 : 2));
  }

  function continueAfterCombat(S, r) {
    const { win, encId, after } = S.combatOutcome;
    const enc = encOf(S, encId);
    const out = win ? enc.onWin : enc.onLose;
    S.combat = null; S.combatOutcome = null;
    if (S.improvEnc?.id === encId) S.improvEnc = null;
    for (const id of ctx.partyIds(S)) if (S.chars[id].hp <= 0) S.chars[id].hp = 1;
    applyEffects(S, r, out?.effects);
    if (win && enc.loot) grantLoot(S, r, enc.loot);
    return afterOutcome(S, r, out?.next || after);
  }

  // ---------------- chapters ----------------
  function startChapter(S, r) {
    const ch = chapterOf(S);
    S.drawsThisChapter = 0; S.extraChoices = null; S.leaderIdx++;
    const camp = campaignOf(S);
    // chapter-scoped slots
    const chSlots = Object.fromEntries(Object.entries(camp.slots || {}).filter(([, d]) => d.scope === ch.id));
    Object.assign(S.slots, pickSlots(chSlots, r.world, S.settings.chaos, S.forcedSlots || {}));
    // NPCs whose identity comes from a slot
    for (const [nid, n] of Object.entries(camp.npcs || {})) if (n.fromSlot && !S.npcs[nid]?.fixed) {
      const v = slotVariant(camp.slots, S.slots, n.fromSlot);
      if (v) S.npcs[nid] = { ...S.npcs[nid], ...v.values, fixed: true };
    }
    S.clocks = {};
    for (const c of ch.clocks || []) S.clocks[c.id] = { id: c.id, name: c.name, value: c.start || 0, max: c.max, deadline: c.deadline ?? null, hidden: !!c.hidden, done: false };
    if (ch.startTime != null) { if (ch.startTime < S.time.hour) S.time.day++; S.time.hour = ch.startTime; }
    if (ch.weather) S.weather = ch.weather;
    narrate(S, `Chapter ${S.chapterIdx + 1}: ${chapterTitle(S)}`, { kind: 'title' });
    // "Previously on..."
    if (S.chapterIdx > 0) {
      const prev = camp.chapters[S.chapterIdx - 1];
      const bits = (camp.recap || []).filter((x) => x.chapter === prev.id && when(x.when || (x.flag ? { flag: x.flag } : null), S, ctx)).slice(0, 3).map((x) => fill(x.text, S, ctx));
      narrate(S, `Previously on ${campaignTitle(S)}: ${fill(prev.summary, S, ctx)}${bits.length ? ' ' + bits.join(' ') : ''}`, { kind: 'recap' });
    }
    for (const c of Object.values(S.companions)) c.hunger = Math.min(10, c.hunger + 1);
    S.saveTick++;
    enterScene(S, r, ch.start);
  }
  function chapterTitle(S) {
    const ch = chapterOf(S);
    for (const h of activeHooks(S)) if (h.chapterTitles?.[ch.id]) return h.chapterTitles[ch.id];
    return ch.title;
  }
  function campaignTitle(S) {
    for (const h of activeHooks(S)) if (h.titleOverride) return h.titleOverride;
    return campaignOf(S).title;
  }

  function endChapter(S, r) {
    const ch = chapterOf(S);
    S.status = 'chapterEnd';
    narrate(S, `End of Chapter ${S.chapterIdx + 1}: ${chapterTitle(S)}`, { kind: 'title' });
    const lines = (ch.epilogue || []).filter((e) => when(e.when, S, ctx)).map((e) => pickVariant(e.text, S, ctx, r.flavor, 'ep:' + ch.id + (e.id || '')));
    for (const h of activeHooks(S)) for (const e of h.epilogue?.[ch.id] || []) if (when(e.when, S, ctx)) lines.push(pickVariant(e.text, S, ctx, r.flavor, 'hep:' + ch.id));
    lines.filter(Boolean).forEach((l) => narrate(S, l, { kind: 'epilogue' }));
    if (ch.levelUp) doLevelUp(S, r, ch.levelUp);
    applyEffects(S, r, [{ rest: 'long' }]);
    S.history.push({ chapter: ch.id, flags: Object.keys(S.flags).length, tension: S.tension });
    const last = S.chapterIdx >= campaignOf(S).chapters.length - 1;
    if (last) { S.status = 'done'; narrate(S, `The end of ${campaignTitle(S)}. Thanks for playing.`, { kind: 'title' }); }
    setPending(S, { kind: last ? 'done' : 'chapterEnd', seat: leaderSeat(S) });
    S.saveTick++;
  }

  // ---------------- free text ----------------
  // What an AI answer may refer to, built from this state alone (so replays agree).
  function aiAllowed(S, options) {
    const sc = sceneOf(S);
    const ids = ctx.partyIds(S);
    const npcs = Object.fromEntries(sceneNpcIds(S).map((id) => [id, S.npcs[id].name]));
    const names = namesFromText([
      ...S.log.filter((e) => e.ch === S.chapterIdx && e.vis === 'all').map((e) => e.text), campaignTitle(S), chapterTitle(S), sc.title,
      ...Object.values(S.npcs).map((n) => n.name), ...ids.map((id) => S.chars[id].sheet.name), ...Object.values(S.companions).map((c) => c.name),
      ...[...S.items, ...ids.flatMap((id) => S.chars[id].items)].map((i) => common.items[i]?.name), ...Object.values(campaignOf(S).factions || {}).map((f) => f.name),
      ...(options || []).map((o) => o.label)
    ]);
    return { options: (options || []).map((o) => ({ id: o.id, locked: !!o.locked || o.id === '__onward' })), npcs, skills: srd.skillNames, approaches: common.approaches, improvDC: sc.improvDC || 13, names };
  }
  function sceneNpcIds(S) { return [].concat(sceneOf(S)?.talk || []).filter((id) => S.npcs[id] && !S.npcs[id].gone); }

  // Is this NPC still needed by the written story? True if any scene the party hasn't
  // finished (in this chapter or later) mentions them, or a later encounter does. Fights
  // with story-critical NPCs are talked down instead (the DM pushes back).
  function storyNeedsNpc(S, id) {
    const camp = campaignOf(S); const needle = `"${id}"`;
    for (let ci = S.chapterIdx; ci < camp.chapters.length; ci++) {
      const ch = camp.chapters[ci];
      for (const [sid, sc] of Object.entries(ch.scenes || {})) {
        if (ci === S.chapterIdx && (sid === S.sceneId || S.visited[sid])) continue;
        if (JSON.stringify(sc).includes(needle)) return true;
      }
      if (ci > S.chapterIdx && JSON.stringify(ch.encounters || {}).includes(needle)) return true;
    }
    return false;
  }

  // An optional AI reading (already in the command, so replays never call the AI) goes
  // first in "Did you mean…", if it passes the same checks it passed in the browser.
  function aiCandidate(S, seat, ai) {
    if (!ai) return null;
    const res = validateAiAnswer(ai, aiAllowed(S, S.pending.options));
    if (!res.ok) { if (S.settings.debug) narrate(S, `(Smarter DM answer not used: ${res.why})`, { kind: 'sys', vis: seat }); return null; }
    const a = res.value;
    const base = { ai: true, flavor: a.flavor, why: a.why || 'the DM (AI) read it that way' };
    if (a.kind === 'option') { const o = S.pending.options.find((x) => x.id === a.optionId); return { ...base, choice: o.id, label: o.label }; }
    if (a.kind === 'talk') return { ...base, talk: true, npc: a.npcId, line: a.line, label: `Talk to ${S.npcs[a.npcId].name}` };
    const improv = { ...base, improv: true, approach: a.approach, skill: a.skill, dc: a.dc, tiers: a.tiers, said: a.label, label: `${a.label} (${srd.skillNames[a.skill]} check)`, ...(a.npcId && a.kind === 'improvise' ? { mood: { npc: a.npcId, win: a.moodWin, lose: a.moodLose } } : {}) };
    if (a.kind !== 'fight') return improv;
    const who = S.npcs[a.npcId].name;
    // The story still needs them: the DM steps in, and the move becomes a check.
    if (storyNeedsNpc(S, a.npcId)) return { ...improv, pushback: a.line, mood: { npc: a.npcId, win: a.moodWin, lose: a.moodLose }, label: `Go after ${who} (the moment won't allow a fight: ${srd.skillNames[a.skill]} check)` };
    // Otherwise the player picks the stakes.
    const fight = { ...base, fight: true, npc: a.npcId, monster: a.monster, helpers: a.helpers };
    return [{ ...fight, stakes: 'brawl', label: `Start a fight with ${who} (rough them up, nobody dies)` }, { ...fight, stakes: 'lethal', label: `Fight ${who} for real` }];
  }

  function handleFreeText(S, r, seat, text, ai) {
    const sc = sceneOf(S);
    const ids = ctx.partyIds(S);
    const actor = seatCharId(S, seat);
    const aiPick = aiCandidate(S, seat, ai);
    const interp = interpret(text, { common, srd, party: ids.map((id) => ({ id, d: ctx.derived(S, id) })), items: [...S.items, ...ids.flatMap((id) => S.chars[id].items)], custom: sc.custom || [] });
    // Up to three readings, best first: a scene handler, the closest written options,
    // a spell or item, and "do it your way" as an improvised check.
    const cands = [];
    if (interp?.custom) cands.push(interp);
    for (const m of rankOptions(text, S.pending.options || [], sceneChoices(S), { common, srd }).slice(0, 2)) if (m.score >= 3) cands.push({ choice: m.id, label: m.label, why: m.why, score: m.score });
    if (interp?.spell || interp?.item) cands.push(interp);
    const hints = approachHints(text, common);
    const appr = (interp && !interp.custom && !interp.spell && !interp.item && interp.approach) || Object.entries(hints).sort((a, b) => b[1] - a[1])[0]?.[0];
    if (appr && common.approaches[appr]?.skill) cands.push({ improv: true, approach: appr, skill: common.approaches[appr].skill, label: `Do it your way (${srd.skillNames[common.approaches[appr].skill]} check)`, why: interp?.why || `it sounds like ${common.approaches[appr].label.toLowerCase()}`, score: 1 + (hints[appr] || 0) });
    for (const [i, p] of [].concat(aiPick || []).entries()) cands.push({ ...p, score: 50 - i });
    cands.sort((a, b) => (b.custom ? 99 : b.score ?? 5) - (a.custom ? 99 : a.score ?? 5));
    const seen = new Set();
    const list = cands.filter((c) => { const k = c.choice || c.label; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 3).map((c) => ({ ...c, actor }));
    if (!list.length) S.unmatched.push(text.slice(0, 120));
    return setPending(S, { kind: 'confirm', seat, text, candidates: list, interp: list[0] || null, back: S.pending });
  }
  function seatCharId(S, seatId) { return S.seats.find((s) => s.id === seatId)?.charId; }

  function resolveCreative(S, r, seat, interp, said = '') {
    const back = S.pending.back;
    S.pending = back;
    if (interp.ai && interp.flavor) narrate(S, interp.flavor, { kind: 'flavor' });
    if (interp.choice) return resolveChoice(S, r, interp.choice, interp.actor);
    if (interp.fight) return startImprovFight(S, r, interp);
    if (interp.pushback) narrate(S, interp.pushback);
    const sc = sceneOf(S);
    if (interp.custom) {
      const h = (sc.custom || [])[interp.custom.idx];
      if (h.check) { const choice = { id: 'custom:' + interp.custom.idx, label: h.label || 'Your idea', check: h.check, next: h.next, approach: interp.approach }; S.extraChoices = [...(S.extraChoices || []), choice]; S.pending.options.push({ id: choice.id, label: choice.label, approach: choice.approach, check: { skill: h.check.skill, dc: h.check.dc } }); return resolveChoice(S, r, choice.id, interp.actor); }
      narrate(S, pickVariant(h.text, S, ctx, r.flavor, 'cu:' + S.sceneId + interp.custom.idx)); applyEffects(S, r, h.effects); return afterOutcome(S, r, h.next);
    }
    if (interp.spell) {
      const sp = srd.spells[interp.spell];
      const caster = ctx.partyIds(S).find((id) => canCast(S, id, interp.spell));
      if (!caster) { narrate(S, `Nobody here can cast ${sp.name} right now.`, { kind: 'sys' }); return buildChoices(S, r); }
      if (sp.level > 0) spendSlot(S.chars[caster], ctx.derived(S, caster), sp.level);
      narrate(S, `${name(S, caster)} casts ${sp.name}. ${pickVariant(common.grammar.creativeOk, S, ctx, r.flavor, 'co:' + S.step) || ''}`);
      if (sp.private) { const other = S.seats.find((s) => s.charId !== caster); if (other) narrate(S, `🔒 A whisper only you can hear: ${name(S, caster)} has a plan, and wants you ready.`, { kind: 'private', vis: other.id }); }
      applyEffects(S, r, [{ edge: `${sp.name} gives you an edge` }, { tension: -1 }]);
      S.spot[caster] = (S.spot[caster] || 0) + 1;
      return buildChoices(S, r);
    }
    // improvised check
    const skill = interp.skill || common.approaches[interp.approach]?.skill || 'investigation';
    const q = String(said || interp.label || 'your idea').replace(/[{}"“”]/g, '').trim().slice(0, 110);
    if (interp.ai && interp.tiers) {
      // The AI wrote the outcomes; the engine still sets the effects and rolls the dice.
      const t = interp.tiers; const lead = (s) => `{actor} goes for it: “${q}”. ${s}`;
      // A move aimed at someone can leave a mark on how they feel about the party.
      const m = interp.mood && S.npcs[interp.mood.npc] ? interp.mood : null;
      const att = (dv) => (m && dv ? [{ attitude: { [m.npc]: dv } }] : []);
      const choice = { id: `improv:${S.step}`, label: `“${q}”`, approach: interp.approach, check: { skill, dc: interp.dc, tiers: {
        critSuccess: { text: [lead(t.critSuccess)], effects: [{ edge: 'your bold move left them off balance' }, { tension: -2 }, ...att(m && m.win > 0 ? m.win + 1 : m?.win)] },
        success: { text: [lead(t.success)], effects: [{ edge: 'your improvised plan pays off' }, { tension: -1 }, ...att(m?.win)] },
        fail: { text: [lead(t.fail)], effects: [{ tension: 1 }, ...att(m?.lose)] },
        critFail: { text: [lead(t.critFail)], effects: [{ tension: 2 }, ...att(m && m.lose < 0 ? m.lose - 1 : m?.lose)] } } }, once: true };
      S.extraChoices = [...(S.extraChoices || []), choice];
      S.pending.options.push({ id: choice.id, label: choice.label, approach: choice.approach, check: { skill, dc: choice.check.dc } });
      return resolveChoice(S, r, choice.id, interp.actor);
    }
    const choice = { id: `improv:${S.step}`, label: `“${q}”`, approach: interp.approach, check: { skill, dc: sc.improvDC || 13, tiers: {
      critSuccess: { text: [`{actor} goes for it: “${q}”. It works better than anyone hoped. You have the upper hand now, and everyone knows it.`], effects: [{ edge: 'your bold move left them off balance' }, { tension: -2 }] },
      success: { text: [`{actor} goes for it: “${q}”. It works. Whatever comes next, you're a step ahead.`], effects: [{ edge: 'your improvised plan pays off' }, { tension: -1 }] },
      fail: { text: [`{actor} tries it: “${q}”. It doesn't quite land, and now people are watching you more closely.`], effects: [{ tension: 1 }] },
      critFail: { text: [`{actor} tries it: “${q}”. It goes badly wrong, loudly, in front of everyone.`], effects: [{ tension: 2 }] } } }, once: true };
    S.extraChoices = [...(S.extraChoices || []), choice];
    S.pending.options.push({ id: choice.id, label: choice.label, approach: choice.approach, check: { skill, dc: choice.check.dc } });
    return resolveChoice(S, r, choice.id, interp.actor);
  }

  // A fight the written story didn't plan, started from a Smarter DM reading. The engine
  // builds it from fixed parts (a stat block from a short list, a generic map, set
  // outcomes); the AI only picked who, which stat block, and how many friends join in.
  function startImprovFight(S, r, f) {
    const npc = S.npcs[f.npc];
    if (!npc || npc.gone || !srd.monsters[f.monster]) return buildChoices(S, r);
    const who = npc.name; const brawl = f.stakes !== 'lethal';
    const enemies = [{ monster: f.monster, count: 1, name: who }];
    if (f.helpers > 0) enemies.push({ monster: f.monster === 'mastiff' || f.monster === 'wolf' ? f.monster : 'commoner', count: f.helpers, name: 'Their friend' });
    const id = `improvFight:${S.step}`;
    S.improvEnc = {
      id, title: `Fight with ${who}`, map: sceneOf(S)?.outdoor ? 'brawlOutdoor' : 'brawlIndoor', goal: { type: 'defeat' }, enemies,
      intro: [brawl ? `{actor} goes for ${who}. Fists up, nobody reaching for steel yet.` : `{actor} goes for ${who}, and this time it's serious.`],
      onWin: brawl
        ? { text: [`${who} is down, groaning, very much alive, and very much not your friend anymore.`], effects: [{ attitude: { [f.npc]: -3 } }, { tension: 2 }, { memory: { npc: f.npc, note: 'The party beat them in a fight.' } }] }
        : { text: [`${who} does not get up. The scene goes very quiet, and word of this will travel.`], effects: [{ npcGone: f.npc }, { tension: 3 }] },
      onLose: { text: [`You come to on the ground. ${who} is standing over you, catching their breath, and making a point of it.`], effects: [{ attitude: { [f.npc]: -1 } }, { tension: 1 }] }
    };
    S.improvEnc.intro = S.improvEnc.intro.map((s) => s.replace('{actor}', shortName(S.chars[f.actor || ctx.partyIds(S)[0]].sheet.name)));
    return beginCombat(S, r, id, null);
  }

  // A line of AI scene color, recorded as a command so replays don't call the AI.
  // Ignored (no error) if the party has moved on or the text fails the checks.
  function aiFlavor(S, cmd) {
    S.flavored ||= {};
    const key = `${S.chapterIdx}:${S.sceneId}:${S.visited[S.sceneId] || 0}`;
    if (cmd.sceneId !== S.sceneId || S.flavored[key] || S.combat) return S;
    const res = validateFlavor(cmd.text, aiAllowed(S, S.pending?.options).names);
    if (!res.ok) return S;
    S.flavored[key] = 1;
    narrate(S, res.value, { kind: 'flavor' });
    return S;
  }

  function err(S, msg) { S.error = msg; return S; }

  // ---------------- public API ----------------
  function init(opts) {
    const camp = data.campaigns[opts.campaignId];
    if (!camp) throw new Error('Unknown campaign ' + opts.campaignId);
    if (camp.status === 'outline') throw new Error('That campaign is still an outline.');
    const seed = String(opts.seed);
    const S = {
      v: STATE_VERSION, step: 0, seed, rng: newRngState(seed), campaignId: camp.id, chapterIdx: opts.chapterIdx || 0, sceneId: null, status: 'play',
      settings: { chaos: 'balanced', decision: 'vote', beginner: true, debug: false, ...(opts.settings || {}) },
      seats: [], chars: {}, companions: {}, pers: {}, runQuirk: {},
      flags: {}, rep: {}, npcs: {}, clocks: {}, clues: [], tension: 3, time: { day: 1, hour: camp.startTime ?? 17 }, weather: camp.weather || 'clear',
      slots: {}, forcedSlots: opts.forcedSlots || {}, visited: {}, used: {}, drawn: [], drawsThisChapter: 0, spot: {}, seen: {}, lines: {}, replaySeen: opts.replaySeen || [],
      log: [], hidden: [], pending: null, pendingChoice: null, handoff: null, lastHuman: null, combat: null, combatOutcome: null,
      packHooks: opts.packHooks || [], unmatched: [], history: [], items: [], quirks: [], clueInfo: {}, gold: 20, leaderIdx: -1, saveTick: 0, edge: null, next: null, nextCombat: null, extraChoices: null, error: null
    };
    const r = rngs(S);
    (opts.seats || []).slice(0, 4).forEach((seat, i) => {
      const sheet = JSON.parse(JSON.stringify(seat.sheet));
      const id = sheet.id;
      S.seats.push({ id: 's' + (i + 1), charId: id, controller: seat.controller || 'computer', playerName: seat.playerName || '' });
      S.chars[id] = newRuntime(sheet, srd, Math.max(camp.startLevel || 1, opts.level || 1));
      const jitter = S.settings.chaos === 'authored' ? 0 : S.settings.chaos === 'surprising' ? 2 : 1;
      S.pers[id] = Object.fromEntries(Object.entries(sheet.personality || {}).map(([k, v]) => [k, Math.max(0, Math.min(10, v + (jitter ? r.world.int(2 * jitter + 1) - jitter : 0)))]));
      S.runQuirk[id] = r.world.pick(RUN_QUIRKS);
    });
    if (!S.seats.length) throw new Error('A party needs at least one seat.');
    syncCompanions(S);
    // campaign-scope slots and NPCs
    const campSlots = Object.fromEntries(Object.entries(camp.slots || {}).filter(([, d]) => !d.scope || d.scope === 'campaign'));
    S.slots = pickSlots(campSlots, r.world, S.settings.chaos, S.forcedSlots);
    for (const [nid, n] of Object.entries(camp.npcs || {})) S.npcs[nid] = { name: n.name, look: n.look || '', voice: n.voice || '', attitude: n.attitude ?? 0, memory: [], revealed: false, faction: n.faction || null };
    for (const [nid, n] of Object.entries(camp.npcs || {})) if (n.fromSlot && !n.chapterSlot) { const v = slotVariant(camp.slots, S.slots, n.fromSlot); if (v) S.npcs[nid] = { ...S.npcs[nid], ...v.values, fixed: true }; }
    narrate(S, `${campaignTitle(S)}`, { kind: 'title' });
    if (S.chapterIdx === 0) narrate(S, fill(camp.premise, S, ctx), { kind: 'recap' });
    startChapter(S, r);
    return S;
  }

  const ALWAYS = new Set(['setController', 'settings', 'rerollSlots']);
  function reduce(prev, cmd) {
    const S = structuredClone(prev);
    S.error = null;
    S.step++;
    const r = rngs(S);
    const p = S.pending;
    try {
      if (ALWAYS.has(cmd.t)) return always(S, r, cmd);
      if (cmd.t === 'aiFlavor') return aiFlavor(S, cmd);
      if (S.handoff) {
        if (cmd.t === 'ack' && cmd.seat === S.handoff.to) { S.lastHuman = S.handoff.to; S.handoff = null; return S; }
        return err(S, `Waiting for the hand-off to ${S.handoff.to}.`);
      }
      if (!p) return err(S, 'Nothing to do.');
      const isVote = p.kind === 'vote';
      if (!isVote && cmd.seat && cmd.seat !== p.seat && cmd.t !== 'request') return err(S, 'It is not your turn.');
      dispatch(S, r, cmd, p, isVote);
      return S;
    } finally {
      ctx._rng = null;
    }
  }

  function dispatch(S, r, cmd, p, isVote) {
      switch (cmd.t) {
        case 'choose':

          if (p.kind === 'choice') return resolveChoice(S, r, cmd.choice, cmd.actor);
          if (isVote) return castVote(S, r, cmd.seat, cmd.choice);
          return err(S, 'Not choosing now.');
        case 'vote': return castVote(S, r, cmd.seat, cmd.choice);
        case 'actor': {
          if (p.kind !== 'actor') return err(S, 'Not picking an actor now.');
          const choice = sceneChoices(S).find((c) => c.id === p.choice);
          return startRoll(S, r, choice, cmd.char);
        }
        case 'roll': if (p.kind !== 'roll') return err(S, 'No roll pending.'); return doRoll(S, r, p.charId);
        case 'reroll': if (p.kind !== 'reroll') return err(S, 'No reroll pending.'); if (cmd.use === 'none' || !cmd.use) return finishCheck(S, r, p.charId, tierOf(S.pendingChoice.roll, S.pendingChoice.dc)); return applyReroll(S, r, p.charId, cmd.use);
        case 'freeText': if (!['choice', 'vote'].includes(p.kind)) return err(S, 'Not now.'); return handleFreeText(S, r, cmd.seat || p.seat, String(cmd.text || '').slice(0, 200), cmd.aiInterp);
        case 'confirm': {
          if (p.kind !== 'confirm') return err(S, 'Nothing to confirm.');
          if (!cmd.ok && !cmd.approach && cmd.pick == null) { S.pending = p.back; return S; }
          const interp = cmd.pick != null ? (p.candidates || [])[cmd.pick] : cmd.ok ? p.interp : { improv: true, approach: cmd.approach, label: common.approaches[cmd.approach]?.label, actor: seatCharId(S, p.seat) };
          if (!interp) { S.pending = p.back; return S; }
          narrate(S, `"${String(p.text).slice(0, 140)}"`, { kind: 'player', who: seatCharId(S, p.seat) });
          if (interp.talk) {
            // An NPC answers in character. Talk only: no effects, no roll, same decision still open.
            if (interp.flavor) narrate(S, interp.flavor, { kind: 'flavor' });
            narrate(S, `${S.npcs[interp.npc].name}: “${interp.line}”`, { kind: 'npc' });
            S.npcs[interp.npc].met = true;
            S.pending = p.back; return S;
          }
          if (p.back.kind === 'vote') { p.back.kind = 'choice'; p.back.seat = p.seat; }
          return resolveCreative(S, r, p.seat, interp, p.text);
        }
        case 'next': if (p.kind !== 'chapterEnd') return err(S, 'Not at a chapter break.'); S.chapterIdx++; S.status = 'play'; return (startChapter(S, r), S);
        case 'continue': if (p.kind !== 'combatEnd') return err(S, 'Nothing to continue.'); return (continueAfterCombat(S, r), S);
        case 'move': { if (p.kind !== 'combat') return err(S, 'Not in combat.'); const res = moveTo(S, ctx, { dice: r.dice, world: r.world }, p.unit, cmd.x, cmd.y); if (res.error) return err(S, res.error); if (S.combat.result) runCombat(S, r); return S; }
        case 'act': {
          if (p.kind !== 'combat') return err(S, 'Not in combat.');
          const res = doAction(S, ctx, { dice: r.dice, world: r.world }, S.combat.units[p.unit], cmd);
          if (res.error) return err(S, res.error);
          S.spot[S.combat.units[p.unit].ref] = (S.spot[S.combat.units[p.unit].ref] || 0) + 0.25;
          if (S.combat.result) runCombat(S, r);
          return S;
        }
        case 'endTurn': if (p.kind !== 'combat') return err(S, 'Not in combat.'); endTurn(S, ctx, { dice: r.dice, world: r.world }); runCombat(S, r); return S;
        case 'autoTurn': {
          if (p.kind !== 'combat') return err(S, 'Not in combat.');
          aiCombatTurn(S, ctx, r, S.combat.units[p.unit]);
          if (!S.combat.result) endTurn(S, ctx, { dice: r.dice, world: r.world });
          runCombat(S, r); return S;
        }
        case 'request': {
          const c = Object.values(S.companions).find((x) => x.hp > 0); if (!c) return err(S, 'No companion here.');
          const ok = r.world.float() < 0.4 + 0.07 * c.loyalty - 0.08 * Math.max(0, c.hunger - 2);
          if (S.combat) { const u = S.combat.units[c.id]; if (u) u.order = ok ? cmd.req : u.order; }
          c.lastRequest = { req: cmd.req, ok };
          narrate(S, ok ? `{companion} rumbles agreement and does as asked (${cmd.req}).` : `{companion} gives the request a long look and does something else entirely.`, { kind: 'combat' });
          return S;
        }
        case 'useItem': {
          const ch = cmd.char || seatCharId(S, cmd.seat); const rt = S.chars[ch];
          const has = S.items.indexOf(cmd.item); const it = common.items[cmd.item];
          if (has < 0 || !it?.heal) return err(S, 'Can\'t use that now.');
          S.items.splice(has, 1); const amt = rollDamage(it.heal, r.dice).total; heal(rt, ctx.derived(S, ch), amt);
          narrate(S, `${name(S, ch)} drinks a ${it.name} and regains ${amt} HP.`, { kind: 'sys' });
          return S;
        }
        default: return err(S, 'Unknown command ' + cmd.t);
      }
  }

  function castVote(S, r, seat, choice) {
    const p = S.pending;
    if (p.kind !== 'vote') return err(S, 'No vote open.');
    if (!p.voters.includes(seat)) return err(S, 'You are not voting on this one.');
    if (p.votes[seat]) return err(S, 'You already voted.');
    if (!p.options.some((o) => o.id === choice && !o.locked)) return err(S, 'Not an option.');
    p.votes[seat] = choice;
    const remaining = p.voters.filter((v) => !p.votes[v]);
    if (remaining.length) { setPending(S, { ...p, seat: remaining[0] }); return S; }
    const tally = {};
    for (const v of Object.values(p.votes)) tally[v] = (tally[v] || 0) + 1;
    const max = Math.max(...Object.values(tally));
    const top = Object.keys(tally).filter((k) => tally[k] === max);
    const lead = leaderSeat(S);
    const winner = top.length === 1 ? top[0] : (p.votes[lead] && top.includes(p.votes[lead]) ? p.votes[lead] : top.sort()[0]);
    narrate(S, `The vote: ${Object.entries(tally).map(([k, n]) => `${p.options.find((o) => o.id === k)?.label} (${n})`).join(', ')}.${top.length > 1 ? ' Tie goes to the scene leader.' : ''}`, { kind: 'sys' });
    S.pending = { ...p, kind: 'choice', seat: lead };
    return resolveChoice(S, r, winner);
  }

  function always(S, r, cmd) {
    if (cmd.t === 'setController') {
      const seat = S.seats.find((s) => s.id === cmd.seat); if (!seat) return err(S, 'No such seat.');
      seat.controller = cmd.controller === 'human' ? 'human' : 'computer';
      narrate(S, `${name(S, seat.charId)} is now ${seat.controller === 'human' ? 'player-controlled' : 'on autopilot'}.`, { kind: 'sys' });
      if (S.handoff && S.handoff.to === seat.id && seat.controller === 'computer') S.handoff = null;
      // refresh a vote's voter list if needed
      if (S.pending?.kind === 'vote' || S.pending?.kind === 'choice') { const keep = S.pending; buildChoices(S, r); if (S.pending.kind === keep.kind) S.pending.options = keep.options; }
      else if (S.pending) setPending(S, S.pending);
      return S;
    }
    if (cmd.t === 'settings') { Object.assign(S.settings, cmd.patch || {}); return S; }
    if (cmd.t === 'rerollSlots') {
      const ch = chapterOf(S);
      if (Object.keys(S.visited).length > 1 && S.visited[ch.start] && Object.keys(S.visited).some((k) => k !== ch.start)) return err(S, 'You can only re-roll at the very start of a chapter.');
      const camp = campaignOf(S);
      const defs = Object.fromEntries(Object.entries(camp.slots || {}).filter(([, d]) => d.scope === ch.id));
      Object.assign(S.slots, pickSlots(defs, r.world, 'surprising'));
      for (const [nid, n] of Object.entries(camp.npcs || {})) if (n.fromSlot && defs[n.fromSlot]) { const v = slotVariant(camp.slots, S.slots, n.fromSlot); if (v) S.npcs[nid] = { ...S.npcs[nid], ...v.values, fixed: true }; }
      narrate(S, 'The chapter\'s hidden details have been shuffled.', { kind: 'sys' });
      return S;
    }
    return S;
  }

  // ---------------- per-seat view ----------------
  function view(S, seatId) {
    const seat = S.seats.find((s) => s.id === seatId);
    const ch = chapterOf(S); const sc = sceneOf(S);
    const party = S.seats.map((s) => {
      const rt = S.chars[s.charId]; const d = ctx.derived(S, s.charId);
      const base = { seat: s.id, controller: s.controller, id: s.charId, name: rt.sheet.name, pronouns: rt.sheet.pronouns, species: d.speciesName, className: d.className, subclass: d.subclassName, level: rt.level, hp: rt.hp, hpMax: d.hpMax, tempHp: rt.tempHp, ac: rt.mageArmor ? Math.max(d.ac, d.mageArmorAC) : d.ac, conditions: rt.conditions, role: d.role, skillMods: d.skillMods, saveMods: d.saveMods, personality: S.pers[s.charId] };
      if (s.id === seatId || !seat || s.controller === 'computer') Object.assign(base, { sheet: rt.sheet, derived: { ...d, has: undefined }, slotsUsed: rt.slotsUsed, res: rt.res, items: rt.items, concentration: rt.concentration, lattice: rt.lattice, quirks: S.quirks.filter((q) => q.holder === s.charId), runQuirk: S.runQuirk[s.charId] });
      return base;
    });
    const canSee = (e) => e.vis === 'all' || e.vis === seatId;
    let pending = null;
    if (S.pending) {
      const p = S.pending;
      const mine = p.seat === seatId || (p.kind === 'vote' && p.voters.includes(seatId) && !p.votes[seatId]);
      pending = mine ? { ...p, back: undefined, votes: p.kind === 'vote' ? Object.keys(p.votes) : undefined } : { kind: p.kind, seat: p.seat, waiting: true };
      if (S.handoff && S.handoff.to !== seatId) pending = { kind: 'handoff', seat: S.handoff.to, waiting: true };
    }
    const v = {
      v: S.v, step: S.step, seed: S.seed, you: seatId, status: S.status,
      campaign: { id: S.campaignId, title: campaignTitle(S), tone: campaignOf(S).tone || "", chapters: campaignOf(S).chapters.map((c, i) => ({ id: c.id, title: i <= S.chapterIdx ? (i === S.chapterIdx ? chapterTitle(S) : c.title) : (i === S.chapterIdx + 1 ? c.title : '???'), n: i + 1, state: i < S.chapterIdx ? 'done' : i === S.chapterIdx ? 'now' : 'later' })) },
      chapter: { id: ch.id, n: S.chapterIdx + 1, title: chapterTitle(S) },
      scene: sc ? { id: S.sceneId, title: sc.title, art: sc.art || {}, tight: !!sc.tightSpace, outdoor: !!sc.outdoor, improvDC: sc.improvDC || 13, npcs: sceneNpcIds(S).map((id) => ({ id, name: S.npcs[id].name, attitude: S.npcs[id].attitude })) } : null,
      party, seats: S.seats.map((s) => ({ ...s })),
      companions: Object.values(S.companions).map((c) => ({ id: c.id, name: c.name, owner: c.owner, hp: c.hp, hpMax: c.hpMax, ac: c.ac, size: c.size, mood: companionMood(c), hunger: c.hunger, loyalty: c.loyalty, waiting: c.waiting })),
      flags: Object.fromEntries(Object.entries(S.flags).filter(([k]) => !k.startsWith('_'))),
      clues: S.clues.map((c) => ({ id: c, label: S.clueInfo[c] || c })),
      npcs: Object.fromEntries(Object.entries(S.npcs).filter(([id]) => S.npcs[id].met || Object.values(S.visited).length).map(([id, n]) => [id, { name: n.name, look: n.look, attitude: n.attitude, memory: n.memory.slice(-4) }])),
      clocks: Object.values(S.clocks).filter((c) => !c.hidden).map((c) => ({ id: c.id, name: c.name, value: c.value, max: c.max, done: c.done })),
      tension: S.tension, time: { ...S.time, of: ctx.timeOfDay(S) }, weather: S.weather, gold: S.gold, items: S.items.map((i) => ({ id: i, ...(common.items[i] || { name: i }) })),
      log: S.log.filter(canSee).map((e) => ({ k: e.k, text: e.text, who: e.who, step: e.step, sc: e.sc, ch: e.ch })),
      visited: Object.keys(S.visited), pending, handoff: S.handoff, saveTick: S.saveTick, error: S.error, settings: { ...S.settings },
      combat: S.combat ? viewCombat(S) : null
    };
    if (S.settings.debug) v.debug = { hidden: S.hidden, slots: S.slots, rng: S.rng.pos };
    return v;
  }
  function viewCombat(S) {
    const C = S.combat; const cu = currentUnit(S);
    return { round: C.round, map: C.map, goal: C.goal, title: C.title, current: cu?.id || null, order: C.order.map((id) => ({ id, name: C.units[id].name, kind: C.units[id].kind })),
      units: Object.values(C.units).map((u) => ({ id: u.id, kind: u.kind, team: u.team, name: u.name, x: u.x, y: u.y, hp: u.hp, maxHp: u.maxHp, ac: u.team === 'party' ? u.ac : undefined, conds: u.conds, big: !!u.big, out: !!u.out, escaped: !!u.escaped, fled: !!u.fled, moveLeft: u.moveLeft, action: u.action, bonus: u.bonus, attacksLeft: u.attacksLeft, ref: u.ref })),
      result: C.result };
  }

  return { init, reduce, view, ctx, data, STATE_VERSION, TIERS };
}

// Replay: initial options + command log → final state.
export function replay(game, initOpts, log) {
  let S = game.init(initOpts);
  for (const cmd of log) S = game.reduce(S, cmd);
  return S;
}

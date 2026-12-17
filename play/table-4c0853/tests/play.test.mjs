import { test, assert, eq } from './t.mjs';
import { loadData, makeGame, seatsFor, autoplay } from './harness.mjs';
import { dataWithDummy } from './fixtures.mjs';
import { computerCommand } from '../core/ai.js';
import { autoFill } from '../core/characters.js';
import { allSlotCombos } from '../core/variety.js';
import { Rng, newRngState } from '../core/rng.js';

const data = loadData();
const game = makeGame(data);
const camp = data.campaigns.hollowtooth;
const CREW = ['hilda', 'sorrel', 'grushka', 'bran'];

function sanity(S) {
  const lines = S.log.filter((e) => ['narr', 'epilogue', 'banter', 'title', 'recap', 'sys', 'roll', 'private'].includes(e.k)).map((e) => e.text);
  for (const l of lines) {
    assert(!/\{[a-zA-Z][\w.:-]*\}/.test(l), 'unfilled template token: ' + l.slice(0, 80));
    assert(!/\bundefined\b|\bNaN\b|\[object /.test(l), 'broken text: ' + l.slice(0, 80));
  }
  const narr = S.log.filter((e) => e.k === 'narr' || e.k === 'banter').map((e) => e.text);
  eq(new Set(narr).size, narr.length, 'a narration line repeated within one playthrough');
  assert(S.chapterIdx === camp.chapters.length - 1 && S.status === 'done', 'did not reach the end');
}

// Per-chapter slot groups, so "every combination" is enumerated where it matters.
function chapterSlotCombos() {
  const groups = {};
  for (const [sid, def] of Object.entries(camp.slots)) (groups[def.scope || 'campaign'] ||= {})[sid] = def;
  return Object.fromEntries(Object.entries(groups).map(([g, defs]) => [g, allSlotCombos(defs)]));
}

test('Playthrough: every mystery combination (culprit x motive x clue layout) completes and stays solvable', () => {
  const combos = chapterSlotCombos().ch4;
  let runs = 0;
  for (const combo of combos) for (let k = 0; k < 2; k++) {
    const S0 = game.init({ campaignId: 'hollowtooth', seed: `MY-${JSON.stringify(combo)}-${k}`, seats: seatsFor(data, CREW), forcedSlots: combo });
    const { S } = autoplay(game, S0);
    sanity(S); runs++;
    eq(S.slots.culprit, combo.culprit, 'forced culprit');
  }
  return { combos: combos.length, runs };
});
test('Playthrough: every chapter\'s slot combinations (sampled jointly) complete without dead ends', () => {
  const groups = chapterSlotCombos();
  const sizes = Object.fromEntries(Object.entries(groups).map(([g, c]) => [g, c.length]));
  const rng = new Rng(newRngState('combo-sampler'), 'world');
  let runs = 0;
  // cover every variant of every group at least once, then sample random joint combinations
  const maxLen = Math.max(...Object.values(groups).map((c) => c.length));
  for (let i = 0; i < maxLen + 40; i++) {
    const forced = {};
    for (const c of Object.values(groups)) Object.assign(forced, i < maxLen ? c[i % c.length] : rng.pick(c));
    const chaos = ['authored', 'balanced', 'surprising'][i % 3];
    const party = [CREW, ['rook', 'bran', 'kestrel', 'zeph'], ['kestrel', 'tally', 'grushka', 'vael'], ['odalys', 'zeph']][i % 4];
    const { S } = autoplay(game, game.init({ campaignId: 'hollowtooth', seed: 'SC' + i, seats: seatsFor(data, party), forcedSlots: forced, settings: { chaos } }));
    sanity(S); runs++;
  }
  return { groupSizes: sizes, runs };
});
test('Playthrough: auto-filled and unbalanced computer parties (sizes 1-4) complete Campaign 1', () => {
  const rng = new Rng(newRngState('parties'), 'world');
  const parties = [['zeph', 'sorrel'], ['kestrel', 'tally'], ['rook'], ['bran', 'odalys', 'grushka'], ['vael', 'rook', 'hilda', 'kestrel']];
  for (let i = 0; i < 6; i++) parties.push(autoFill([], data.sheets, 1 + (i % 4), rng).map((s) => s.id));
  for (const [i, p] of parties.entries()) { const { S } = autoplay(game, game.init({ campaignId: 'hollowtooth', seed: 'PT' + i, seats: seatsFor(data, p) })); sanity(S); }
  return { parties: parties.length };
});

test('Variety: 200 seeds of Campaign 1 vary culprits, layouts, events, and loot; nothing dominates', () => {
  const tally = { culprit: {}, motive: {}, clueSpots: {}, vaultLayout: {}, burnTarget: {}, chestPlace: {} };
  const events = {}, loot = new Set(); let lines = 0, uniqueRuns = 0;
  for (let i = 0; i < 200; i++) {
    const { S } = autoplay(game, game.init({ campaignId: 'hollowtooth', seed: 'VAR' + i, seats: seatsFor(data, CREW) }));
    for (const k of Object.keys(tally)) tally[k][S.slots[k]] = (tally[k][S.slots[k]] || 0) + 1;
    for (const d of S.drawn) events[d] = (events[d] || 0) + 1;
    for (const q of S.quirks) loot.add(q.name);
    S.log.filter((e) => /^\((Found|Gained)|^Found:/.test(e.text)).forEach((e) => loot.add(e.text));
    const narr = S.log.filter((e) => e.k === 'narr').map((e) => e.text); lines += narr.length; if (new Set(narr).size === narr.length) uniqueRuns++;
  }
  for (const [k, t] of Object.entries(tally)) {
    const vals = Object.values(t); const max = Math.max(...vals) / 200;
    assert(Object.keys(t).length >= 2, `${k} never varied`);
    assert(max < 0.6, `${k} is dominated by one variant (${(max * 100).toFixed(0)}%)`);
  }
  eq(uniqueRuns, 200, 'some run repeated a narration line');
  const distinct = Object.fromEntries(Object.entries(tally).map(([k, t]) => [k, t]));
  return { ...distinct, distinctEventCards: Object.keys(events).length, distinctLootResults: loot.size, avgNarrationLines: Math.round(lines / 200) };
});

test('Determinism: same seed + same command log reproduces the identical final state', () => {
  for (const seed of ['DET1', 'DET2', 'DET3']) {
    const opts = { campaignId: 'hollowtooth', seed, seats: seatsFor(data, CREW, ['human', 'computer', 'human', 'computer']) };
    const { S, log } = autoplay(game, game.init(opts));
    let R = game.init(opts); for (const c of log) R = game.reduce(R, c);
    eq(JSON.stringify(R), JSON.stringify(S), 'replay diverged for ' + seed);
  }
});

test('Serialization: save/load round-trips mid-combat and mid-hand-off lose nothing', () => {
  const opts = { campaignId: 'hollowtooth', seed: 'SER1', seats: seatsFor(data, CREW, ['human', 'human', 'computer', 'computer']) };
  const { S: full, log } = autoplay(game, game.init(opts));
  let S = game.init(opts); let midCombat = null, midHandoff = null;
  for (let i = 0; i < log.length; i++) {
    if (!midCombat && S.pending?.kind === 'combat') midCombat = i;
    if (!midHandoff && S.handoff) midHandoff = i;
    S = game.reduce(S, log[i]);
  }
  assert(midCombat != null && midHandoff != null, 'test run should include combat and hand-offs');
  for (const at of [midCombat, midHandoff]) {
    let A = game.init(opts); for (let i = 0; i < at; i++) A = game.reduce(A, log[i]);
    let B = JSON.parse(JSON.stringify(A));
    for (let i = at; i < log.length; i++) B = game.reduce(B, log[i]);
    eq(JSON.stringify(B), JSON.stringify(full), 'resumed game diverged at step ' + at);
  }
  return { midCombatStep: midCombat, midHandoffStep: midHandoff };
});

test('View filter: no seat sees hidden rolls, story slots, RNG state, or another seat\'s private messages', () => {
  let checked = 0, privates = 0;
  for (let i = 0; i < 40 && privates < 3; i++) {
    let runPrivates = 0;
    const opts = { campaignId: 'hollowtooth', seed: 'VIEW' + i, seats: seatsFor(data, CREW, ['human', 'human', 'human', 'human']) };
    autoplay(game, game.init(opts), { onStep: (S) => {
      for (const seat of S.seats) {
        const v = game.view(S, seat.id); const j = JSON.stringify(v);
        for (const k of ['debug', 'slots', 'hidden', 'rng', 'replaySeen', 'unmatched', 'seen', 'lines', 'forcedSlots', 'pendingChoice', 'used']) assert(!(k in v), 'internal state leaked: ' + k);
        assert(!j.includes(S.seed + '|') && !/"pos":\{"dice"/.test(j), 'rng position leaked');
        for (const h of S.hidden) assert(!j.includes(`"total":${h.total},"tier"`), 'hidden roll leaked');
        for (const e of S.log) if (e.k === 'private') { const mine = e.vis === seat.id; if (!mine) assert(!j.includes(JSON.stringify(e.text).slice(1, -1)), 'private message leaked to another seat'); }
        if (S.pending && S.pending.seat !== seat.id && S.pending.kind !== 'vote') assert(v.pending.waiting, 'another seat\'s options leaked');
        checked++;
      }
      runPrivates = S.log.filter((e) => e.k === 'private').length;
    } });
    privates += runPrivates;
  }
  assert(privates > 0, 'expected at least one private message in the sample');
  return { viewsChecked: checked };
});

test('Seats: 1 human + 3 computer, 2 + 2, 4 humans, 0 humans, and switching control mid-scene', () => {
  const out = {};
  for (const [label, ctrls] of [['1+3', ['human', 'computer', 'computer', 'computer']], ['2+2', ['human', 'computer', 'human', 'computer']], ['4h', ['human', 'human', 'human', 'human']], ['0h', []]]) {
    let handoffs = 0, votes = 0, advice = 0;
    const { S } = autoplay(game, game.init({ campaignId: 'hollowtooth', seed: 'SEAT-' + label, seats: seatsFor(data, CREW, ctrls) }), { onStep: (S2, cmd) => { if (cmd.t === 'ack') handoffs++; if (cmd.t === 'vote') votes++; if (S2.pending?.advice?.length) advice++; } });
    sanity(S);
    const humans = ctrls.filter((c) => c === 'human').length;
    if (humans >= 2) assert(handoffs > 0, `${label}: expected hand-offs`);
    if (humans === 1) assert(handoffs === 0 && advice > 0, `${label}: solo has no hand-offs, gets advice`);
    out[label] = { handoffs, votes, adviceMoments: advice };
  }
  // switch control mid-scene
  let S = game.init({ campaignId: 'hollowtooth', seed: 'SWITCH', seats: seatsFor(data, CREW, ['human', 'computer', 'computer', 'computer']) });
  let n = 0;
  const { S: end } = autoplay(game, S, { onStep: (S2) => { n++; } , humanPolicy: (v, seat, S2) => {
    if (S2.step === 20) return { t: 'setController', seat: 's2', controller: 'human' };
    if (S2.step === 60) return { t: 'setController', seat: 's1', controller: 'computer' };
    if (S2.step === 61 && S2.seats[0].controller === 'computer') return { t: 'setController', seat: 's1', controller: 'human' };
    return null;
  } });
  sanity(end);
  return out;
});

test('Votes: computer seats never outvote a human; ties go to the scene leader', () => {
  let S = game.init({ campaignId: 'hollowtooth', seed: 'VOTE', seats: seatsFor(data, CREW, ['human', 'human', 'computer', 'computer']) });
  if (S.handoff) S = game.reduce(S, { t: 'ack', seat: S.handoff.to });
  eq(S.pending.kind, 'vote'); eq(JSON.stringify(S.pending.voters), JSON.stringify(['s1', 's2']), 'only humans vote');
  const [a, b] = S.pending.options.filter((o) => !o.locked);
  S = game.reduce(S, { t: 'vote', seat: 's1', choice: a.id }); if (S.handoff) S = game.reduce(S, { t: 'ack', seat: S.handoff.to });
  S = game.reduce(S, { t: 'vote', seat: 's2', choice: b.id });
  assert(S.log.some((e) => /Tie goes to the scene leader/.test(e.text)), 'tie announced');
  // Solo: the human decides, computers only advise
  let T = game.init({ campaignId: 'hollowtooth', seed: 'SOLO', seats: seatsFor(data, CREW, ['human']) });
  eq(T.pending.kind, 'choice'); eq(T.pending.seat, 's1');
});

test('Companions: auto-join with owner, absent without, never take a seat, respect tight spaces; pack hooks apply', () => {
  const d2 = dataWithDummy(); const g2 = makeGame(d2);
  const withOwner = g2.init({ campaignId: 'hollowtooth', seed: 'COMP1', seats: seatsFor(d2, ['testbard', 'hilda', 'bran', 'sorrel']), packHooks: d2.hooks });
  eq(Object.keys(withOwner.companions).join(), 'testbeast'); eq(withOwner.seats.length, 4, 'companion takes no seat');
  assert(!withOwner.seats.some((s) => s.charId === 'testbeast'));
  const without = g2.init({ campaignId: 'hollowtooth', seed: 'COMP2', seats: seatsFor(d2, CREW), packHooks: d2.hooks });
  eq(Object.keys(without.companions).length, 0, 'no companion without its owner');
  let sawWait = false, sawTightWithBeast = false, sawCombatToken = false;
  const { S } = autoplay(g2, withOwner, { onStep: (S2) => {
    const sc = d2.campaigns.hollowtooth.chapters[S2.chapterIdx].scenes[S2.sceneId];
    if (sc?.tightSpace) { if (S2.companions.testbeast.waiting) sawWait = true; else sawTightWithBeast = true; }
    if (S2.combat?.units?.testbeast) sawCombatToken = true;
  } });
  sanity(S);
  assert(sawWait && !sawTightWithBeast, 'companion must wait outside tight spaces');
  assert(S.log.some((e) => e.text === 'Test Title Override'), 'pack title override shown');
  assert(S.log.some((e) => /Test Chapter Override/.test(e.text)), 'pack chapter title override shown');
  // without the owner, no pack hook text appears
  const { S: S3 } = autoplay(g2, without); sanity(S3);
  assert(!S3.log.some((e) => /dummy pack|Test Title/.test(e.text)), 'hooks must not fire without their character');
  // many seeds with the dummy pack unlocked
  for (let i = 0; i < 25; i++) { const { S: s } = autoplay(g2, g2.init({ campaignId: 'hollowtooth', seed: 'CP' + i, seats: seatsFor(d2, i % 2 ? ['testbard', 'hilda', 'sorrel'] : CREW), packHooks: d2.hooks }), { onStep: (S2) => { if (S2.combat?.units?.testbeast) sawCombatToken = true; } }); sanity(s); }
  assert(sawCombatToken, 'companion should fight alongside the party at least once');
  return { companionInCombat: sawCombatToken };
});

test('Free text: everyday phrasing finds the matching written option', () => {
  let S = game.init({ campaignId: 'hollowtooth', seed: 'FREETEXT', seats: seatsFor(data, CREW, ['human']) });
  const top = (S, t) => { const R = game.reduce(S, { t: 'freeText', seat: 's1', text: t }); return R.pending.candidates?.[0]?.choice || R.pending.candidates?.[0]?.label; };
  const expect = { 'I chase after the guy with the lantern': 'followLantern', 'ask the locals if anyone is hiring': 'askWork', 'grab a drink at the tavern and eavesdrop': 'listenInn', 'look for work': 'askWork' };
  for (const [t, id] of Object.entries(expect)) eq(top(S, t), id, t);
  S = game.reduce(S, { t: 'choose', seat: 's1', choice: 'askWork' });
  if (S.pending.kind === 'actor') S = game.reduce(S, { t: 'actor', seat: 's1', char: 'grushka' });
  if (S.pending.kind === 'roll') S = game.reduce(S, { t: 'roll', seat: 's1' });
  if (S.pending.kind === 'reroll') S = game.reduce(S, { t: 'reroll', seat: 's1', use: 'none' });
  eq(S.sceneId, 'c1_pell');
  for (const [t, id] of Object.entries({ 'tell him we already know what is in the chest': 'bluffKnow', 'demand more money': 'haggle', 'fine we take the job': 'accept' })) eq(top(S, t), id, t);
  // an idea that matches nothing written becomes a check in the player's own words
  const R = game.reduce(S, { t: 'freeText', seat: 's1', text: 'threaten pell' });
  const pick = R.pending.candidates.findIndex((c) => c.improv);
  const R2 = game.reduce(R, { t: 'confirm', seat: 's1', pick });
  assert(R2.log.some((e) => /threaten pell/.test(e.text)), 'improvised outcome echoes the player\'s words');
});
test('Who tries it: asked for unnamed options, skipped when the option names someone', () => {
  let S = game.init({ campaignId: 'hollowtooth', seed: 'ACTOR', seats: seatsFor(data, CREW, ['human']) });
  const R = game.reduce(S, { t: 'choose', seat: 's1', choice: 'askWork' });
  eq(R.pending.kind, 'actor', 'unnamed option asks who tries');
  const d2 = dataWithDummy(); const g2 = makeGame(d2);
  let T = g2.init({ campaignId: 'hollowtooth', seed: 'ACTOR2', seats: seatsFor(d2, ['hilda', 'testbard', 'bran'], ['human']), packHooks: [{ campaign: 'hollowtooth', scenes: { c1_arrive: { choices: [{ id: 'named', label: 'Testbard sings', actor: 'testbard', approach: 'perform', check: { skill: 'performance', dc: 10, tiers: { success: { text: ['ok'] }, fail: { text: ['no'], effects: [{ tension: 1 }] } } } }] } } }] });
  const o = T.pending.options.find((x) => x.id === 'named'); assert(o.actorFixed, 'named option is marked');
  T = g2.reduce(T, { t: 'choose', seat: 's1', choice: 'named' });
  assert(T.pending.kind !== 'actor', 'named option skips the question');
});

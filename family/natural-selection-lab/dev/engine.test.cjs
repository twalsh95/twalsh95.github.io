// Run from the repo root:  node --test family/natural-selection-lab/dev/engine.test.cjs
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('./src/engine.js');
const SCENARIOS = require('./src/scenarios.js');
const byId = id => SCENARIOS.find(s => s.id === id);
const even = sc => Object.fromEntries(sc.traits.map(t => [t.id, [1, 1, 1]]));
const pure = (sc, v) => Object.fromEntries(sc.traits.map(t => { const w = [0, 0, 0]; w[v] = 10; return [t.id, w]; }));

test('same seed and choices give the identical run', () => {
  for (const sc of SCENARIOS) {
    const plan = [{ gen: 2, trait: 0, variant: 2 }];
    const a = E.simulate(sc, even(sc), 4242, plan);
    const b = E.simulate(sc, even(sc), 4242, plan);
    assert.deepEqual(a.history, b.history, sc.id);
    assert.equal(a.survived, b.survived);
  }
});

test('different seeds give different runs', () => {
  const sc = byId('tundra');
  const a = E.simulate(sc, even(sc), 1).history.map(h => h.n).join();
  const b = E.simulate(sc, even(sc), 2).history.map(h => h.n).join();
  assert.notEqual(a, b);
});

test('event schedule depends on the seed only, not on choices', () => {
  const sc = byId('desert');
  const a = E.createRun(sc, { mix: even(sc), seed: 77 }).events;
  const b = E.createRun(sc, { mix: pure(sc, 0), seed: 77 }).events;
  assert.deepEqual(a, b);
  for (const e of a) {
    const def = sc.events.find(d => d.id === e.id);
    assert.ok(e.start >= def.window[0] && e.start <= def.window[1]);
    assert.equal(e.end - e.start + 1, def.duration);
  }
});

test('founding mix is exact', () => {
  assert.deepEqual(E.foundingCounts(40, [6, 2, 2]), [24, 8, 8]);
  assert.deepEqual(E.foundingCounts(40, [1, 1, 1]).reduce((a, b) => a + b), 40);
  assert.deepEqual(E.foundingCounts(40, [0, 10, 0]), [0, 40, 0]);
  const sc = byId('finch');
  const run = E.createRun(sc, { mix: { ...even(sc), beak: [5, 0, 5] }, seed: 9 });
  assert.deepEqual(run.history[0].counts[0], [20, 0, 20]);
});

test('inheritance: with no mutation, each trait comes from one of the two parents', () => {
  const sc = { ...byId('tundra'), mutation: 0 };
  const run = E.createRun(sc, { mix: even(sc), seed: 31 });
  for (let g = 0; g < 6 && !run.over; g++) {
    const before = new Map(run.pop.map(i => [i.id, i.g.slice()]));
    E.step(run);
    for (const kid of run.pop.filter(i => i.born === run.gen)) {
      const m = before.get(kid.mom), d = before.get(kid.dad);
      assert.ok(m && d, 'parents were alive');
      kid.g.forEach((v, ti) => assert.ok(v === m[ti] || v === d[ti]));
    }
  }
});

test('individuals never change their traits', () => {
  const sc = byId('finch');
  const run = E.createRun(sc, { mix: even(sc), seed: 5 });
  const seen = new Map();
  while (!run.over) {
    for (const i of run.pop) {
      const key = i.g.join();
      if (seen.has(i.id)) assert.equal(seen.get(i.id), key);
      else seen.set(i.id, key);
    }
    E.step(run);
  }
});

test('mutation shifts only to a neighboring variant, at about the set rate', () => {
  const sc = { ...byId('moth'), mutation: 0.2 };
  const run = E.createRun(sc, { mix: pure(sc, 0), seed: 3 });
  E.step(run);
  let changed = 0, total = 0;
  for (const kid of run.pop) kid.g.forEach(v => { total++; if (v !== 0) { changed++; assert.equal(v, 1); } });
  assert.ok(changed / total > 0.1 && changed / total < 0.3, `rate ${changed / total}`);
});

test('no hard cap: populations rise above the crowding threshold, but crowding keeps them far below the safety limit', () => {
  for (const sc of SCENARIOS) {
    let maxN = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const run = E.simulate(sc, even(sc), seed);
      run.history.forEach(h => { maxN = Math.max(maxN, h.n); });
    }
    assert.ok(maxN > sc.crowd, `${sc.id} never got crowded (max ${maxN})`);
    assert.ok(maxN < sc.cap * 0.5, `${sc.id} ran away to ${maxN}`);
  }
});

test('density thresholds: too few, healthy, crowded, overcrowded', () => {
  const sc = byId('tundra');
  assert.equal(E.density(sc, sc.few - 1), 'few');
  assert.equal(E.density(sc, sc.few), 'ok');
  assert.equal(E.density(sc, sc.crowd), 'ok');
  assert.equal(E.density(sc, sc.crowd + 1), 'crowded');
  assert.equal(E.density(sc, Math.floor(sc.crowd * 1.5) + 1), 'over');
  assert.deepEqual(E.densityConds(sc, sc.crowd * 2), ['crowded*2']);
  // crowding lowers survival, and doubles its trait effects when overcrowded
  const g = [1, 1, 1, 1, 2, 2]; // medium fat? no: high fat (0 in crowding), large litter (- in crowding)
  const ok = E.survivalChance(sc, g, ['normal']), c1 = E.survivalChance(sc, g, ['normal', 'crowded']), c2 = E.survivalChance(sc, g, ['normal', 'crowded*2']);
  assert.ok(ok > c1 && c1 > c2);
  assert.equal(Math.round((ok - c1) * 1000), Math.round((-sc.crowdHarsh[0] + E.STEP) * 10));
  // crowding and too-few change babies per pair
  assert.equal(E.cond(sc, 'crowded').births, sc.crowdBirths[0]);
  assert.equal(E.cond(sc, 'crowded*2').births, sc.crowdBirths[1]);
  assert.equal(E.cond(sc, 'few').births, sc.fewBirths);
});

test('density is applied from the population at the start of each generation', () => {
  const sc = byId('marsh');
  const run = E.createRun(sc, { mix: even(sc), seed: 4 });
  while (!run.over) {
    const n = run.pop.length; E.step(run);
    const h = run.history[run.history.length - 1];
    assert.equal(h.before, n);
    assert.equal(h.density, E.density(sc, n));
    E.densityConds(sc, n).forEach(c => assert.ok(h.conds.includes(c)));
  }
});

test('per-trait bookkeeping adds up every generation', () => {
  for (const sc of SCENARIOS) {
    const run = E.simulate(sc, even(sc), 12);
    run.history.slice(1).forEach(h => {
      h.bf.forEach((row, ti) => {
        assert.equal(row[0] + row[1] + row[2], h.before);
        assert.equal(h.sv[ti][0] + h.sv[ti][1] + h.sv[ti][2], h.survivors);
        assert.equal(h.bc[ti][0] + h.bc[ti][1] + h.bc[ti][2], h.births);
        for (let v = 0; v < 3; v++) assert.ok(h.sv[ti][v] <= row[v]);
      });
      if (!h.extinct) assert.equal(h.n, h.survivors - h.oldAge + h.births);
    });
  }
});

test('traitEffects finds the trait whose variants survived most differently', () => {
  const sc = byId('finch');
  const run = E.createRun(sc, { mix: even(sc), seed: 11 });
  while (run.gen < 3) E.step(run);
  const fx = E.traitEffects(run.history[3]);
  const top = fx.slice().sort((a, b) => b.gap - a.gap)[0];
  assert.equal(sc.traits[top.trait].id, 'beak');   // the 1977 drought
  assert.equal(top.best, 2);                        // deep
});

test('extinction: fewer than 2 survivors ends the run', () => {
  const base = byId('moth');
  const sc = { ...base, conditions: { ...base.conditions, normal: { ...base.conditions.normal, harsh: -500 } } };
  const run = E.simulate(sc, even(sc), 1);
  assert.equal(run.extinct, true);
  assert.equal(run.survived, 0);
  assert.ok(run.history[run.history.length - 1].extinct);
});

test('survival chance matches the worked example in MODEL-SPEC.md', () => {
  const sc = byId('finch');
  const p = (g, conds) => Math.round(E.survivalChance(sc, g, conds) * 100);
  assert.equal(p([2, 2, 0, 0, 0], ['normal', 'drought']), 68);   // deep beak, large body
  assert.equal(p([0, 0, 0, 0, 0], ['normal', 'drought']), 5);    // shallow, small
  assert.equal(p([1, 1, 1, 1, 1], ['normal', 'drought']), 18);   // all medium
  assert.equal(p([1, 1, 1, 1, 1], ['normal']), 80);
});

test('events apply in their generations only; drought stops breeding', () => {
  const sc = byId('finch');
  const run = E.createRun(sc, { mix: even(sc), seed: 11 });
  while (!run.over && run.gen < 3) E.step(run);
  const h3 = run.history[3];
  assert.deepEqual(h3.conds.slice(0, 2), ['normal', 'drought']);
  assert.equal(h3.births, 0);
  assert.ok(!run.history[2].conds.includes('drought'));
});

test('warning cards appear before the event and never name numbers', () => {
  const sc = byId('tundra');
  const run = E.createRun(sc, { mix: even(sc), seed: 21 });
  const cold = run.events.find(e => e.id === 'cold');
  const c = E.cards(run, cold.start - 2).filter(x => x.kind === 'warning');
  assert.equal(c.length, 1);
  assert.equal(E.cards(run, cold.start - 3).filter(x => x.id === 'cold').length, 0);
  for (const s of SCENARIOS) for (const e of s.events) assert.doesNotMatch(e.warn, /\d+%|\+\+|--/);
});

test('migrants: all carry the chosen variant; budget and control are enforced', () => {
  const sc = byId('desert');
  const run = E.createRun(sc, { mix: pure(sc, 0), seed: 2 });
  assert.ok(E.addMigrants(run, 4, 2));
  const m = run.pop.filter(i => i.migrant);
  assert.equal(m.length, sc.migrantGroup);
  m.forEach(i => assert.equal(i.g[4], 2));
  assert.ok(E.addMigrants(run, 0, 2)); assert.ok(E.addMigrants(run, 1, 2));
  assert.equal(E.addMigrants(run, 2, 2), false);
  const ctl = E.createRun(sc, { mix: even(sc), seed: 2, control: true });
  assert.equal(E.addMigrants(ctl, 0, 0), false);
});

test('scenario data is valid', () => {
  for (const sc of SCENARIOS) {
    const ids = sc.traits.map(t => t.id);
    assert.ok(sc.traits.length >= 5 && sc.traits.length <= 6, sc.id);
    assert.ok(sc.conditions.normal);
    for (const [cid, c] of Object.entries(sc.conditions)) {
      for (const [tid, row] of Object.entries(c.s || {})) {
        assert.ok(ids.includes(tid), `${sc.id}.${cid}.${tid}`);
        assert.equal(row.length, 3);
        row.forEach(sym => assert.ok(sym in E.PTS, `${sc.id}.${cid}.${tid} ${sym}`));
      }
    }
    sc.events.forEach(e => assert.ok(sc.conditions[e.cond], `${sc.id} ${e.cond}`));
    sc.traits.forEach(t => assert.equal(t.variants.length, 3));
  }
});

test('no variant is the best choice in every environment', () => {
  for (const sc of SCENARIOS) {
    const conds = Object.keys(sc.conditions);
    sc.traits.forEach(t => {
      for (let v = 0; v < 3; v++) {
        let neverWorse = true, sometimesBetter = false;
        // fewer babies counts as a cost (e.g. small litters, small moths)
        const fert = sc.conditions.normal.f && sc.conditions.normal.f[t.id];
        if (fert) { if (fert[v] < Math.max(...fert)) neverWorse = false; if (fert[v] > Math.min(...fert)) sometimesBetter = true; }
        for (const cid of conds) {
          const row = sc.conditions[cid].s && sc.conditions[cid].s[t.id];
          // score = normal + this condition (what an individual actually experiences)
          const score = x => E.PTS[(sc.conditions.normal.s[t.id] || ['0', '0', '0'])[x]] + (cid === 'normal' ? 0 : E.PTS[(row || ['0', '0', '0'])[x]]);
          for (let o = 0; o < 3; o++) {
            if (o === v) continue;
            if (score(v) < score(o)) neverWorse = false;
            if (score(v) > score(o)) sometimesBetter = true;
          }
        }
        assert.ok(!(neverWorse && sometimesBetter), `${sc.id}: ${t.name} "${t.variants[v]}" is best everywhere`);
      }
    });
  }
});

/* ---------- Field Station (game mode) ---------- */
const game = (sc, seed, mix) => E.createRun(sc, { mix: mix || even(sc), seed, game: true });

test('game runs are longer and the events come round a second time', () => {
  for (const sc of SCENARIOS) {
    const run = game(sc, 31);
    assert.equal(run.steps, E.gameSteps(sc));
    assert.ok(run.events.some(e => e.start > sc.steps), `${sc.id} has no second round`);
    assert.ok(run.events.every(e => e.end <= run.steps));
    while (!run.over) E.step(run);
    assert.ok(run.survived <= run.steps);
  }
});

test('game: points are spent and earned; you cannot overspend', () => {
  const sc = byId('tundra');
  const run = game(sc, 5);
  assert.equal(run.game.points, E.GAME.start);
  assert.ok(E.buy(run, { kind: 'migrants', trait: 0, variant: 2 }));
  assert.equal(run.game.points, E.GAME.start - E.GAME.cost.migrants);
  assert.ok(!E.buy(run, { kind: 'corridor' }), 'not enough points left');
  const p = run.game.points;
  const h = E.step(run);
  assert.equal(run.game.points, p + h.earned);
  assert.equal(h.earned, E.GAME.earn[E.density(sc, h.n)]);
  assert.ok(!E.addMigrants(run, 0, 0), 'lab migrant budget does not apply in game mode');
});

test('game: a habitat action only works during its condition, and only while it lasts', () => {
  const sc = byId('finch');
  const run = game(sc, 11);
  const drought = run.events.find(e => e.id === 'drought');
  while (run.gen < drought.start - 2) E.step(run);
  run.game.points = 99;
  assert.ok(E.buy(run, { kind: 'hab', id: 'cactus' }));
  const h1 = E.step(run);
  assert.ok(!h1.conds.includes('hab:cactus'), 'no drought yet, so no effect');
  while (run.gen < drought.start) E.step(run);
  assert.ok(run.history[drought.start].conds.includes('hab:cactus'));
  // it softens the drought by exactly its harshness
  const g = [1, 1, 1, 1, 1];
  const plain = E.survivalChance(sc, g, ['normal', 'drought']), helped = E.survivalChance(sc, g, ['normal', 'drought', 'hab:cactus']);
  assert.equal(Math.round((helped - plain) * 100), 15);
  // an always-on action applies every generation until it runs out
  const r2 = game(sc, 3); r2.game.points = 99;
  assert.ok(E.buy(r2, { kind: 'hab', id: 'food' }));
  for (let i = 0; i < 4; i++) E.step(r2);
  assert.deepEqual(r2.history.slice(1, 5).map(x => x.conds.includes('hab:food')), [true, true, true, false]);
});

test('game: no action ever changes an animal that is already alive', () => {
  const sc = byId('marsh');
  const run = game(sc, 9); run.game.points = 999;
  const genes = new Map(run.pop.map(i => [i.id, i.g.join()]));
  E.buy(run, { kind: 'hab', id: 'dunes' }); E.buy(run, { kind: 'corridor' });
  E.buy(run, { kind: 'captive', trait: 0, variant: 2 }); E.buy(run, { kind: 'migrants', trait: 1, variant: 0 });
  for (let i = 0; i < 4 && !run.over; i++) E.step(run);
  run.pop.forEach(i => { if (genes.has(i.id)) assert.equal(i.g.join(), genes.get(i.id)); });
});

test('game: captive animals are kept safe and breed only with each other', () => {
  const sc = byId('desert');
  const run = game(sc, 14); run.game.points = 99;
  const ids = new Set(run.pop.filter(i => i.g[0] === 2).map(i => i.id));
  assert.ok(E.buy(run, { kind: 'captive', trait: 0, variant: 2 }));
  assert.ok(!E.buy(run, { kind: 'captive', trait: 1, variant: 0 }), 'one captive group at a time');
  const before = new Set(run.pop.map(i => i.id));
  const h = E.step(run);
  assert.equal(h.captive, Math.min(E.GAME.captiveMax, ids.size));
  const kids = run.pop.filter(i => !before.has(i.id));
  const capKids = kids.filter(k => ids.has(k.mom) && ids.has(k.dad));
  assert.ok(capKids.length > 0);
  // both parents had high kidney efficiency, so (apart from rare mutations) so do the babies
  assert.ok(capKids.filter(k => k.g[0] === 2).length >= capKids.length - 1);
  assert.equal(run.game.captive, null);
});

test('game: the corridor brings random migrants for a few generations', () => {
  const sc = byId('tundra');
  const run = game(sc, 8); run.game.points = 99;
  assert.ok(E.buy(run, { kind: 'corridor' }));
  assert.ok(!E.buy(run, { kind: 'corridor' }), 'already open');
  const arr = [];
  for (let i = 0; i < E.GAME.corridorGens + 1 && !run.over; i++) arr.push(E.step(run).migrants);
  assert.deepEqual(arr, [...Array(E.GAME.corridorGens).fill(E.GAME.corridorPer), 0]);
});

test('game: same seed and same purchases give the same game', () => {
  const sc = byId('moth');
  const play = () => { const r = game(sc, 77); E.buy(r, { kind: 'hab', id: 'food' }); while (!r.over) { if (r.gen === 6) E.buy(r, { kind: 'migrants', trait: 0, variant: 2 }); E.step(r); } return r; };
  assert.deepEqual(play().history, play().history);
  const s = E.gameScore(play());
  assert.ok(s.kept <= s.total && s.points >= 0);
});

/* ---------- Make your own scenario ---------- */
const C = require('./src/custom.js');
const COMMON = (() => { const s = SCENARIOS[1], o = {}; ['founders', 'crowd', 'few', 'crowdHarsh', 'crowdBirths', 'fewBirths', 'cap', 'mutation', 'migrantGroup', 'actions'].forEach(k => o[k] = s[k]); return o; })();
const evenN = sc => Object.fromEntries(sc.traits.map(t => [t.id, E.evenMix(t)]));

test('custom: the example is valid and builds a scenario like the built-in ones', () => {
  const spec = C.example();
  assert.deepEqual(C.validate(spec), []);
  const sc = C.build(spec, COMMON, 'custom-1');
  assert.equal(sc.id, 'custom-1');
  assert.equal(sc.traits.length, spec.traits.length);
  for (const [cid, c] of Object.entries(sc.conditions)) {
    for (const [tid, row] of Object.entries(c.s || {})) {
      const t = sc.traits.find(x => x.id === tid);
      assert.equal(row.length, t.variants.length, cid + ' ' + tid);
      row.forEach(sym => assert.ok(sym in E.PTS, sym));
      assert.notEqual(t.type, 'looks', 'a "just for looks" trait never has effects');
    }
  }
  sc.events.forEach(e => { assert.ok(e.window[0] >= 1 && e.window[1] + e.duration - 1 <= sc.steps, e.id); assert.ok(sc.conditions[e.cond]); assert.doesNotMatch(e.warn, /\d+%|\+\+|--/); });
  assert.equal(new Set(sc.events.map(e => e.id)).size, sc.events.length, 'event ids are unique');
  assert.deepEqual(C.build(spec, COMMON, 'custom-1'), sc, 'same design, same scenario');
});

test('custom: validation explains what is missing', () => {
  const bad = C.blank();
  const errs = C.validate(bad);
  assert.ok(errs.some(e => /name/.test(e)));
  assert.ok(errs.some(e => /habitat/i.test(e)));
  const s = C.example();
  s.traits = s.traits.slice(0, 4);
  assert.ok(C.validate(s).some(e => /5 to 10 traits/.test(e)));
  const d = C.example(); d.traits[1].type = 'cover';
  assert.ok(C.validate(d).some(e => /only one trait/.test(e)));
  const v = C.example(); v.traits[0].variants = ['a', 'b'];
  assert.ok(C.validate(v).some(e => /3 to 5 variants/.test(e)));
  const l = C.example(); l.traits.push({ name: 'Spots', type: 'looks', variants: ['x', 'y', 'z'] });
  assert.deepEqual(C.validate(l), [], 'several "just for looks" traits are fine');
});

test('custom: patterns for 3 to 5 variants', () => {
  assert.deepEqual(C.pattern('hi', 2, 3), ['--', '0', '++']);
  assert.deepEqual(C.pattern('hi', 2, 5), ['--', '-', '0', '+', '++']);
  assert.deepEqual(C.pattern('lo', 2, 4), ['++', '+', '-', '--']);
  assert.deepEqual(C.pattern('cost', 1, 3), ['0', '0', '-']);
  assert.deepEqual(C.pattern('mid', 1, 3), ['-', '+', '-']);
});

test('custom: runs with 4 and 5 variants keep their bookkeeping straight', () => {
  const sc = C.build(C.example(), COMMON);
  for (let seed = 1; seed <= 20; seed++) {
    const run = E.simulate(sc, evenN(sc), seed, [{ gen: 1, trait: 1, variant: 4 }]);
    run.history.slice(1).forEach(h => {
      h.bf.forEach((row, ti) => {
        const n = sc.traits[ti].variants.length;
        assert.equal(row.length, n); assert.equal(h.counts[ti].length, n);
        assert.equal(row.reduce((a, b) => a + b, 0), h.before);
        assert.equal(h.bc[ti].reduce((a, b) => a + b, 0), h.births);
      });
    });
    run.pop.forEach(ind => ind.g.forEach((v, ti) => assert.ok(v >= 0 && v < sc.traits[ti].variants.length)));
  }
  assert.deepEqual(E.foundingCounts(40, [1, 1, 1, 1, 1]), [8, 8, 8, 8, 8]);
  assert.deepEqual(E.foundingCounts(40, [10, 0, 0, 0]), [40, 0, 0, 0]);
});

test('custom: the matching variant survives better in its event', () => {
  const sc = C.build(Object.assign(C.example(), { intensity: 'severe' }), COMMON);
  const cond = sc.events[0].cond, tid = Object.keys(sc.conditions[cond].s)[0], shell = sc.traits.findIndex(t => t.id === tid);
  const g = sc.traits.map(t => Math.floor(t.variants.length / 2));
  const lo = g.slice(), hi = g.slice(); lo[shell] = 0; hi[shell] = sc.traits[shell].variants.length - 1;
  const row = sc.conditions[cond].s[sc.traits[shell].id];
  const favorsHi = E.PTS[row[row.length - 1]] > E.PTS[row[0]];
  const pLo = E.survivalChance(sc, lo, ['normal', cond]), pHi = E.survivalChance(sc, hi, ['normal', cond]);
  assert.ok(favorsHi ? pHi > pLo : pLo > pHi);
});

test('custom: every habitat and setting builds and plays, in the lab and in the game', () => {
  for (const hab of C.HABITATS) for (const length of ['short', 'standard', 'long']) for (const frequency of ['rare', 'normal', 'frequent']) for (const intensity of ['mild', 'moderate', 'severe']) {
    const spec = Object.assign(C.example(), { habitat: hab.id, length, frequency, intensity });
    assert.deepEqual(C.validate(spec), []);
    const sc = C.build(spec, COMMON);
    assert.equal(sc.steps, C.SETTINGS.length[length]);
    const run = E.simulate(sc, evenN(sc), 5);
    assert.ok(run.over);
    const g = E.createRun(sc, { mix: evenN(sc), seed: 5, game: true });
    assert.ok(sc.game.habitat.length >= 2);
    g.game.points = 99; assert.ok(E.buy(g, { kind: 'hab', id: sc.game.habitat[0].id }));
    while (!g.over) E.step(g);
  }
});

test('custom: the builder shows which traits each danger tests, without saying which variant wins', () => {
  const cov = C.coverage(C.example());
  assert.equal(cov.length, C.habById('marsh').events.length);
  const flood = cov.find(c => c.id === 'flood');
  assert.ok(flood.traits.includes('Paddle feet') && flood.traits.includes('Body size'));
  assert.ok(!cov.some(c => c.traits.includes('Glow spots')));
});

// Field Station (game mode) balance check: simulated players with different habits.
//   node family/natural-selection-lab/dev/game-balance.cjs [runs=500] [scenarioId | custom]
//   'custom' plays the example student design in every habitat, grouped by event intensity.
const E = require('./src/engine.js');
const SCENARIOS = require('./src/scenarios.js');
const N = +(process.argv[2] || 500), only = process.argv[3];
const pts = (c, tid, v) => { const row = c && c.s && c.s[tid]; return row ? E.PTS[row[v]] : 0; };

function play(sc, seed, habit, r) {
  const mix = Object.fromEntries(sc.traits.map(t => [t.id, E.evenMix(t)]));
  const run = E.createRun(sc, { mix, seed, game: true });
  while (!run.over) { habit(run, sc, r); E.step(run); }
  return E.gameScore(run);
}
// the event that will start next generation or the one after (the player can see these warnings)
const warned = run => E.cards(run, run.gen).filter(c => c.kind === 'warning').map(c => run.events.find(e => e.id === c.id && e.start > run.gen));
function bestFor(sc, cond) {
  let best = { g: 0, trait: 0, variant: 1 };
  sc.traits.forEach((t, ti) => t.variants.forEach((_, v) => { const g = pts(sc.conditions[cond], t.id, v); if (g > best.g) best = { g, trait: ti, variant: v }; }));
  return best;
}
const habits = {
  'does nothing': () => {},
  'spends at random': (run, sc, r) => {
    if (r() < 0.4) { const opts = E.gameActions(run).filter(a => a.can); const a = opts[Math.floor(r() * opts.length)], ti = Math.floor(r() * sc.traits.length);
      if (a) E.buy(run, { kind: a.kind, id: a.id, trait: ti, variant: Math.floor(r() * sc.traits[ti].variants.length) }); }
  },
  'only grows the population': run => { if (run.pop.length < run.sc.crowd) E.buy(run, { kind: 'hab', id: 'food' }); },
  'reads warnings, protects variation': (run, sc) => {
    warned(run).forEach(e => {
      if (!e) return;
      const hab = sc.game.habitat.find(h => h.when === e.cond);
      if (hab) E.buy(run, { kind: 'hab', id: hab.id });
      const b = bestFor(sc, e.cond); if (b.g > 0) E.buy(run, { kind: 'migrants', trait: b.trait, variant: b.variant });
    });
    if (run.pop.length < sc.few * 2) { E.buy(run, { kind: 'corridor' }); E.buy(run, { kind: 'hab', id: 'food' }); }
    else if (run.game.points >= 12 && run.pop.length < sc.crowd * 0.7) E.buy(run, { kind: 'hab', id: 'food' });
  }
};

const pad = (s, n) => String(s).padEnd(n);
let LIST = SCENARIOS;
if (only === 'custom') {
  const C = require('./src/custom.js'), COMMON = {};
  ['founders', 'crowd', 'few', 'crowdHarsh', 'crowdBirths', 'fewBirths', 'cap', 'mutation', 'migrantGroup', 'actions'].forEach(k => COMMON[k] = SCENARIOS[1][k]);
  // one pseudo-scenario per intensity; each game picks a habitat in turn
  LIST = ['mild', 'moderate', 'severe'].map(intensity => {
    const scs = C.HABITATS.map(h => C.build(Object.assign(C.example(), { habitat: h.id, intensity }), COMMON, 'custom-' + h.id));
    return Object.assign({}, scs[0], { title: 'Custom (example design, all habitats), ' + intensity, all: scs });
  });
}
for (const sc0 of LIST) {
  if (only && only !== 'custom' && sc0.id !== only) continue;
  const sc = sc0;
  console.log(`\n${sc.title}: game, ${E.gameSteps(sc)} ${sc.stepPlural}`);
  console.log(pad('habit', 36) + pad('survived all', 14) + pad('mean gens', 11) + pad('variation kept', 16) + 'score');
  for (const [name, habit] of Object.entries(habits)) {
    const r = E.makeRng(999); let full = 0, gens = 0, kept = 0, score = 0;
    for (let i = 0; i < N; i++) {
      const s = play(sc.all ? sc.all[i % sc.all.length] : sc, Math.floor(r() * 2 ** 31) + 1, habit, r);
      if (s.survived === s.steps) full++; gens += s.survived; kept += s.kept; score += s.points;
    }
    console.log(pad(name, 36) + pad((100 * full / N).toFixed(0) + '%', 14) + pad((gens / N).toFixed(1), 11) + pad((kept / N).toFixed(1) + ' of ' + sc.traits.reduce((a, t) => a + t.variants.length, 0), 16) + (score / N).toFixed(0));
  }
}

// Balance check for "make your own scenario": many random student designs per setting.
//   node family/natural-selection-lab/dev/custom-balance.cjs [designs=300]
const E = require('./src/engine.js');
const SC = require('./src/scenarios.js');
const C = require('./src/custom.js');
const N = +(process.argv[2] || 300);
const COMMON = (() => { const s = SC[1], o = {}; ['founders', 'crowd', 'few', 'crowdHarsh', 'crowdBirths', 'fewBirths', 'cap', 'mutation', 'migrantGroup', 'actions'].forEach(k => o[k] = s[k]); return o; })();
const r = E.makeRng(2024);
const pick = a => a[Math.floor(r() * a.length)];

function randomSpec(over) {
  const lib = C.LIBRARY.slice().sort(() => r() - 0.5), nT = 5 + Math.floor(r() * 6), traits = [], groups = new Set();
  for (const t of lib) {
    if (traits.length >= nT || groups.has(t.group)) continue;
    groups.add(t.group);
    const modes = E.modesFor(t.variants.length, t.codom), mode = pick(modes);
    const order = t.variants.map((_, i) => i).sort(() => r() - 0.5);
    traits.push({ lib: t.id, mode, order });
  }
  return Object.assign({ name: 'blob' + Math.floor(r() * 1e6), habitat: pick(C.HABITATS).id, length: pick(['short', 'standard', 'long']),
    frequency: pick(['rare', 'normal', 'frequent']), intensity: pick(['mild', 'moderate', 'severe']), traits }, over);
}
const pts = (c, tid, v) => { const row = c && c.s && c.s[tid]; return row ? E.PTS[row[v]] : 0; };
const even = sc => Object.fromEntries(sc.traits.map(t => [t.id, E.evenMix(t)]));
function randMix(sc) {
  return Object.fromEntries(sc.traits.map(t => {
    const n = t.variants.length, s = r(); let w;
    if (s < 0.3) { w = Array(n).fill(0); w[Math.floor(r() * n)] = 10; }
    else if (s < 0.6) { w = Array(n).fill(2); w[Math.floor(r() * n)] = 6; }
    else w = Array(n).fill(1);
    return [t.id, w];
  }));
}
function warnPlan(sc, seed) {
  return E.schedule(sc, seed).sort((a, b) => a.start - b.start).slice(0, sc.actions).map(e => {
    const c = sc.conditions[e.cond]; let best = { g: 0, trait: 0, variant: 0 };
    sc.traits.forEach((t, ti) => t.variants.forEach((_, v) => { const g = pts(c, t.id, v); if (g > best.g) best = { g, trait: ti, variant: v }; }));
    return { gen: Math.max(0, e.start - 1), trait: best.trait, variant: best.variant };
  });
}
const strategies = {
  'random choices': sc => ({ mix: randMix(sc) }),
  'even mix': sc => ({ mix: even(sc) }),
  'even mix + acts on warnings': (sc, seed) => ({ mix: even(sc), plan: warnPlan(sc, seed) })
};
const rows = {};
for (const intensity of ['mild', 'moderate', 'severe']) {
  for (const [name, make] of Object.entries(strategies)) {
    let full = 0, runs = 0;
    for (let i = 0; i < N; i++) {
      const spec = randomSpec({ intensity }), errs = C.validate(spec);
      if (errs.length) throw new Error(errs.join('; '));
      const sc = C.build(spec, COMMON);
      const seed = 1 + Math.floor(r() * 1e9), s = make(sc, seed);
      const run = E.simulate(sc, s.mix, seed, s.plan);
      runs++; if (run.survived === sc.steps) full++;
    }
    (rows[name] = rows[name] || {})[intensity] = (100 * full / runs).toFixed(0) + '%';
  }
}
console.log('Survived every generation (random student designs, ' + N + ' each)');
console.log('strategy'.padEnd(32) + 'mild'.padEnd(10) + 'moderate'.padEnd(10) + 'severe');
for (const [k, v] of Object.entries(rows)) console.log(k.padEnd(32) + v.mild.padEnd(10) + v.moderate.padEnd(10) + v.severe);

// Signal: in event generations, how often does some trait show a big survival gap (25+ points)?
let evGens = 0, clear = 0;
for (let i = 0; i < N; i++) {
  const sc = C.build(randomSpec({ intensity: pick(['mild', 'moderate', 'severe']) }), COMMON);
  const run = E.simulate(sc, even(sc), 1 + Math.floor(r() * 1e9));
  run.history.slice(1).forEach(h => {
    const evs = h.conds.filter(c => sc.conditions[c] && c !== 'normal' && c !== 'crowded');
    const touched = evs.some(c => Object.keys(sc.conditions[c].s).length);
    if (!touched || h.before < 20) return;
    evGens++; if (Math.max(...E.traitEffects(h).map(f => f.gap)) >= 0.25) clear++;
  });
}
console.log('\nEvent generations (20+ animals, event touches a trait) with a clear trait signal: ' + (100 * clear / evGens).toFixed(0) + '% of ' + evGens);

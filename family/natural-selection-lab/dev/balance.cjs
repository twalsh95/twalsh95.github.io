// Balance check: many simulated students per scenario.
//   node family/natural-selection-lab/dev/balance.cjs [runs=1000] [scenarioId]
const E = require('./src/engine.js');
const SCENARIOS = require('./src/scenarios.js');
const N = +(process.argv[2] || 1000);
const only = process.argv[3];

const pts = (c, tid, v) => { const row = c.s && c.s[tid]; return row ? E.PTS[row[v]] : 0; };
const pureMix = (sc, pickV) => Object.fromEntries(sc.traits.map(t => { const w = [0, 0, 0]; w[pickV(t)] = 10; return [t.id, w]; }));

const strategies = {
  'random choices': (sc, r) => ({ mix: randMix(sc, r) }),
  'random + random actions': (sc, r) => ({ mix: randMix(sc, r), plan: randPlan(sc, r) }),
  'even mix everywhere': sc => ({ mix: Object.fromEntries(sc.traits.map(t => [t.id, [1, 1, 1]])) }),
  'all medium': sc => ({ mix: pureMix(sc, () => 1) }),
  'best on average, pure': sc => ({ mix: pureMix(sc, t => argmax([0, 1, 2].map(v => pts(sc.conditions.normal, t.id, v) * sc.steps + sc.events.reduce((s, e) => s + pts(sc.conditions[e.cond], t.id, v) * e.duration, 0)))) }),
  'best in normal times, pure': sc => ({ mix: pureMix(sc, t => argmax([0, 1, 2].map(v => pts(sc.conditions.normal, t.id, v)))) }),
  'reads guide + acts on warnings': (sc, r, seed) => ({ mix: informed(sc), plan: warnPlan(sc, seed) })
};

function argmax(a) { return a.indexOf(Math.max(...a)); }
function randMix(sc, r) {
  return Object.fromEntries(sc.traits.map(t => {
    const s = r(); let w;
    if (s < 0.3) { w = [0, 0, 0]; w[Math.floor(r() * 3)] = 10; }
    else if (s < 0.6) { w = [2, 2, 2]; w[Math.floor(r() * 3)] = 6; }
    else if (s < 0.8) w = [1, 1, 1];
    else { w = [0, 1, 2].map(() => Math.floor(r() * 6)); if (!w.some(Boolean)) w = [1, 1, 1]; }
    return [t.id, w];
  }));
}
function randPlan(sc, r) {
  return Array.from({ length: Math.floor(r() * 4) }, () => ({ gen: Math.floor(r() * sc.steps), trait: Math.floor(r() * sc.traits.length), variant: Math.floor(r() * 3) }));
}
// Mixes where events disagree about a trait; leans toward the agreed variant where they agree.
function informed(sc) {
  return Object.fromEntries(sc.traits.map(t => {
    const bests = new Set();
    for (const c of Object.values(sc.conditions)) {
      const s = [0, 1, 2].map(v => pts(c, t.id, v));
      if (Math.max(...s) !== Math.min(...s)) bests.add(argmax(s));
    }
    if (bests.size === 1) { const w = [2, 2, 2]; w[[...bests][0]] = 6; return [t.id, w]; }
    return [t.id, [1, 1, 1]];
  }));
}
// At each warning, brings migrants with the variant the coming event helps most.
function warnPlan(sc, seed) {
  const evs = E.schedule(sc, seed).sort((a, b) => a.start - b.start);
  return evs.slice(0, sc.actions).map(e => {
    const c = sc.conditions[e.cond]; let best = { g: 0, trait: 0, variant: 1 };
    sc.traits.forEach((t, ti) => [0, 1, 2].forEach(v => { const g = pts(c, t.id, v); if (g > best.g) best = { g, trait: ti, variant: v }; }));
    return { gen: Math.max(0, e.start - 1), trait: best.trait, variant: best.variant };
  });
}

const pad = (s, n) => String(s).padEnd(n);
for (const sc of SCENARIOS) {
  if (only && sc.id !== only) continue;
  console.log(`\n${sc.title} (${sc.steps} ${sc.stepPlural})`);
  console.log(pad('strategy', 32) + pad('mean', 8) + pad('full', 7) + 'distribution of generations survived (0..' + sc.steps + ')');
  for (const [name, make] of Object.entries(strategies)) {
    const r = E.makeRng(12345);
    const surv = [];
    for (let i = 0; i < N; i++) {
      const seed = Math.floor(r() * 2 ** 31) + 1;
      const s = make(sc, r, seed);
      surv.push(E.simulate(sc, s.mix, seed, s.plan).survived);
    }
    const mean = surv.reduce((a, b) => a + b, 0) / N;
    const full = surv.filter(x => x === sc.steps).length / N;
    const bins = new Array(5).fill(0);
    surv.forEach(x => bins[Math.min(4, Math.floor(x / sc.steps * 4))]++);
    const bar = bins.map(b => '▁▂▃▄▅▆▇█'[Math.min(7, Math.floor(b / N * 8))]).join('');
    console.log(pad(name, 32) + pad(mean.toFixed(1), 8) + pad((100 * full).toFixed(0) + '%', 7) + bar + '  (last bar = survived all)');
  }
}

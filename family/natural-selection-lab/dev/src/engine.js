/* Natural Selection Lab: simulation engine.
   No DOM code. Deterministic: the same scenario, seed, founding mix and actions give the same run.
   Every run is a plain JSON-safe object, so it can be saved in sessionStorage. */
(function (root) {
  'use strict';

  var PTS = { '+++': 3, '++': 2, '+': 1, '0': 0, '-': -1, '--': -2, '---': -3 };
  var STEP = 12.5;          // points per symbol (+ = 12.5, ++ = 25)
  var P_MIN = 0.02, P_MAX = 0.95;

  // mulberry32: tiny seeded PRNG. State is one 32-bit integer, so it saves easily.
  function rngNext(run) {
    var a = (run.rng + 0x6D2B79F5) >>> 0;
    run.rng = a;
    var t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function makeRng(seed) { var o = { rng: seed >>> 0 }; return function () { return rngNext(o); }; }

  function shuffle(arr, rand) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1)); var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }

  /* Event schedule depends only on the seed, never on the student's choices. */
  function schedule(sc, seed) {
    var rand = makeRng((seed ^ 0x5bd1e995) >>> 0);
    return sc.events.map(function (e) {
      var lo = e.window[0], hi = e.window[1];
      var start = lo + Math.floor(rand() * (hi - lo + 1));
      return { id: e.id, cond: e.cond, start: start, end: start + e.duration - 1, warning: e.warning };
    });
  }

  function activeConds(run, gen) {
    var out = ['normal'];
    run.events.forEach(function (e) { if (gen >= e.start && gen <= e.end) out.push(e.cond); });
    return out;
  }

  /* Survival chance (0..1) for one genotype under a list of active condition ids. */
  function survivalChance(sc, genes, conds) {
    var p = sc.base;
    conds.forEach(function (cid) {
      var c = sc.conditions[cid];
      p += c.harsh || 0;
      sc.traits.forEach(function (t, ti) {
        var row = c.s && c.s[t.id];
        if (row) p += PTS[row[genes[ti]]] * STEP;
      });
    });
    return Math.min(P_MAX, Math.max(P_MIN, p / 100));
  }

  function fertility(sc, genes, conds) {
    var f = 1;
    conds.forEach(function (cid) {
      var c = sc.conditions[cid];
      sc.traits.forEach(function (t, ti) {
        var row = c.f && c.f[t.id];
        if (row) f *= row[genes[ti]];
      });
    });
    return f;
  }

  function birthsFactor(sc, conds) {
    var b = 1;
    conds.forEach(function (cid) { var c = sc.conditions[cid]; if (c.births != null) b *= c.births; });
    return b;
  }

  /* Founding counts per trait from tenths, e.g. [6,2,2] of 40 -> [24,8,8]. Exact, not random. */
  function foundingCounts(n, w) {
    var tot = w[0] + w[1] + w[2];
    var counts = w.map(function (x) { return Math.floor(n * x / tot); });
    var left = n - counts[0] - counts[1] - counts[2];
    // give leftovers to the largest shares first
    var order = [0, 1, 2].sort(function (a, b) { return (n * w[b] / tot - counts[b]) - (n * w[a] / tot - counts[a]); });
    for (var i = 0; left > 0; i = (i + 1) % 3) { if (w[order[i]] > 0) { counts[order[i]]++; left--; } }
    return counts;
  }

  function freqs(sc, pop) {
    return sc.traits.map(function (t, ti) {
      var c = [0, 0, 0];
      pop.forEach(function (ind) { c[ind.g[ti]]++; });
      return c;
    });
  }

  function snapshot(run, extra) {
    var h = { gen: run.gen, n: run.pop.length, counts: freqs(run.sc, run.pop), conds: activeConds(run, run.gen) };
    for (var k in extra) h[k] = extra[k];
    return h;
  }

  /* Create a run. mix: { traitId: [tenths, tenths, tenths] }. */
  function createRun(sc, opts) {
    var seed = (opts.seed >>> 0) || 1;
    var run = {
      scenarioId: sc.id, seed: seed, mix: opts.mix, budget: opts.budget == null ? sc.actions : opts.budget,
      control: !!opts.control, rng: (seed ^ 0x9e3779b9) >>> 0, gen: 0, nextId: 1,
      events: schedule(sc, seed), pop: [], history: [], actions: [], over: false, extinct: false, survived: 0
    };
    Object.defineProperty(run, 'sc', { value: sc, enumerable: false, writable: true });
    var n = sc.founders;
    var rand = function () { return rngNext(run); };
    var cols = sc.traits.map(function (t) {
      var w = opts.mix[t.id] || [1, 1, 1];
      var counts = foundingCounts(n, w), list = [];
      counts.forEach(function (c, v) { for (var k = 0; k < c; k++) list.push(v); });
      return shuffle(list, rand);
    });
    for (var i = 0; i < n; i++) {
      run.pop.push({ id: run.nextId++, g: cols.map(function (l) { return l[i]; }), age: 0, born: 0 });
    }
    run.history.push(snapshot(run, { survivors: null, births: 0, migrants: 0 }));
    return run;
  }

  /* Re-attach the scenario after loading a saved run. */
  function attach(run, sc) { Object.defineProperty(run, 'sc', { value: sc, enumerable: false, writable: true }); return run; }

  function canAct(run) { return !run.over && !run.control && run.actions.length < run.budget; }

  /* Gene flow: add migrants who all carry one chosen variant. Other traits are random. */
  function addMigrants(run, traitIndex, variant) {
    if (!canAct(run)) return false;
    var sc = run.sc, n = sc.migrantGroup;
    for (var k = 0; k < n; k++) {
      var g = sc.traits.map(function (t, ti) { return ti === traitIndex ? variant : Math.floor(rngNext(run) * 3); });
      run.pop.push({ id: run.nextId++, g: g, age: 0, born: run.gen, migrant: true });
    }
    run.actions.push({ gen: run.gen, trait: traitIndex, variant: variant, n: n });
    var last = run.history[run.history.length - 1];
    last.migrants = (last.migrants || 0) + n;
    last.n = run.pop.length; last.counts = freqs(sc, run.pop);
    return true;
  }

  /* Advance one generation. Returns the new history entry. */
  function step(run) {
    if (run.over) return null;
    var sc = run.sc, rand = function () { return rngNext(run); };
    run.gen += 1;
    var conds = activeConds(run, run.gen);
    var before = run.pop.length;
    var surv = run.pop.filter(function (ind) { return rand() < survivalChance(sc, ind.g, conds); });

    if (surv.length < 2) {
      run.pop = surv;
      run.over = true; run.extinct = true; run.survived = run.gen - 1;
      var h = snapshot(run, { before: before, survivors: surv.length, births: 0, migrants: 0, extinct: true });
      run.history.push(h);
      return h;
    }

    var births = sc.brood * birthsFactor(sc, conds);
    var parents = shuffle(surv.slice(), rand);
    var kids = [];
    for (var i = 0; i + 1 < parents.length; i += 2) {
      var a = parents[i], b = parents[i + 1];
      var exp = births * (fertility(sc, a.g, conds) + fertility(sc, b.g, conds)) / 2;
      var k = Math.floor(exp); if (rand() < exp - k) k++;
      for (var j = 0; j < k; j++) {
        var g = a.g.map(function (x, ti) {
          var v = rand() < 0.5 ? x : b.g[ti];
          if (rand() < sc.mutation) v = v === 1 ? (rand() < 0.5 ? 0 : 2) : 1; // shift to a neighbor
          return v;
        });
        kids.push({ id: 0, g: g, age: 0, born: run.gen, mom: a.id, dad: b.id });
      }
    }
    var adults = [];
    surv.forEach(function (ind) {
      ind.age += 1;
      if (ind.age < sc.maxAge) adults.push(ind);
    });
    shuffle(kids, rand);
    var room = Math.max(0, sc.K - adults.length);
    var kept = kids.slice(0, room);
    kept.forEach(function (kid) { kid.id = run.nextId++; });
    run.pop = adults.slice(0, sc.K).concat(kept);
    if (run.gen >= sc.steps) { run.over = true; run.survived = sc.steps; }
    var h2 = snapshot(run, { before: before, survivors: surv.length, births: kids.length, crowded: kids.length - kept.length, migrants: 0 });
    run.history.push(h2);
    return h2;
  }

  /* Event cards to show after generation `gen` (before stepping to gen+1). */
  function cards(run, gen) {
    var sc = run.sc, out = [];
    run.events.forEach(function (e) {
      var def = sc.events.filter(function (d) { return d.id === e.id; })[0];
      var untilStart = e.start - gen; // generations until the event's first generation
      if (untilStart >= 1 && untilStart <= e.warning) out.push({ kind: 'warning', id: e.id, inGens: untilStart, title: def.title, text: def.warn });
      if (gen >= e.start && gen <= e.end) out.push({ kind: 'now', id: e.id, title: def.title, text: def.now });
      if (def.endText && gen === e.end + 1) out.push({ kind: 'ended', id: e.id, title: def.endTitle || def.title, text: def.endText });
    });
    return out;
  }

  function freqPct(h, ti) {
    var c = h.counts[ti], n = c[0] + c[1] + c[2];
    return n ? c.map(function (x) { return x / n; }) : [0, 0, 0];
  }

  /* Post-mortem analysis. */
  function analyze(run) {
    var sc = run.sc, H = run.history;
    var hits = run.events.filter(function (e) { return e.start <= run.gen; }).map(function (e) {
      var pre = H[Math.max(0, e.start - 1)];
      var last = H[Math.min(H.length - 1, e.end)];
      var low = pre.n;
      for (var g = e.start; g <= Math.min(e.end, H.length - 1); g++) {
        if (H[g].survivors != null) low = Math.min(low, H[g].survivors);
      }
      var shifts = sc.traits.map(function (t, ti) {
        var a = freqPct(pre, ti), b = freqPct(last, ti);
        var best = 0, bv = 0;
        for (var v = 0; v < 3; v++) { if (Math.abs(b[v] - a[v]) > Math.abs(best)) { best = b[v] - a[v]; bv = v; } }
        return { trait: ti, variant: bv, change: best, from: a[bv], to: b[bv] };
      }).sort(function (x, y) { return Math.abs(y.change) - Math.abs(x.change); });
      return { id: e.id, start: e.start, end: e.end, before: pre.n, lowest: low, drop: pre.n ? 1 - low / pre.n : 0, shifts: shifts };
    });
    var worst = hits.slice().sort(function (a, b) { return b.drop - a.drop; })[0] || null;
    var first = H[0], end = H[H.length - 1];
    var traitChanges = sc.traits.map(function (t, ti) { return { trait: ti, start: freqPct(first, ti), end: freqPct(end, ti) }; });
    return { hits: hits, worst: worst, traitChanges: traitChanges, survived: run.over ? run.survived : run.gen, steps: sc.steps };
  }

  /* Run a whole simulation with no UI (used by tests and the balance script). */
  function simulate(sc, mix, seed, plan) {
    var run = createRun(sc, { mix: mix, seed: seed, budget: plan ? plan.length : 0 });
    while (!run.over) {
      (plan || []).forEach(function (p) { if (p.gen === run.gen) addMigrants(run, p.trait, p.variant); });
      step(run);
    }
    return run;
  }

  var api = {
    PTS: PTS, STEP: STEP, P_MIN: P_MIN, P_MAX: P_MAX, makeRng: makeRng, schedule: schedule, activeConds: activeConds,
    survivalChance: survivalChance, foundingCounts: foundingCounts, createRun: createRun, attach: attach,
    canAct: canAct, addMigrants: addMigrants, step: step, cards: cards, freqPct: freqPct, analyze: analyze, simulate: simulate
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.NSEngine = api;
})(this);

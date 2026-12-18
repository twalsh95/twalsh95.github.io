/* Natural Selection Lab: simulation engine.
   No DOM code. Deterministic: the same scenario, seed, founding mix and actions give the same run.
   Every run is a plain JSON-safe object, so it can be saved in sessionStorage.

   Population size is not capped. Instead, thresholds change conditions:
     fewer than sc.few individuals      -> "Too few": harder to find mates, fewer babies
     more than sc.crowd                 -> "Crowded": fewer babies per pair, survival drops a little,
                                           and the scenario's crowding effects hurt some variants more
     more than 1.5 x sc.crowd           -> "Overcrowded": all of that, stronger
   sc.cap is only a safety limit so a browser can never be flooded; tuning keeps runs far below it.

   Game mode ("Field Station") uses the same rules, plus run.game: research points earned each
   generation and spent on actions that change the habitat or who is in the population.
   No action ever changes an individual's traits. */
(function (root) {
  'use strict';

  var PTS = { '+++': 3, '++': 2, '+': 1, '0': 0, '-': -1, '--': -2, '---': -3 };
  var STEP = 12.5;          // points per symbol (+ = 12.5, ++ = 25)
  var P_MIN = 0.02, P_MAX = 0.95;
  var DENSITY = { few: 'few', ok: 'ok', crowded: 'crowded', over: 'over' };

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

  /* Game runs are longer, and the scenario's events come round again (new timings from the seed). */
  var GAME = { start: 6, earn: { ok: 3, crowded: 1, over: 0, few: 1 }, corridorGens: 5, corridorPer: 2, captiveMax: 8,
    cost: { migrants: 3, corridor: 5, captive: 4 } };
  function gameSteps(sc) { return Math.round(sc.steps * 1.5); }
  function gameSchedule(sc, seed) {
    var n = gameSteps(sc);
    var again = schedule(sc, (seed + 7919) >>> 0).map(function (e) {
      return { id: e.id, cond: e.cond, start: e.start + sc.steps, end: e.end + sc.steps, warning: e.warning, round: 2 };
    }).filter(function (e) { return e.end <= n; });
    return schedule(sc, seed).concat(again);
  }
  function habDef(sc, id) { var l = (sc.game && sc.game.habitat) || []; for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i]; return null; }

  /* Scheduled conditions (normal + events) for a generation. Density is added in step(). */
  function activeConds(run, gen) {
    var out = ['normal'];
    run.events.forEach(function (e) { if (gen >= e.start && gen <= e.end) out.push(e.cond); });
    return out;
  }

  function density(sc, n) {
    if (n < sc.few) return DENSITY.few;
    if (n > sc.crowd * 1.5) return DENSITY.over;
    if (n > sc.crowd) return DENSITY.crowded;
    return DENSITY.ok;
  }
  function densityConds(sc, n) {
    var d = density(sc, n);
    return d === 'few' ? ['few'] : d === 'crowded' ? ['crowded'] : d === 'over' ? ['crowded*2'] : [];
  }

  /* A condition id may carry a strength, e.g. 'crowded*2'. Returns { c, w, harsh, births }. */
  function cond(sc, cid) {
    var parts = cid.split('*'), id = parts[0], w = parts[1] ? +parts[1] : 1;
    if (id === 'few') return { c: { name: 'Too few' }, w: 1, harsh: 0, births: sc.fewBirths };
    if (id.slice(0, 4) === 'hab:') { var d = habDef(sc, id.slice(4)); return { c: d, w: 1, harsh: d.harsh || 0, births: d.births == null ? 1 : d.births }; }
    var c = sc.conditions[id];
    if (id === 'crowded') return { c: c, w: w, harsh: sc.crowdHarsh[w - 1], births: sc.crowdBirths[w - 1] };
    return { c: c, w: w, harsh: c.harsh || 0, births: c.births == null ? 1 : c.births };
  }

  /* Survival chance (0..1) for one genotype under a list of active condition ids. */
  function survivalChance(sc, genes, conds) {
    var p = sc.base;
    conds.forEach(function (cid) {
      var k = cond(sc, cid);
      p += k.harsh;
      sc.traits.forEach(function (t, ti) {
        var row = k.c.s && k.c.s[t.id];
        if (row) p += PTS[row[genes[ti]]] * STEP * k.w;
      });
    });
    return Math.min(P_MAX, Math.max(P_MIN, p / 100));
  }

  function fertility(sc, genes, conds) {
    var f = 1;
    conds.forEach(function (cid) {
      var c = cond(sc, cid).c;
      sc.traits.forEach(function (t, ti) {
        var row = c.f && c.f[t.id];
        if (row) f *= row[genes[ti]];
      });
    });
    return f;
  }

  function birthsFactor(sc, conds) {
    var b = 1;
    conds.forEach(function (cid) { b *= cond(sc, cid).births; });
    return b;
  }

  /* Traits have 3 to 5 variants (the built-in scenarios all use 3). */
  function nv(t) { return t.variants.length; }
  function zeros(t) { var a = []; for (var i = 0; i < nv(t); i++) a.push(0); return a; }
  function evenMix(t) { return zeros(t).map(function () { return 1; }); }

  /* ---------- genetics ----------
     Every individual carries two alleles per trait (one from each parent). Its variant (phenotype) comes from the pair.
     t.inherit = { mode, order }:
       'series'     complete dominance: one allele per variant; the animal shows the most dominant allele it carries.
                    order lists variant indexes from most dominant to most recessive.
       'incomplete' neither allele dominant; one of each gives a blend. 3 variants: 2 alleles. 5 variants: 3 alleles (additive).
       'codominant' both alleles show. 3 variants: 2 alleles, the middle variant is "both".
                    4 variants: like blood types: allele 0 recessive (variant 0); alleles 1 and 2 codominant (variant 3 = both).
     Alleles are numbered; allele x is homozygous-shown as variant home[x]. */
  var GCACHE = typeof WeakMap === 'function' ? new WeakMap() : null;
  function defaultInherit(t) { var n = nv(t); return n === 3 || n === 5 ? { mode: 'incomplete' } : { mode: 'series' }; }
  function makeGenetics(n, inh) {
    var mode = inh && inh.mode || (n === 3 || n === 5 ? 'incomplete' : 'series'), k, home, table = [];
    var i, j;
    if (mode === 'series') {
      var order = inh && inh.order && inh.order.length === n ? inh.order.slice() : Array.from({ length: n }, function (_, x) { return x; });
      k = n; home = Array.from({ length: n }, function (_, x) { return x; });
      for (i = 0; i < k; i++) { table.push([]); for (j = 0; j < k; j++) table[i].push(order.indexOf(i) <= order.indexOf(j) ? i : j); }
      return { mode: mode, k: k, home: home, table: table, order: order, n: n };
    }
    if ((mode === 'incomplete' || mode === 'codominant') && n === 3) {
      k = 2; home = [0, 2]; table = [[0, 1], [1, 2]];
    } else if (mode === 'incomplete' && n === 5) {
      k = 3; home = [0, 2, 4];
      for (i = 0; i < k; i++) { table.push([]); for (j = 0; j < k; j++) table[i].push(i + j); }
    } else if (mode === 'codominant' && n === 4) {
      k = 3; home = [0, 1, 2]; table = [[0, 1, 2], [1, 1, 3], [2, 3, 2]];
    } else return makeGenetics(n, { mode: 'series' });
    return { mode: mode, k: k, home: home, table: table, n: n };
  }
  function genetics(t) {
    var g = GCACHE && GCACHE.get(t);
    if (g) return g;
    g = makeGenetics(nv(t), t.inherit || defaultInherit(t));
    // genotypes (allele pairs, low index first) that show each variant
    g.genos = Array.from({ length: g.n }, function () { return []; });
    for (var x = 0; x < g.k; x++) for (var y = x; y < g.k; y++) g.genos[g.table[x][y]].push([x, y]);
    if (GCACHE) GCACHE.set(t, g);
    return g;
  }
  /* Which inheritance patterns fit a trait with n variants. */
  function modesFor(n, canCodom) {
    var m = ['series'];
    if (n === 3 || n === 5) m.push('incomplete');
    if (canCodom && (n === 3 || n === 4)) m.push('codominant');
    return m;
  }
  function pheno(t, pair) { return genetics(t).table[pair[0]][pair[1]]; }
  /* A random genotype that shows variant v. */
  function genoFor(t, v, rand) { var gs = genetics(t).genos[v]; return gs[Math.floor(rand() * gs.length)].slice(); }
  function makeInd(sc, run, pairs, extra) {
    var ind = { id: run.nextId++, a: pairs, g: sc.traits.map(function (t, ti) { return pheno(t, pairs[ti]); }), age: 0, born: run.gen };
    for (var k in extra) ind[k] = extra[k];
    return ind;
  }
  function alleleTally(sc, list) {
    return sc.traits.map(function (t, ti) {
      var c = []; for (var i = 0; i < genetics(t).k; i++) c.push(0);
      list.forEach(function (ind) { if (ind.a) { c[ind.a[ti][0]]++; c[ind.a[ti][1]]++; } });
      return c;
    });
  }
  /* Allele names for a scenario: dominant = capital letter, recessive = small letter; middle alleles in a dominance
     series and blending/codominant alleles get a superscript from their variant's name (like Cᵐ, Bˢ). */
  var SUPS = { a: 'ᵃ', b: 'ᵇ', c: 'ᶜ', d: 'ᵈ', e: 'ᵉ', f: 'ᶠ', g: 'ᵍ', h: 'ʰ', i: 'ⁱ', j: 'ʲ', k: 'ᵏ', l: 'ˡ', m: 'ᵐ', n: 'ⁿ', o: 'ᵒ', p: 'ᵖ', r: 'ʳ', s: 'ˢ', t: 'ᵗ', u: 'ᵘ', v: 'ᵛ', w: 'ʷ', x: 'ˣ', y: 'ʸ', z: 'ᶻ', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵' };
  function supText(str) { return str.toLowerCase().split('').map(function (c) { return SUPS[c] || c; }).join(''); }
  function tagsFor(t, idxs) {
    var words = idxs.map(function (v) { return (t.variants[v] || '').toLowerCase().replace(/[^a-z]/g, '') || 'x' + v; });
    var tags = words.map(function (w) { return w.charAt(0); });
    if (tags.every(function (x, i) { return tags.indexOf(x) === i; })) return tags;
    return idxs.map(function (v, i) { return String(i + 1); });   // first letters clash: number them instead
  }
  function alleleNames(sc) {
    var used = {};
    return sc.traits.map(function (t) {
      var initials = t.name.split(/[^A-Za-z]+/).filter(Boolean).map(function (w) { return w.charAt(0); }).reverse().join('');
      var cands = ((t.sym || '') + t.name.charAt(0) + initials + t.name + 'ABCDEFGHJKMNPRSTUWXYZ').toUpperCase().replace(/[^A-Z]/g, '').split('');
      var L = cands.filter(function (c) { return !used[c] && c !== 'O' && c !== 'I' && c !== 'Q' && c !== 'V'; })[0] || 'G';
      used[L] = true;
      var l = L.toLowerCase(), g = genetics(t), names = [];
      if (g.mode === 'series') {
        var mid = g.order.slice(1, -1), tags = tagsFor(t, mid);
        for (var x = 0; x < g.k; x++) {
          var r = g.order.indexOf(x);
          names.push(r === 0 ? L : r === g.k - 1 ? l : l + supText(tags[mid.indexOf(x)]));
        }
      } else {
        // blending and codominant alleles: a capital letter from each variant's name (like RR, RW, WW for red/white flowers);
        // in the blood-type pattern, the recessive allele gets a small letter
        var caps = tagsFor(t, g.home).map(function (x) { return x.toUpperCase(); });
        if (caps.some(function (x) { return /\d/.test(x); })) names = g.home.map(function (v, i) { return L + supText(String(i + 1)); });   // first letters clash
        else names = caps;
        if (g.mode === 'codominant' && g.n === 4 && !/\d/.test(caps.join(''))) names[0] = caps[0].toLowerCase();
      }
      return { letter: L, names: names };
    });
  }
  /* A genotype as text, dominant allele first: 'Cc', 'BˢBˡ'. */
  function genoText(t, an, pair) {
    var g = genetics(t), p = pair.slice();
    if (g.mode === 'series') p.sort(function (x, y) { return g.order.indexOf(x) - g.order.indexOf(y); });
    else if (g.mode === 'codominant' && g.n === 4) p.sort(function (x, y) { return (x === 0) - (y === 0) || x - y; });
    return an.names[p[0]] + an.names[p[1]];
  }
  function alleleFreq(h, ti) {
    var c = h.ac && h.ac[ti]; if (!c) return null;
    var n = c.reduce(function (a, b) { return a + b; }, 0);
    return c.map(function (x) { return n ? x / n : 0; });
  }

  /* Founding counts per trait from tenths, e.g. [6,2,2] of 40 -> [24,8,8]. Exact, not random. */
  function foundingCounts(n, w) {
    var tot = w.reduce(function (a, b) { return a + b; }, 0);
    var counts = w.map(function (x) { return Math.floor(n * x / tot); });
    var left = n - counts.reduce(function (a, b) { return a + b; }, 0);
    var order = w.map(function (x, i) { return i; }).sort(function (a, b) { return (n * w[b] / tot - counts[b]) - (n * w[a] / tot - counts[a]); });
    for (var i = 0; left > 0; i = (i + 1) % w.length) { if (w[order[i]] > 0) { counts[order[i]]++; left--; } }
    return counts;
  }

  function tally(sc, list) {
    return sc.traits.map(function (t, ti) {
      var c = zeros(t);
      list.forEach(function (ind) { c[ind.g[ti]]++; });
      return c;
    });
  }

  /* Create a run. mix: { traitId: [tenths, tenths, tenths] }. */
  function createRun(sc, opts) {
    var seed = (opts.seed >>> 0) || 1;
    var run = {
      scenarioId: sc.id, seed: seed, mix: opts.mix, budget: opts.budget == null ? sc.actions : opts.budget,
      control: !!opts.control, rng: (seed ^ 0x9e3779b9) >>> 0, gen: 0, nextId: 1,
      steps: opts.game ? gameSteps(sc) : sc.steps,
      events: opts.game ? gameSchedule(sc, seed) : schedule(sc, seed), pop: [], history: [], actions: [], over: false, extinct: false, survived: 0
    };
    if (opts.game) { run.game = { points: GAME.start, hab: {}, corridor: 0, captive: null }; run.control = false; run.budget = 0; }
    attach(run, sc);
    var n = sc.founders;
    var rand = function () { return rngNext(run); };
    var cols = sc.traits.map(function (t) {
      var w = opts.mix[t.id] && opts.mix[t.id].length === nv(t) ? opts.mix[t.id] : evenMix(t);
      var counts = foundingCounts(n, w), list = [];
      counts.forEach(function (c, v) { for (var k = 0; k < c; k++) list.push(v); });
      // each founder gets a genotype that shows its variant (dominant variants may hide a recessive allele)
      return shuffle(list, rand).map(function (v) { return genoFor(t, v, rand); });
    });
    for (var i = 0; i < n; i++) run.pop.push(makeInd(sc, run, cols.map(function (l) { return l[i]; })));
    run.history.push({ gen: 0, n: n, counts: tally(sc, run.pop), ac: alleleTally(sc, run.pop), conds: ['normal'], density: density(sc, n), migrants: 0 });
    return run;
  }

  /* Re-attach the scenario after loading a saved run. */
  function attach(run, sc) { Object.defineProperty(run, 'sc', { value: sc, enumerable: false, writable: true, configurable: true }); return run; }

  function canAct(run) { return !run.over && !run.game && !run.control && run.actions.length < run.budget; }

  /* n migrants; all carry `variant` for trait `traitIndex` (or nothing fixed if traitIndex is null). */
  function pushMigrants(run, n, traitIndex, variant) {
    var sc = run.sc;
    for (var k = 0; k < n; k++) {
      var rand = function () { return rngNext(run); };
      var pairs = sc.traits.map(function (t, ti) {
        if (ti === traitIndex) return genoFor(t, variant, rand);
        var k = genetics(t).k, x = Math.floor(rand() * k), y = Math.floor(rand() * k);
        return x <= y ? [x, y] : [y, x];
      });
      run.pop.push(makeInd(sc, run, pairs, { migrant: true }));
    }
  }
  function refreshLast(run, migrants) {
    var sc = run.sc, last = run.history[run.history.length - 1];
    last.migrants = (last.migrants || 0) + migrants;
    last.n = run.pop.length; last.counts = tally(sc, run.pop); last.ac = alleleTally(sc, run.pop); last.density = density(sc, run.pop.length);
  }

  /* Gene flow: add migrants who all carry one chosen variant. Other traits are random. */
  function addMigrants(run, traitIndex, variant) {
    if (!canAct(run)) return false;
    var n = run.sc.migrantGroup;
    pushMigrants(run, n, traitIndex, variant);
    run.actions.push({ gen: run.gen, trait: traitIndex, variant: variant, n: n });
    refreshLast(run, n);
    return true;
  }

  /* ---------- game actions ---------- */
  /* Every action the game offers right now, with its cost and whether it can be bought. */
  function gameActions(run) {
    var sc = run.sc, G = run.game, out = [];
    if (!G) return out;
    var ok = function (cost) { return !run.over && G.points >= cost; };
    ((sc.game && sc.game.habitat) || []).forEach(function (d) {
      var until = G.hab[d.id] || 0;
      out.push({ kind: 'hab', id: d.id, name: d.name, cost: d.cost, text: d.text, side: d.side, gens: d.gens, when: d.when,
        activeUntil: until > run.gen ? until : 0, can: ok(d.cost) });
    });
    out.push({ kind: 'migrants', id: 'migrants', name: 'Bring in migrants', cost: GAME.cost.migrants, n: sc.migrantGroup, can: ok(GAME.cost.migrants) });
    out.push({ kind: 'corridor', id: 'corridor', name: 'Open a wildlife corridor', cost: GAME.cost.corridor, gens: GAME.corridorGens, per: GAME.corridorPer,
      activeUntil: G.corridor > run.gen ? G.corridor : 0, can: ok(GAME.cost.corridor) && G.corridor <= run.gen });
    out.push({ kind: 'captive', id: 'captive', name: 'Captive breeding', cost: GAME.cost.captive, max: GAME.captiveMax,
      can: ok(GAME.cost.captive) && !G.captive });
    return out;
  }

  /* Buy one action. a: { kind, id?, trait?, variant? }. Returns true if it was bought. */
  function buy(run, a) {
    var G = run.game; if (!G || run.over) return false;
    var opt = gameActions(run).filter(function (x) { return x.kind === a.kind && (a.kind !== 'hab' || x.id === a.id); })[0];
    if (!opt || !opt.can) return false;
    if ((a.kind === 'migrants' || a.kind === 'captive') && !(a.trait >= 0 && a.trait < run.sc.traits.length && a.variant >= 0 && a.variant < nv(run.sc.traits[a.trait]))) return false;
    G.points -= opt.cost;
    var rec = { gen: run.gen, kind: a.kind, cost: opt.cost };
    if (a.kind === 'hab') {
      // starts next generation; buying again while active extends it
      G.hab[a.id] = Math.max(G.hab[a.id] || 0, run.gen) + opt.gens; rec.id = a.id; rec.until = G.hab[a.id];
    } else if (a.kind === 'migrants') {
      pushMigrants(run, run.sc.migrantGroup, a.trait, a.variant); refreshLast(run, run.sc.migrantGroup);
      rec.trait = a.trait; rec.variant = a.variant; rec.n = run.sc.migrantGroup;
    } else if (a.kind === 'corridor') {
      G.corridor = run.gen + GAME.corridorGens; rec.until = G.corridor;
    } else if (a.kind === 'captive') {
      G.captive = { trait: a.trait, variant: a.variant }; rec.trait = a.trait; rec.variant = a.variant;
    }
    run.actions.push(rec);
    return true;
  }

  /* Score for a game: generations survived, and how much variation is left (variants at 5% or more). */
  function gameScore(run) {
    var last = run.history[run.history.length - 1], kept = 0, total = run.sc.traits.reduce(function (a, t) { return a + nv(t); }, 0);
    if (!run.extinct) run.sc.traits.forEach(function (t, ti) { freqPct(last, ti).forEach(function (f) { if (f >= 0.05) kept++; }); });
    return { survived: run.over ? run.survived : run.gen, steps: run.steps, kept: kept, total: total,
      points: (run.over ? run.survived : run.gen) * 10 + kept * 5 };
  }

  /* Advance one generation. Returns the new history entry, which records for every trait
     how many of each variant were alive before (bf), survived (sv), and were born (bc). */
  function step(run) {
    if (run.over) return null;
    var sc = run.sc, rand = function () { return rngNext(run); };
    run.gen += 1;
    var G = run.game, arrived = 0;
    if (G && G.corridor >= run.gen) { pushMigrants(run, GAME.corridorPer, null, 0); arrived = GAME.corridorPer; }
    var before = run.pop.length;
    var conds = activeConds(run, run.gen).concat(densityConds(sc, before));
    if (G) Object.keys(G.hab).forEach(function (id) {
      var d = habDef(sc, id);
      if (d && G.hab[id] >= run.gen && (!d.when || conds.indexOf(d.when) >= 0)) conds.push('hab:' + id);
    });
    // captive breeding: up to captiveMax individuals with the chosen variant are kept safe and breed only with each other
    var captive = [];
    if (G && G.captive) {
      var ct = G.captive.trait, cv = G.captive.variant;
      captive = shuffle(run.pop.filter(function (ind) { return ind.g[ct] === cv; }), rand).slice(0, GAME.captiveMax);
      captive.forEach(function (ind) { ind.captive = true; });
    }
    var bf = tally(sc, run.pop);
    var surv = run.pop.filter(function (ind) { return ind.captive || rand() < survivalChance(sc, ind.g, conds); });
    var sv = tally(sc, surv);
    var base = { gen: run.gen, before: before, conds: conds, density: density(sc, before), bf: bf, sv: sv, survivors: surv.length, migrants: arrived };
    if (G) { base.captive = captive.length; G.captive = null; }

    if (surv.length < 2) {
      surv.forEach(function (ind) { delete ind.captive; });
      run.pop = surv;
      run.over = true; run.extinct = true; run.survived = run.gen - 1;
      base.n = surv.length; base.counts = sv; base.ac = alleleTally(sc, surv); base.births = 0; base.bc = sc.traits.map(zeros);
      base.oldAge = 0; base.extinct = true;
      run.history.push(base);
      return base;
    }

    var births = sc.brood * birthsFactor(sc, conds);
    // captive animals pair only with each other; everyone else pairs at random
    var cap = shuffle(surv.filter(function (x) { return x.captive; }), rand);
    var wild = shuffle(surv.filter(function (x) { return !x.captive; }), rand);
    if (cap.length % 2) { wild.push(cap.pop()); }
    var parents = cap.concat(wild);
    surv.forEach(function (ind) { delete ind.captive; });
    var kids = [];
    for (var i = 0; i + 1 < parents.length; i += 2) {
      var a = parents[i], b = parents[i + 1];
      var exp = births * (fertility(sc, a.g, conds) + fertility(sc, b.g, conds)) / 2;
      var k = Math.floor(exp); if (rand() < exp - k) k++;
      for (var j = 0; j < k; j++) {
        // one allele from each parent, chosen at random (Mendel's law of segregation)
        var pairs = sc.traits.map(function (t, ti) {
          var top = genetics(t).k - 1;
          var p = [a.a[ti][rand() < 0.5 ? 0 : 1], b.a[ti][rand() < 0.5 ? 0 : 1]].map(function (x) {
            if (rand() < sc.mutation / 2) x = x === 0 ? 1 : x === top ? top - 1 : (rand() < 0.5 ? x - 1 : x + 1); // rare mutation to a neighboring allele
            return x;
          });
          return p[0] <= p[1] ? p : [p[1], p[0]];
        });
        kids.push({ id: 0, a: pairs, g: sc.traits.map(function (t, ti) { return pheno(t, pairs[ti]); }), age: 0, born: run.gen, mom: a.id, dad: b.id });
      }
    }
    var adults = [], oldAge = 0;
    surv.forEach(function (ind) {
      ind.age += 1;
      if (ind.age < sc.maxAge) adults.push(ind); else oldAge++;
    });
    if (adults.length + kids.length > sc.cap) { shuffle(kids, rand); kids = kids.slice(0, Math.max(0, sc.cap - adults.length)); }
    kids.forEach(function (kid) { kid.id = run.nextId++; });
    run.pop = adults.concat(kids);
    var steps = run.steps || sc.steps;
    if (run.gen >= steps) { run.over = true; run.survived = steps; }
    base.n = run.pop.length; base.counts = tally(sc, run.pop); base.ac = alleleTally(sc, run.pop); base.births = kids.length; base.bc = tally(sc, kids); base.oldAge = oldAge;
    if (G) { base.earned = GAME.earn[density(sc, run.pop.length)]; G.points += base.earned; }
    run.history.push(base);
    return base;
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
    var c = h.counts[ti], n = c.reduce(function (a, b) { return a + b; }, 0);
    return n ? c.map(function (x) { return x / n; }) : c.map(function () { return 0; });
  }

  /* For one generation: survival rate of each variant of each trait, and how big the gap was.
     Variants with fewer than `minN` individuals before are left out (too few to compare fairly). */
  function traitEffects(h, minN) {
    if (!h.bf) return [];
    minN = minN || 3;
    return h.bf.map(function (bfr, ti) {
      var rates = bfr.map(function (n, v) { return n >= minN ? h.sv[ti][v] / n : null; });
      var known = rates.filter(function (r) { return r != null; });
      var best = null, worst = null;
      rates.forEach(function (r, v) {
        if (r == null) return;
        if (best == null || r > rates[best]) best = v;
        if (worst == null || r < rates[worst]) worst = v;
      });
      return { trait: ti, rates: rates, gap: known.length > 1 ? rates[best] - rates[worst] : 0, best: best, worst: worst };
    });
  }

  /* Post-mortem analysis. */
  function analyze(run) {
    var sc = run.sc, H = run.history;
    var hits = run.events.filter(function (e) { return e.start <= run.gen; }).map(function (e) {
      var pre = H[Math.max(0, e.start - 1)];
      var last = H[Math.min(H.length - 1, e.end)];
      var low = pre.n, lowRate = 1;
      for (var g = e.start; g <= Math.min(e.end, H.length - 1); g++) {
        if (H[g].survivors != null) { low = Math.min(low, H[g].survivors); lowRate = Math.min(lowRate, H[g].before ? H[g].survivors / H[g].before : 1); }
      }
      var shifts = sc.traits.map(function (t, ti) {
        var a = freqPct(pre, ti), b = freqPct(last, ti);
        var best = 0, bv = 0;
        for (var v = 0; v < a.length; v++) { if (Math.abs(b[v] - a[v]) > Math.abs(best)) { best = b[v] - a[v]; bv = v; } }
        return { trait: ti, variant: bv, change: best, from: a[bv], to: b[bv], neutral: t.type === 'looks' };
      }).sort(function (x, y) { return (x.neutral - y.neutral) || Math.abs(y.change) - Math.abs(x.change); }); // chance-only traits last
      return { id: e.id, start: e.start, end: e.end, before: pre.n, lowest: low, survivalRate: lowRate, drop: 1 - lowRate, shifts: shifts };
    });
    var worst = hits.slice().sort(function (a, b) { return b.drop - a.drop; })[0] || null;
    var first = H[0], end = H[H.length - 1];
    var traitChanges = sc.traits.map(function (t, ti) { return { trait: ti, start: freqPct(first, ti), end: freqPct(end, ti) }; });
    return { hits: hits, worst: worst, traitChanges: traitChanges, survived: run.over ? run.survived : run.gen, steps: run.steps || sc.steps };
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
    density: density, densityConds: densityConds, cond: cond,
    survivalChance: survivalChance, foundingCounts: foundingCounts, nv: nv, evenMix: evenMix,
    genetics: genetics, makeGenetics: makeGenetics, alleleNames: alleleNames, genoText: genoText, modesFor: modesFor, pheno: pheno, alleleFreq: alleleFreq, createRun: createRun, attach: attach,
    canAct: canAct, addMigrants: addMigrants, step: step, GAME: GAME, gameSteps: gameSteps, gameActions: gameActions, buy: buy, gameScore: gameScore, cards: cards, freqPct: freqPct, traitEffects: traitEffects,
    analyze: analyze, simulate: simulate
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.NSEngine = api;
})(this);

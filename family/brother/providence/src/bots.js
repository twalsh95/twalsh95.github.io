// Bot players. One solid skill level. Bots only use public information,
// plus their own hand. Each call returns one action for the engine.
import {
  RES, pips, handSize, hasAll, cost, count, LIMITS, publicVP, legalTenements, legalSidewalks,
  canPlayFavor, tradeRate, ownersOnHex, stealTargets, legalHitSpaces, protectionOf,
  buildingsOf, waitingOn, canSidewalkAt, hexProtection, hexHit, WIN_VP, emptyHand,
} from './engine.js';

export const BOT_NAMES = ['Sally Two-Tone', 'Johnny Cannoli', 'Vinnie the Clam', 'Big Paulie Pockets', 'Frankie Fingers',
  'Nicky Knuckles', 'Tony Meatballs', 'Lou the Lighthouse', 'Dino Dimes', 'Carmine Coffee-Milk', 'Rosie Ravioli', 'Benny Blue Eyes'];

export function pickBotNames(n, taken = [], rnd = Math.random) {
  const pool = BOT_NAMES.filter((x) => !taken.includes(x));
  const out = [];
  while (out.length < n && pool.length) out.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
  return out;
}

/* ---------- Evaluation helpers ---------- */
function production(st, p) {
  const prod = emptyHand();
  for (const b of buildingsOf(st, p)) {
    for (const h of st.vertices[b.v].hexes) {
      const hex = st.hexes[h];
      if (!hex.res || hex.id === st.rat) continue;
      prod[hex.res] += pips(hex.num) * (b.type === 'neighborhood' ? 2 : 1);
    }
  }
  return prod;
}

function vertexValue(st, p, v) {
  const prod = production(st, p);
  let score = 0; const seen = new Set();
  for (const h of st.vertices[v].hexes) {
    const hex = st.hexes[h];
    if (!hex.res) continue;
    const pp = pips(hex.num);
    score += pp;
    if (!prod[hex.res] && !seen.has(hex.res)) score += 1.5; // variety
    if (hex.res === 'power' || hex.res === 'police') score += pp * 0.12;
    seen.add(hex.res);
  }
  const port = st.vertices[v].port;
  if (port === 'any') score += 1;
  else if (port && prod[port] >= 4) score += 2;
  else if (port) score += 0.5;
  return score;
}

function leader(st, p) {
  let best = null, bv = -1;
  st.players.forEach((pl, i) => {
    if (i === p) return;
    const v = publicVP(st, i) + handSize(pl.hand) * 0.1 + pl.favors.length * 0.3;
    if (v > bv) { bv = v; best = i; }
  });
  return best;
}

function threat(st, p, o) { return 1 + publicVP(st, o) * 0.35 + (o === leader(st, p) ? 1 : 0); }

// What the bot is saving for.
function goal(st, p) {
  const ten = count(st, p, 'tenement');
  const spots = count(st, p, 'tenement') < LIMITS.tenement ? legalTenements(st, p) : [];
  const options = [];
  if (ten > 0 && count(st, p, 'neighborhood') < LIMITS.neighborhood) options.push({ kind: 'neighborhood', w: 1.35 });
  if (spots.length) options.push({ kind: 'tenement', w: 1.25 });
  else if (count(st, p, 'sidewalk') < LIMITS.sidewalk && count(st, p, 'tenement') < LIMITS.tenement && roadTarget(st, p)) options.push({ kind: 'sidewalk', w: 1.0 });
  if (st.favorDeck.length) options.push({ kind: 'favor', w: 0.75 });
  if (!options.length) return null;
  const hand = st.players[p].hand;
  const prod = production(st, p);
  let best = null, bs = Infinity;
  for (const o of options) {
    const c = cost(st, o.kind);
    let d = 0;
    for (const r of RES) { const miss = Math.max(0, (c[r] || 0) - hand[r]); d += miss * (1 + 6 / (prod[r] + 2)); }
    const s = d / o.w;
    if (s < bs) { bs = s; best = o; }
  }
  return best ? { kind: best.kind, cost: cost(st, best.kind) } : null;
}

function needs(st, p, g) {
  const hand = st.players[p].hand;
  const n = emptyHand();
  if (g) for (const r of RES) n[r] = Math.max(0, (g.cost[r] || 0) - hand[r]);
  return n;
}
function surplus(st, p, g) {
  const hand = st.players[p].hand;
  const s = emptyHand();
  for (const r of RES) s[r] = Math.max(0, hand[r] - ((g && g.cost[r]) || 0));
  return s;
}

// Best tenement spot reachable by Sidewalks within 3 steps. Returns {target, firstEdge}.
function roadTarget(st, p) {
  const starts = new Set();
  for (const [e, o] of Object.entries(st.roads)) if (o === p) { starts.add(st.edges[e].a); starts.add(st.edges[e].b); }
  for (const b of buildingsOf(st, p)) starts.add(b.v);
  let best = null, bs = 0;
  const seen = new Map();
  let frontier = [...starts].filter((v) => !(st.buildings[v] && st.buildings[v].owner !== p)).map((v) => ({ v, first: null, d: 0 }));
  frontier.forEach((f) => seen.set(f.v, 0));
  for (let depth = 1; depth <= 3; depth++) {
    const next = [];
    for (const f of frontier) {
      for (const e of st.vertices[f.v].edges) {
        if (st.roads[e] !== undefined) continue;
        const ed = st.edges[e];
        const u = ed.a === f.v ? ed.b : ed.a;
        if (seen.has(u)) continue;
        seen.set(u, depth);
        const first = f.first ?? e;
        const ob = st.buildings[u];
        if (ob && ob.owner !== p) continue;
        const open = !st.buildings[u] && !st.vertices[u].adj.some((a) => st.buildings[a]);
        if (open) {
          const s = vertexValue(st, p, u) / (1 + depth * 0.35);
          if (s > bs) { bs = s; best = { target: u, firstEdge: first }; }
        }
        next.push({ v: u, first, d: depth });
      }
    }
    frontier = next;
  }
  if (best && !canSidewalkAt(st, p, best.firstEdge)) return null;
  return best;
}

/* ---------- Targets for The Rat and Hits ---------- */
function hexScore(st, p, hexId, mode) {
  const hex = st.hexes[hexId];
  if (!hex.res) return -1;
  let s = 0;
  for (const v of hex.vertices) {
    const b = st.buildings[v];
    if (!b) continue;
    const w = pips(hex.num) * (b.type === 'neighborhood' ? 2 : 1);
    if (b.owner === p) s -= w * 2.2;
    else s += w * threat(st, p, b.owner);
  }
  if (mode === 'rat' && hexId === st.rat) return -99;
  return s;
}
function bestVictim(st, p, hexId, via) {
  const t = stealTargets(st, p, hexId, via);
  if (!t.length) return undefined;
  return t.sort((a, b) => (publicVP(st, b) * 2 + handSize(st.players[b].hand) * 0.3) - (publicVP(st, a) * 2 + handSize(st.players[a].hand) * 0.3))[0];
}
function bestRatHex(st, p) {
  let best = null, bs = -Infinity;
  for (const h of st.hexes) {
    if (h.id === st.rat) continue;
    let s = hexScore(st, p, h.id, 'rat');
    if (stealTargets(st, p, h.id, 'rat7').length) s += 1.5;
    if (s > bs) { bs = s; best = h.id; }
  }
  return { hex: best, score: bs };
}

/* ---------- Main decision ---------- */
export function botAction(st, p, mem = {}) {
  const pl = st.players[p];
  const phase = st.phase;

  if (phase === 'setup') {
    if (st.setup.step === 'tenement') {
      const spots = legalTenements(st, p);
      let best = spots[0], bs = -1;
      for (const v of spots) {
        const s = vertexValue(st, p, v);
        if (s > bs) { bs = s; best = v; }
      }
      return { type: 'setupTenement', vertex: best };
    }
    const edges = legalSidewalks(st, p);
    let best = edges[0], bs = -Infinity;
    for (const e of edges) {
      const ed = st.edges[e];
      const far = ed.a === st.setup.vertex ? ed.b : ed.a;
      let s = 0;
      for (const u of st.vertices[far].adj) if (u !== st.setup.vertex && !st.buildings[u] && !st.vertices[u].adj.some((a) => st.buildings[a])) s = Math.max(s, vertexValue(st, p, u));
      s -= e * 0.00001;
      if (s > bs) { bs = s; best = e; }
    }
    return { type: 'setupSidewalk', edge: best };
  }

  if (phase === 'discard') {
    const owe = st.pending.owed[p];
    const g = goal(st, p);
    const keep = { ...pl.hand };
    const out = emptyHand();
    for (let k = 0; k < owe; k++) {
      let pick = null, ps = -Infinity;
      for (const r of RES) {
        if (!keep[r]) continue;
        const s = keep[r] - ((g && g.cost[r]) || 0) * 1.5 - RES.indexOf(r) * 0.001;
        if (s > ps) { ps = s; pick = r; }
      }
      keep[pick]--; out[pick]++;
    }
    return { type: 'discard', player: p, cards: out };
  }

  if (phase === 'grant') {
    const g = goal(st, p);
    const n = needs(st, p, g);
    let pick = RES.filter((r) => st.bank[r] > 0).sort((a, b) => n[b] - n[a])[0];
    return { type: 'grant', player: p, res: pick };
  }

  if (phase === 'rat') {
    const { hex } = bestRatHex(st, p);
    return { type: 'moveRat', hex, victim: bestVictim(st, p, hex, 'rat7') };
  }

  if (phase === 'roadwork') {
    const t = roadTarget(st, p);
    const legal = legalSidewalks(st, p);
    if (!legal.length) return { type: 'endRoadwork' };
    return { type: 'freeSidewalk', edge: t ? t.firstEdge : legal[0] };
  }

  if (phase === 'roll') {
    const hitIdx = pl.favors.findIndex((f, i) => f.type === 'hit' && canPlayFavor(st, p, i));
    if (hitIdx >= 0) {
      const ratHere = ownersOnHex(st, st.rat).includes(p) && st.hexes[st.rat].res;
      if (ratHere) {
        const { hex } = bestRatHex(st, p);
        return { type: 'playFavor', card: 'hit', mode: 'rat', hex, victim: bestVictim(st, p, hex, 'hitRat') };
      }
    }
    return { type: 'roll' };
  }

  if (phase !== 'main') return null;

  // Per-turn memory to avoid loops.
  if (mem.turn !== st.turn) { mem.turn = st.turn; mem.trades = 0; mem.offers = 0; mem.tried = {}; }
  const hand = pl.hand;
  const g = goal(st, p);
  const myVP = publicVP(st, p);

  // 1. Favors that pay off now.
  const playable = (t) => pl.favors.findIndex((f, i) => f.type === t && canPlayFavor(st, p, i)) >= 0;
  if (!pl.playedFavor) {
    if (playable('hit')) {
      // Space hit on the most damaging target, or keep Muscle.
      let best = null, bs = 0;
      for (const h of legalHitSpaces(st)) {
        const s = hexScore(st, p, h, 'space') + (stealTargets(st, p, h, 'hitSpace').length ? 1.5 : 0);
        if (s > bs) { bs = s; best = h; }
      }
      const rat = bestRatHex(st, p);
      const wantMuscle = pl.hitsPlayed >= 2 && st.awards.muscle !== p;
      if (best !== null && (bs >= 6 || (wantMuscle && bs > 1))) {
        return { type: 'playFavor', card: 'hit', mode: 'space', hex: best, victim: bestVictim(st, p, best, 'hitSpace') };
      }
      if (rat.score >= 8 || (wantMuscle && rat.score > 1)) {
        return { type: 'playFavor', card: 'hit', mode: 'rat', hex: rat.hex, victim: bestVictim(st, p, rat.hex, 'hitRat') };
      }
    }
    if (playable('roadwork') && count(st, p, 'sidewalk') <= LIMITS.sidewalk - 2 && roadTarget(st, p)) return { type: 'playFavor', card: 'roadwork' };
    if (playable('noshow')) {
      const n = needs(st, p, g);
      const miss = RES.reduce((s, r) => s + n[r], 0);
      if (g && miss > 0 && miss <= 2) {
        const take = []; for (const r of RES) for (let k = 0; k < n[r]; k++) take.push(r);
        while (take.length < 2) take.push(RES.slice().sort((a, b) => hand[a] - hand[b])[0]);
        if (take.every((r) => st.bank[r] > 0)) return { type: 'playFavor', card: 'noshow', take };
      }
    }
    if (playable('shakedown')) {
      // Name the resource opponents produce most that we need.
      const n = needs(st, p, g);
      let best = null, bs = 0;
      for (const r of RES) {
        let others = 0;
        st.players.forEach((o, i) => { if (i !== p) others += production(st, i)[r]; });
        const s = others * (1 + n[r]);
        if (s > bs) { bs = s; best = r; }
      }
      if (best && bs >= 12) return { type: 'playFavor', card: 'shakedown', res: best };
    }
  }

  // 2. Build toward points: Neighborhood, Tenement.
  if (hasAll(hand, cost(st, 'neighborhood')) && count(st, p, 'tenement') && count(st, p, 'neighborhood') < LIMITS.neighborhood) {
    const ts = buildingsOf(st, p).filter((b) => b.type === 'tenement');
    ts.sort((a, b) => vertexValue(st, p, b.v) - vertexValue(st, p, a.v));
    return { type: 'build', kind: 'neighborhood', vertex: ts[0].v };
  }
  if (hasAll(hand, cost(st, 'tenement')) && count(st, p, 'tenement') < LIMITS.tenement) {
    const spots = legalTenements(st, p);
    if (spots.length) {
      spots.sort((a, b) => vertexValue(st, p, b) - vertexValue(st, p, a));
      return { type: 'build', kind: 'tenement', vertex: spots[0] };
    }
  }
  // 3. Sidewalks toward a new spot (or for The Long Walk).
  if (hasAll(hand, cost(st, 'sidewalk')) && count(st, p, 'sidewalk') < LIMITS.sidewalk) {
    const spots = legalTenements(st, p);
    const t = roadTarget(st, p);
    if (!spots.length && t && count(st, p, 'tenement') < LIMITS.tenement) return { type: 'build', kind: 'sidewalk', edge: t.firstEdge };
    if (g && g.kind === 'sidewalk' && t) return { type: 'build', kind: 'sidewalk', edge: t.firstEdge };
  }

  // 4. Trade toward the goal: bank and trading posts, then other bots.
  if (g && mem.trades < 4) {
    const n = needs(st, p, g);
    const sp = surplus(st, p, g);
    const missing = RES.filter((r) => n[r] > 0 && st.bank[r] > 0);
    const totalMissing = RES.reduce((s, r) => s + n[r], 0);
    if (missing.length) {
      // Bank trade only if it gets us close.
      for (const give of RES.slice().sort((a, b) => tradeRate(st, p, a) - tradeRate(st, p, b))) {
        const rate = tradeRate(st, p, give);
        if (sp[give] >= rate && (totalMissing <= 2 || rate <= 3 || handSize(hand) > 7)) {
          mem.trades++;
          return { type: 'bankTrade', give, get: missing[0] };
        }
      }
      // One-for-one with another bot.
      if (mem.offers < 3) {
        for (const give of RES) {
          if (sp[give] < 1) continue;
          for (const get of missing) {
            const key = give + get;
            if (mem.tried[key]) continue;
            mem.tried[key] = true; mem.offers++;
            for (const o of st.players) {
              if (o.id === p || o.kind !== 'bot' || o.hand[get] < 1) continue;
              const offer = { from: p, give: { [give]: 1 }, get: { [get]: 1 } };
              if (botAcceptsTrade(st, o.id, offer)) return { type: 'playerTrade', other: o.id, give: offer.give, get: offer.get };
            }
            if (mem.offers >= 3) break;
          }
          if (mem.offers >= 3) break;
        }
      }
    }
  }

  // 5. Side investments with spare cards.
  const sp = surplus(st, p, g);
  const spareFor = (kind) => { const c = cost(st, kind); return hasAll(hand, c) && RES.every((r) => sp[r] >= (c[r] || 0) || handSize(hand) > 8); };
  if (spareFor('hideout') && count(st, p, 'hideout') < LIMITS.hideout && myVP <= WIN_VP - 3) {
    const spots = buildingsOf(st, p).filter((b) => !b.hideout);
    if (spots.length) return { type: 'build', kind: 'hideout', vertex: spots.sort((a, c) => vertexValue(st, p, c.v) - vertexValue(st, p, a.v))[0].v };
  }
  if (hasAll(hand, cost(st, 'favor')) && st.favorDeck.length && (spareFor('favor') || (g && g.kind === 'favor'))) return { type: 'build', kind: 'favor' };
  if (spareFor('protection') && !protectionOf(st, p)) {
    const danger = st.players.some((o, i) => i !== p && (o.favors.length > 0 || o.hitsPlayed > 0));
    if (danger) {
      let best = null, bs = 0;
      for (const h of st.hexes) {
        if (!h.res || hexProtection(st, h.id).length) continue;
        let w = 0;
        for (const v of h.vertices) { const b = st.buildings[v]; if (b && b.owner === p) w += pips(h.num) * (b.type === 'neighborhood' ? 2 : 1); }
        if (hexHit(st, h.id)) w *= 0.5;
        if (w > bs) { bs = w; best = h.id; }
      }
      if (best !== null && bs >= 5) return { type: 'build', kind: 'protection', hex: best };
    }
  }
  // Spend down a big hand so a 7 doesn't hurt.
  if (handSize(hand) > 7 && mem.trades < 6) {
    const give = RES.slice().sort((a, b) => hand[b] - hand[a])[0];
    const rate = tradeRate(st, p, give);
    const get = RES.slice().sort((a, b) => hand[a] - hand[b]).find((r) => r !== give && st.bank[r] > 0);
    if (hand[give] >= rate && get) { mem.trades++; return { type: 'bankTrade', give, get }; }
  }
  return { type: 'endTurn' };
}

// Should bot b accept a trade? offer.give goes to the bot, offer.get comes from the bot.
export function botAcceptsTrade(st, b, offer) {
  const pl = st.players[b];
  if (!RES.every((r) => pl.hand[r] >= (offer.get[r] || 0))) return false;
  if (publicVP(st, offer.from) >= WIN_VP - 2) return false; // don't feed a near-winner
  const g = goal(st, b);
  const n = needs(st, b, g);
  const prod = production(st, b);
  const value = (r, gaining) => {
    let v = 1 + 3 / (prod[r] + 3);
    if (gaining && n[r] > 0) v += 1.2;
    if (!gaining && g && (g.cost[r] || 0) >= pl.hand[r]) v += 1.2; // giving up something we need
    return v;
  };
  let gain = 0, loss = 0;
  for (const r of RES) {
    gain += (offer.give[r] || 0) * value(r, true);
    loss += (offer.get[r] || 0) * value(r, false);
  }
  const leaderBias = leader(st, b) === offer.from ? 0.4 : 0;
  return gain > loss + 0.15 + leaderBias;
}

export { waitingOn, production, vertexValue, goal };

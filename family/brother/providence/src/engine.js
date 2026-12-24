// Providence rules engine. No UI code: game state plus validated actions.
// All randomness comes from a seeded generator stored in the state, so a game
// can be replayed from its seed and action list.

export const RES = ['union', 'util', 'ties', 'power', 'police'];
export const RES_NAME = {
  union: 'Union Guys', util: 'Utilities', ties: 'Mob Ties',
  power: 'Political Power', police: 'Police Influence',
};
export const RES_SHORT = { union: 'Union', util: 'Utilities', ties: 'Ties', power: 'Power', police: 'Police' };

export const COSTS = {
  sidewalk: { union: 1, util: 1 },
  tenement: { union: 1, util: 1, ties: 1, power: 1 },
  neighborhood: { power: 2, police: 3 },
  favor: { ties: 1, power: 1, police: 1 },
  protection: { ties: 1, police: 1 },
  hideout: { ties: 1, union: 1, police: 1, any: 1 },
};
export const BUILD_NAME = {
  sidewalk: 'Sidewalk', tenement: 'Tenement', neighborhood: 'Neighborhood',
  favor: 'Favor', protection: 'Protection', hideout: 'Hideout',
};
export const LIMITS = { sidewalk: 15, tenement: 5, neighborhood: 4, hideout: 2 };
export const WIN_VP = 12;
export const BANK_SIZE = 19;
export const HAND_LIMIT = 7;
export const PROTECTION_ROUNDS = 3;
export const HIDEOUT_PAY = [3, 6, 8, 11];
export const HIDEOUT_RAID = [5, 9];
export const HIDEOUT_DISBAND = [2, 12];

export const FAVORS = {
  hit: { name: 'Call in a Hit', copies: 14, text: 'Either move The Rat and steal 1 card, or hit a space: it produces nothing until the start of your second turn after this one, and you steal 1 card from a player there.' },
  dirt: { name: 'Dirt', copies: 5, text: 'Keep it hidden. Worth 1 point.' },
  roadwork: { name: 'Roadwork', copies: 2, text: 'Build 2 Sidewalks for free.' },
  noshow: { name: 'No-Show Job', copies: 2, text: 'Take any 2 resources from the bank.' },
  shakedown: { name: 'Shakedown', copies: 2, text: 'Name a resource. Every other player gives you all of theirs.' },
};

// Real Providence neighborhoods, one list per resource. Each game draws from these at random.
export const PLACE_NAMES = {
  union: ['The Port', 'Allens Ave', 'Lower South Providence', 'Washington Park', 'Reservoir', 'South Elmwood'],
  util: ['Olneyville', 'Manchester St', 'Valley', 'Hartford', 'Manton', 'Charles'],
  ties: ['Federal Hill', 'Silver Lake', 'Elmhurst', 'Mount Pleasant', 'Wanskuck', 'Elmwood'],
  power: ['Smith Hill', 'Downcity', 'College Hill', 'Wayland', 'Blackstone', 'Mount Hope'],
  police: ['West End', 'Armory', 'Upper South Providence', 'Hope', 'Jewelry District', 'Summit'],
};
export const PLAZA_NAME = 'Kennedy Plaza';
export const PORT_NAMES = ['Port of Providence', 'India Point', 'Fox Point', 'Fields Point', 'Bold Point',
  'Collier Point', 'Waterplace', 'Hurricane Barrier', 'Point Street Landing'];

// Headlines: 54 cards. Each lasts one round.
export const HEADLINES = {
  normal: { title: 'A seemingly normal day in Providence…', text: 'Nothing happens this round.', copies: 28 },
  'nothing-util': { title: "Nor'easter knocks out the power", text: 'Utilities spaces produce nothing this round.', prod: ['util', 0] },
  'double-util': { title: 'Plow contracts awarded', text: 'Utilities spaces produce double this round.', prod: ['util', 2] },
  'nothing-union': { title: 'Strike!', text: 'Union Guys spaces produce nothing this round.', prod: ['union', 0] },
  'double-union': { title: 'Union rally at the State House', text: 'Union Guys spaces produce double this round.', prod: ['union', 2] },
  'nothing-ties': { title: 'Indictments come down', text: 'Mob Ties spaces produce nothing this round.', prod: ['ties', 0] },
  'double-ties': { title: 'Feast day on Federal Hill', text: 'Mob Ties spaces produce double this round.', prod: ['ties', 2] },
  'nothing-power': { title: 'Recount at City Hall', text: 'Political Power spaces produce nothing this round.', prod: ['power', 0] },
  'double-power': { title: 'Big donors in town', text: 'Political Power spaces produce double this round.', prod: ['power', 2] },
  'nothing-police': { title: 'Internal Affairs probe', text: 'Police Influence spaces produce nothing this round.', prod: ['police', 0] },
  'double-police': { title: 'Overtime detail', text: 'Police Influence spaces produce double this round.', prod: ['police', 2] },
  'trade-power': { title: 'Election season', text: 'Trade Political Power to the bank 2 for 1 this round.', trade2: 'power' },
  'trade-union': { title: 'Union dues collected', text: 'Trade Union Guys to the bank 2 for 1 this round.', trade2: 'union' },
  'trade-police': { title: 'New police chief friendly to Federal Hill', text: 'Trade Police Influence to the bank 2 for 1 this round.', trade2: 'police' },
  'trade-util': { title: 'Tax-free weekend', text: 'Trade Utilities to the bank 2 for 1 this round.', trade2: 'util' },
  'trade-ties': { title: 'Cianci elected… again!', text: 'Trade Mob Ties to the bank 2 for 1 this round.', trade2: 'ties' },
  market: { title: 'Market day on Atwells', text: 'All bank trades are 3:1 this round.', market: true },
  pothole: { title: 'Pothole season', text: 'Sidewalks cost 1 extra Union Guys this round.', surcharge: ['sidewalk', 'union'] },
  ratehike: { title: 'Utility rate hike approved', text: 'Tenements cost 1 extra Utilities this round.', surcharge: ['tenement', 'util'] },
  permits: { title: 'Permit office backlog', text: 'Neighborhoods cost 1 extra Political Power this round.', surcharge: ['neighborhood', 'power'] },
  cut: { title: 'The Family wants its cut', text: 'Favors cost 1 extra Mob Ties this round.', surcharge: ['favor', 'ties'] },
  sting: { title: 'Undercover sting', text: 'Hideouts cost 1 extra Police Influence this round.', surcharge: ['hideout', 'police'] },
  downtown: { title: 'The Rat goes back downtown', text: 'The Rat returns to Kennedy Plaza.', effect: 'ratHome' },
  feds: { title: 'Feds sniffing around', text: 'Hideouts pay nothing this round.', feds: true },
  witness: { title: 'Witness protection', text: 'All active Hits are lifted.', effect: 'liftHits' },
  waterfire: { title: 'WaterFire night', text: 'Everyone takes 1 random resource from the bank.', effect: 'waterfire' },
  taxday: { title: 'Tax day', text: 'Anyone holding 8 or more cards returns 1 random card to the bank.', effect: 'taxday' },
  grant: { title: 'Neighborhood grant', text: 'The player or players with the fewest points each take 1 resource of their choice.', effect: 'grant' },
  hotspots: { title: 'Hot spots raided across the city', text: 'Every player with a Hideout loses one of them, picked at random.', effect: 'hotspots' },
};

// Neon-sign colors: bright enough to stand off every space, and apart from each other.
export const PLAYER_COLORS = ['#ff4d42', '#45b4ff', '#f2ede0', '#ff63d1'];
export const PLAYER_COLOR_NAMES = ['Red', 'Blue', 'White', 'Pink'];

/* ---------- Seeded random ---------- */
export function rand(st) {
  // mulberry32
  let t = (st.rng = (st.rng + 0x6D2B79F5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export function randInt(st, n) { return Math.floor(rand(st) * n); }
export function shuffle(st, arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = randInt(st, i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/* ---------- Small helpers ---------- */
export const emptyHand = () => ({ union: 0, util: 0, ties: 0, power: 0, police: 0 });
export const handSize = (h) => RES.reduce((s, r) => s + h[r], 0);
export const pips = (n) => (n ? 6 - Math.abs(7 - n) : 0);
// A cost may hold `any: n`: n more cards of the payer's choice on top of the named ones.
export function hasAll(hand, cost) {
  if (!RES.every((r) => hand[r] >= (cost[r] || 0))) return false;
  return !cost.any || RES.reduce((s, r) => s + hand[r] - (cost[r] || 0), 0) >= cost.any;
}
function pay(st, p, cost, extra) {
  const hand = st.players[p].hand;
  for (const r of RES) { const n = cost[r] || 0; hand[r] -= n; st.bank[r] += n; }
  for (let k = 0; k < (cost.any || 0); k++) {
    // The chosen card if it is there, otherwise the one the payer holds most of.
    const r = extra && hand[extra] > 0 ? extra : RES.slice().sort((a, b) => hand[b] - hand[a])[0];
    hand[r]--; st.bank[r]++;
  }
}
function addCard(st, p, r, n = 1) { st.players[p].hand[r] += n; st.bank[r] -= n; }
function fmtCards(c) {
  return RES.filter((r) => c[r]).map((r) => `${c[r]} ${RES_NAME[r]}`).join(', ') || 'nothing';
}
export { fmtCards };

/* ---------- Board ---------- */
const SQ3 = Math.sqrt(3);
export const HEX_SIZE = 60;

export function hexCenter(q, r) { return { x: HEX_SIZE * SQ3 * (q + r / 2), y: HEX_SIZE * 1.5 * r }; }
export function hexCorners(cx, cy, s = HEX_SIZE) {
  const pts = [];
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 180) * (60 * i - 30);
    pts.push({ x: cx + s * Math.cos(a), y: cy + s * Math.sin(a) });
  }
  return pts;
}

function buildGeometry() {
  const hexes = [];
  for (let q = -2; q <= 2; q++) for (let r = -2; r <= 2; r++) {
    if (Math.abs(q + r) > 2) continue;
    const c = hexCenter(q, r);
    hexes.push({ id: hexes.length, q, r, x: c.x, y: c.y, res: null, num: 0, name: '', vertices: [] });
  }
  const vertices = []; const vkey = new Map();
  const edges = []; const ekey = new Map();
  const vid = (x, y) => {
    const k = Math.round(x * 10) + ',' + Math.round(y * 10);
    if (!vkey.has(k)) { vkey.set(k, vertices.length); vertices.push({ id: vertices.length, x, y, hexes: [], adj: [], edges: [], port: null }); }
    return vkey.get(k);
  };
  for (const h of hexes) {
    const ids = hexCorners(h.x, h.y).map((p) => vid(p.x, p.y));
    h.vertices = ids;
    for (let i = 0; i < 6; i++) {
      const a = ids[i], b = ids[(i + 1) % 6];
      vertices[a].hexes.includes(h.id) || vertices[a].hexes.push(h.id);
      const k = Math.min(a, b) + '-' + Math.max(a, b);
      if (!ekey.has(k)) {
        ekey.set(k, edges.length);
        edges.push({ id: edges.length, a: Math.min(a, b), b: Math.max(a, b), hexes: [] });
        vertices[a].adj.push(b); vertices[b].adj.push(a);
        vertices[a].edges.push(edges.length - 1); vertices[b].edges.push(edges.length - 1);
      }
      edges[ekey.get(k)].hexes.push(h.id);
    }
  }
  return { hexes, vertices, edges };
}

// Hexes that share an edge.
export function hexNeighbors(st, id) {
  const h = st.hexes[id];
  return st.hexes.filter((o) => o.id !== id && Math.abs(o.q - h.q) <= 1 && Math.abs(o.r - h.r) <= 1 && Math.abs((o.q + o.r) - (h.q + h.r)) <= 1).map((o) => o.id);
}

function genBoard(st) {
  const g = buildGeometry();
  st.hexes = g.hexes; st.vertices = g.vertices; st.edges = g.edges;
  const tiles = shuffle(st, ['util', 'util', 'util', 'util', 'ties', 'ties', 'ties', 'ties', 'power', 'power', 'power', 'power',
    'union', 'union', 'union', 'police', 'police', 'police', null]);
  const names = {};
  for (const r of RES) names[r] = shuffle(st, PLACE_NAMES[r].slice());
  st.hexes.forEach((h, i) => { h.res = tiles[i]; h.name = h.res ? names[h.res].pop() : PLAZA_NAME; });
  // Number tokens: no 6 or 8 next to another 6 or 8.
  const nums = [2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12];
  const producing = st.hexes.filter((h) => h.res);
  for (let tries = 0; tries < 2000; tries++) {
    shuffle(st, nums);
    producing.forEach((h, i) => { h.num = nums[i]; });
    const bad = producing.some((h) => (h.num === 6 || h.num === 8) &&
      hexNeighbors(st, h.id).some((o) => st.hexes[o].num === 6 || st.hexes[o].num === 8));
    if (!bad) break;
  }
  st.plaza = st.hexes.find((h) => !h.res).id;
  st.rat = st.plaza;
  // Trading posts on the coast, spaced out, at a random rotation.
  const coast = st.edges.filter((e) => e.hexes.length === 1).map((e) => {
    const a = st.vertices[e.a], b = st.vertices[e.b];
    return { e, ang: Math.atan2((a.y + b.y) / 2, (a.x + b.x) / 2) };
  }).sort((u, v) => u.ang - v.ang).map((o) => o.e);
  const off = randInt(st, coast.length);
  const slots = [0, 3, 7, 10, 13, 17, 20, 23, 27].map((i) => coast[(i + off) % coast.length]);
  const types = shuffle(st, ['any', 'any', 'any', 'any', ...RES]);
  const portNames = shuffle(st, PORT_NAMES.slice());
  st.ports = slots.map((e, i) => ({ edge: e.id, type: types[i], name: portNames[i] }));
  for (const p of st.ports) { const e = st.edges[p.edge]; st.vertices[e.a].port = p.type; st.vertices[e.b].port = p.type; }
}

/* ---------- New game ---------- */
export function newGame({ seed, players, options = {} }) {
  const s = (seed >>> 0) || 1;
  const st = {
    v: 1, seed: s, rng: s, options: { ...options },
    players: players.map((pl, i) => ({
      id: i, name: pl.name, kind: pl.kind || 'human', color: PLAYER_COLORS[i],
      ...(pl.kind === 'bot' ? { level: pl.level || 'wiseguy', persona: pl.persona || null } : {}),
      hand: emptyHand(), favors: [], hitsPlayed: 0, turnNo: 0, playedFavor: false,
    })),
    bank: { union: BANK_SIZE, util: BANK_SIZE, ties: BANK_SIZE, power: BANK_SIZE, police: BANK_SIZE },
    buildings: {}, roads: {}, hits: [], protection: [],
    awards: { longWalk: null, muscle: null },
    round: 0, turn: 0, current: 0, phase: 'setup', dice: null, lastRoll: null,
    headline: null, headlineDeck: [], favorDeck: [],
    pending: null, log: [], winner: null, wrongs: players.map(() => players.map(() => 0)),
    stats: { hideoutsBuilt: [], hideoutPay: [], raidLoss: [], raidGain: [], disbanded: [], hits: [], hitsRat: [], hitsSpace: [], protections: [], hitsBlocked: 0, rolls: 0 },
  };
  for (const k of ['hideoutsBuilt', 'hideoutPay', 'raidLoss', 'raidGain', 'disbanded', 'hits', 'hitsRat', 'hitsSpace', 'protections']) st.stats[k] = st.players.map(() => 0);
  genBoard(st);
  // Favor deck: 25 cards.
  for (const [k, f] of Object.entries(FAVORS)) for (let i = 0; i < f.copies; i++) st.favorDeck.push(k);
  shuffle(st, st.favorDeck);
  refillHeadlines(st);
  const n = st.players.length;
  st.setup = { order: [...Array(n).keys(), ...[...Array(n).keys()].reverse()], idx: 0, step: 'tenement', vertex: null };
  st.current = st.setup.order[0];
  log(st, `New game. ${st.players.map((p) => p.name).join(', ')} take their seats.`);
  log(st, `${st.players[st.current].name}: place your first Tenement.`, st.current);
  return st;
}

// Game switches in st.options, chosen at setup: noHeadlines (no Headline each round),
// noHideouts (no Hideouts, and no Hideout-only Headlines). Both off is the plainest game.
export const HIDEOUT_HEADLINES = ['feds', 'sting', 'hotspots'];
function refillHeadlines(st) {
  const deck = [];
  // With Hideouts off, the Hideout-only cards (Feds, Undercover sting, Hot spots) stay out of the deck.
  for (const [k, h] of Object.entries(HEADLINES)) {
    if (st.options.noHideouts && HIDEOUT_HEADLINES.includes(k)) continue;
    for (let i = 0; i < (h.copies || 1); i++) deck.push(k);
  }
  st.headlineDeck = shuffle(st, deck);
}

export function log(st, text, p = null) {
  st.log.push({ text, p, round: st.round });
  if (st.log.length > 300) st.log.splice(0, st.log.length - 300);
}

/* ---------- Queries ---------- */
export function headline(st) { return st.headline ? HEADLINES[st.headline] : null; }

export function cost(st, kind) {
  const c = { ...((st.options.costs && st.options.costs[kind]) || COSTS[kind]) }; // options.costs: balance-run variants only
  const h = headline(st);
  if (h && h.surcharge && h.surcharge[0] === kind) c[h.surcharge[1]] = (c[h.surcharge[1]] || 0) + 1;
  return c;
}

export function buildingsOf(st, p) {
  return Object.entries(st.buildings).filter(([, b]) => b.owner === p).map(([v, b]) => ({ v: +v, ...b }));
}
export function count(st, p, type) {
  if (type === 'sidewalk') return Object.values(st.roads).filter((o) => o === p).length;
  if (type === 'hideout') return Object.values(st.buildings).filter((b) => b.owner === p && b.hideout).length;
  return Object.values(st.buildings).filter((b) => b.owner === p && b.type === type).length;
}
export function dirtCount(st, p) { return st.players[p].favors.filter((f) => f.type === 'dirt').length; }
export function publicVP(st, p) {
  let vp = 0;
  for (const b of Object.values(st.buildings)) if (b.owner === p) vp += b.type === 'neighborhood' ? 2 : 1;
  if (st.awards.longWalk === p) vp += 2;
  if (st.awards.muscle === p) vp += 2;
  return vp;
}
export function totalVP(st, p) { return publicVP(st, p) + dirtCount(st, p); }

export function hexHit(st, hexId) { return st.hits.find((h) => h.hex === hexId) || null; }
export function hexProtection(st, hexId) { return st.protection.filter((pr) => pr.hex === hexId); }
export function protectionOf(st, p) { return st.protection.find((pr) => pr.owner === p) || null; }

export function ownersOnHex(st, hexId) {
  const set = new Set();
  for (const v of st.hexes[hexId].vertices) { const b = st.buildings[v]; if (b) set.add(b.owner); }
  return [...set];
}

export function tradeRate(st, p, r) {
  const h = headline(st);
  let rate = h && h.market ? 3 : 4;
  for (const [v, b] of Object.entries(st.buildings)) {
    if (b.owner !== p) continue;
    const port = st.vertices[v].port;
    if (port === 'any') rate = Math.min(rate, 3);
    else if (port === r) rate = Math.min(rate, 2);
  }
  if (h && h.trade2 === r) rate = Math.min(rate, 2);
  return rate;
}

export function vertexOpen(st, v) {
  if (st.buildings[v]) return false;
  return !st.vertices[v].adj.some((a) => st.buildings[a]);
}
function touchesOwnRoad(st, p, v) { return st.vertices[v].edges.some((e) => st.roads[e] === p); }

export function canTenementAt(st, p, v, setup = false) {
  if (!vertexOpen(st, v)) return false;
  return setup || touchesOwnRoad(st, p, v);
}
export function canSidewalkAt(st, p, e) {
  if (st.roads[e] !== undefined) return false;
  const ed = st.edges[e];
  if (st.phase === 'setup') return st.setup.vertex === ed.a || st.setup.vertex === ed.b;
  for (const v of [ed.a, ed.b]) {
    const b = st.buildings[v];
    if (b && b.owner === p) return true;
    if (b && b.owner !== p) continue; // an opponent's building blocks the path
    if (st.vertices[v].edges.some((o) => o !== e && st.roads[o] === p)) return true;
  }
  return false;
}
export function legalTenements(st, p) {
  const setup = st.phase === 'setup';
  return st.vertices.filter((v) => canTenementAt(st, p, v.id, setup)).map((v) => v.id);
}
export function legalSidewalks(st, p) { return st.edges.filter((e) => canSidewalkAt(st, p, e.id)).map((e) => e.id); }
export function legalNeighborhoods(st, p) { return buildingsOf(st, p).filter((b) => b.type === 'tenement').map((b) => b.v); }
export function legalHideouts(st, p) {
  if (st.options.noHideouts || count(st, p, 'hideout') >= LIMITS.hideout) return [];
  return buildingsOf(st, p).filter((b) => !b.hideout).map((b) => b.v);
}
export function legalProtection(st, p) {
  if (protectionOf(st, p)) return [];
  return st.hexes.filter((h) => h.res && ownersOnHex(st, h.id).includes(p)).map((h) => h.id);
}
export function legalHitSpaces(st) {
  return st.hexes.filter((h) => h.res && !hexHit(st, h.id) && hexProtection(st, h.id).length === 0).map((h) => h.id);
}
export function legalRatSpaces(st) { return st.hexes.filter((h) => h.id !== st.rat).map((h) => h.id); }

// Players the actor may steal from on a hex. via: 'rat7', 'hitRat' or 'hitSpace'.
export function stealTargets(st, p, hexId, via) {
  return ownersOnHex(st, hexId).filter((o) => o !== p && handSize(st.players[o].hand) > 0 &&
    !(via !== 'rat7' && hexProtection(st, hexId).some((pr) => pr.owner === o)));
}

export function longestWalk(st, p) {
  let best = 0;
  const blocked = (v) => st.buildings[v] && st.buildings[v].owner !== p;
  const used = new Set();
  const dfs = (v, len) => {
    if (len > best) best = len;
    if (len > 0 && blocked(v)) return;
    for (const e of st.vertices[v].edges) {
      if (st.roads[e] !== p || used.has(e)) continue;
      used.add(e);
      const ed = st.edges[e];
      dfs(ed.a === v ? ed.b : ed.a, len + 1);
      used.delete(e);
    }
  };
  const starts = new Set();
  for (const [e, o] of Object.entries(st.roads)) if (o === p) { starts.add(st.edges[e].a); starts.add(st.edges[e].b); }
  for (const v of starts) dfs(v, 0);
  return best;
}

export function canPlayFavor(st, p, idx) {
  const f = st.players[p].favors[idx];
  if (!f || f.type === 'dirt') return false;
  if (st.current !== p || !(st.phase === 'roll' || st.phase === 'main')) return false;
  if (st.players[p].playedFavor) return false;
  return f.turn < st.turn;
}

/* ---------- Awards and winning ---------- */
function updateAwards(st) {
  const n = st.players.length;
  // The Long Walk
  const lens = st.players.map((_, p) => longestWalk(st, p));
  const max = Math.max(...lens);
  const holder = st.awards.longWalk;
  let lw = holder;
  if (max < 5) lw = null;
  else if (holder !== null && lens[holder] === max) lw = holder;
  else { const tops = lens.map((l, i) => i).filter((i) => lens[i] === max); lw = tops.length === 1 ? tops[0] : null; }
  if (lw !== st.awards.longWalk) {
    st.awards.longWalk = lw;
    log(st, lw === null ? 'Nobody holds The Long Walk now.' : `${st.players[lw].name} takes The Long Walk (${max} Sidewalks).`, lw);
  }
  // Muscle
  const hits = st.players.map((pl) => pl.hitsPlayed);
  const mh = Math.max(...hits);
  const mHolder = st.awards.muscle;
  let mu = mHolder;
  if (mh < 3) mu = null;
  else if (mHolder !== null && hits[mHolder] === mh) mu = mHolder;
  else { const tops = hits.map((h, i) => i).filter((i) => hits[i] === mh); mu = tops.length === 1 ? tops[0] : (mHolder !== null && hits[mHolder] === mh ? mHolder : null); }
  if (mu !== st.awards.muscle) {
    st.awards.muscle = mu;
    if (mu !== null) log(st, `${st.players[mu].name} takes Muscle (${mh} Hits).`, mu);
  }
  void n;
}

function checkWin(st) {
  if (st.winner !== null || st.phase === 'setup') return;
  const p = st.current;
  if (totalVP(st, p) >= WIN_VP) {
    st.winner = p; st.phase = 'over';
    const d = dirtCount(st, p);
    log(st, `${st.players[p].name} runs Providence with ${totalVP(st, p)} points${d ? ` (including ${d} Dirt)` : ''}.`, p);
  }
}

/* ---------- Random card movement ---------- */
function randomCard(st, hand) {
  const n = handSize(hand);
  if (!n) return null;
  let k = randInt(st, n);
  for (const r of RES) { if (k < hand[r]) return r; k -= hand[r]; }
  return null;
}
// Card movements for the screen to animate. Not part of the game state: only a listener sees them.
// emit({ r, n, from: { hex } | { v } | { p }, to: { p } })
let fxListener = null;
export function onCardMove(fn) { fxListener = fn; }
function emit(e) { if (fxListener && e.n > 0) fxListener(e); }

function steal(st, thief, victim) {
  const r = randomCard(st, st.players[victim].hand);
  if (!r) return null;
  st.players[victim].hand[r]--; st.players[thief].hand[r]++;
  emit({ r, n: 1, from: { p: victim }, to: { p: thief } });
  return r;
}
function bankRandom(st) { return randomCard(st, st.bank); }

/* ---------- Turn flow ---------- */
function beginTurn(st, p) {
  st.current = p;
  st.turn++;
  const pl = st.players[p];
  pl.turnNo++;
  pl.playedFavor = false;
  st.dice = null;
  // Hits placed by this player end at the start of their second turn after.
  const ending = st.hits.filter((h) => h.by === p && pl.turnNo >= h.until);
  for (const h of ending) log(st, `The Hit on ${st.hexes[h.hex].name} is over.`, p);
  st.hits = st.hits.filter((h) => !ending.includes(h));
  st.phase = 'roll';
  if (p === 0) beginRound(st);
}

function beginRound(st) {
  st.round++;
  const ending = st.protection.filter((pr) => st.round >= pr.until);
  for (const pr of ending) log(st, `${st.players[pr.owner].name}'s Protection on ${st.hexes[pr.hex].name} runs out.`, pr.owner);
  st.protection = st.protection.filter((pr) => !ending.includes(pr));
  if (st.options.noHeadlines) { st.headline = null; return; }
  if (!st.headlineDeck.length) { refillHeadlines(st); log(st, 'The Headlines deck is reshuffled.'); }
  st.headline = st.headlineDeck.pop();
  const h = HEADLINES[st.headline];
  log(st, `Round ${st.round} Headline: ${h.title}${h.copies ? '' : ` ${h.text}`}`);
  applyHeadline(st, h);
}

function applyHeadline(st, h) {
  if (h.effect === 'ratHome') {
    if (st.rat !== st.plaza) { st.rat = st.plaza; log(st, 'The Rat goes back to Kennedy Plaza.'); }
    else log(st, 'The Rat is already at Kennedy Plaza.');
  } else if (h.effect === 'liftHits') {
    if (st.hits.length) log(st, `${st.hits.length} Hit${st.hits.length > 1 ? 's are' : ' is'} lifted.`);
    st.hits = [];
  } else if (h.effect === 'waterfire') {
    for (const pl of st.players) {
      const r = bankRandom(st);
      if (r) { addCard(st, pl.id, r); log(st, `${pl.name} takes 1 ${RES_NAME[r]}.`, pl.id); }
    }
  } else if (h.effect === 'taxday') {
    for (const pl of st.players) {
      if (handSize(pl.hand) >= 8) {
        const r = randomCard(st, pl.hand);
        pl.hand[r]--; st.bank[r]++;
        log(st, `${pl.name} returns 1 ${RES_NAME[r]} to the bank.`, pl.id);
      }
    }
  } else if (h.effect === 'hotspots') {
    for (const pl of st.players) disbandOne(st, pl.id, 'Hot spots raided: ');
  } else if (h.effect === 'grant') {
    const vps = st.players.map((_, i) => publicVP(st, i));
    const min = Math.min(...vps);
    const who = vps.map((v, i) => i).filter((i) => vps[i] === min);
    st.pending = { kind: 'grant', players: who, back: 'roll' };
    st.phase = 'grant';
  }
}

function produce(st, roll) {
  const h = headline(st);
  const claims = {}; // r -> {p: n}
  const from = []; // where each claim came from, for the screen
  for (const hex of st.hexes) {
    if (hex.num !== roll || !hex.res) continue;
    if (hex.id === st.rat) { log(st, `${hex.name} produces nothing: The Rat is there.`); continue; }
    if (hexHit(st, hex.id)) { log(st, `${hex.name} produces nothing: it was Hit.`); continue; }
    let mult = 1;
    if (h && h.prod && h.prod[0] === hex.res) mult = h.prod[1];
    if (mult === 0) continue;
    for (const v of hex.vertices) {
      const b = st.buildings[v];
      if (!b) continue;
      const n = (b.type === 'neighborhood' ? 2 : 1) * mult;
      claims[hex.res] = claims[hex.res] || {};
      claims[hex.res][b.owner] = (claims[hex.res][b.owner] || 0) + n;
      from.push({ r: hex.res, hex: hex.id, p: b.owner, n });
    }
  }
  if (h && h.prod) {
    const touched = st.hexes.some((x) => x.num === roll && x.res === h.prod[0] && x.id !== st.rat && !hexHit(st, x.id));
    if (touched) log(st, h.prod[1] === 0 ? `${RES_NAME[h.prod[0]]} produces nothing this round.` : `${RES_NAME[h.prod[0]]} pays double this round.`);
  }
  const gains = st.players.map(() => emptyHand());
  for (const r of RES) {
    const c = claims[r];
    if (!c) continue;
    const owners = Object.keys(c).map(Number);
    const total = owners.reduce((s, o) => s + c[o], 0);
    if (total <= st.bank[r]) owners.forEach((o) => { gains[o][r] += c[o]; });
    else if (owners.length === 1) gains[owners[0]][r] += st.bank[r];
    else { log(st, `The bank is out of ${RES_NAME[r]}: nobody collects it.`); continue; }
    owners.forEach((o) => { const n = gains[o][r]; if (n) addCard(st, o, r, n); });
  }
  const left = gains.map((g) => ({ ...g }));
  for (const f of from) { const n = Math.min(f.n, left[f.p][f.r]); left[f.p][f.r] -= n; emit({ r: f.r, n, from: { hex: f.hex }, to: { p: f.p } }); }
  gains.forEach((g, i) => { if (handSize(g)) log(st, `${st.players[i].name} collects ${fmtCards(g)}.`, i); });
}
// The rule: a Hideout on a corner of a space under a Hit lies low. It pays nothing and can't be raided.
// Balance-run variants (st.options):
//   noHitHeat: Hits don't touch Hideouts (the rule before 2026-12-19);
//   heatRat: The Rat next door makes a Hideout lie low too;
//   ratTip / ratRaid: moving The Rat next to a Hideout costs its owner a card (to the bank / to the mover);
//   ratBust / hitBust: moving The Rat / calling a Hit next to a Hideout busts it.
function hideoutHot(st, v) {
  const o = st.options, hexes = st.vertices[v].hexes;
  return (o.heatRat && hexes.includes(st.rat)) || (!o.noHitHeat && hexes.some((h) => hexHit(st, h)));
}
export function hideoutLyingLow(st, v) { const b = st.buildings[v]; return !!(b && b.hideout && hideoutHot(st, v)); }
const liveHideouts = (st, p) => buildingsOf(st, p).filter((b) => b.hideout && !hideoutHot(st, b.v)).length;
function hideoutsOnHex(st, hexId, notOwner) {
  return st.hexes[hexId].vertices.map((v) => st.buildings[v]).filter((b) => b && b.hideout && b.owner !== notOwner);
}

function hideoutRoll(st, roll) {
  const roller = st.current;
  const o = st.options;
  if (HIDEOUT_PAY.includes(roll)) {
    const h = headline(st);
    const owners = st.players.map((_, i) => count(st, i, 'hideout'));
    if (owners.some((n) => n)) {
      if (h && h.feds) log(st, 'Feds sniffing around: Hideouts pay nothing.');
      else {
        owners.forEach((all, i) => {
          const n = liveHideouts(st, i);
          if (n < all) log(st, `${st.players[i].name}'s Hideout${all - n > 1 ? 's lie' : ' lies'} low: too much heat nearby.`, i);
          const got = emptyHand();
          const live = buildingsOf(st, i).filter((b) => b.hideout && !hideoutHot(st, b.v));
          for (let k = 0; k < n; k++) { const r = bankRandom(st); if (r) { addCard(st, i, r); got[r]++; st.stats.hideoutPay[i]++; emit({ r, n: 1, from: { v: live[k] ? live[k].v : live[0].v }, to: { p: i } }); } }
          if (handSize(got)) log(st, `${st.players[i].name}'s Hideout${n > 1 ? 's pay' : ' pays'} ${fmtCards(got)}.`, i);
        });
      }
    }
  }
  // Raid variants (balance runs only): raidToBank, raidNeedsHideout, raidOnePerPlayer.
  if (HIDEOUT_RAID.includes(roll) && !(o.raidNeedsHideout && !count(st, roller, 'hideout'))) {
    for (const pl of st.players) {
      if (pl.id === roller) continue;
      const n = liveHideouts(st, pl.id); // a Hideout lying low can't be raided
      let took = 0;
      for (let k = 0; k < (o.raidOnePerPlayer ? Math.min(n, 1) : n); k++) {
        if (o.raidToBank) { const r = randomCard(st, pl.hand); if (r) { pl.hand[r]--; st.bank[r]++; took++; } }
        else if (steal(st, roller, pl.id)) took++;
      }
      if (took) {
        st.stats.raidLoss[pl.id] += took; if (!o.raidToBank) st.stats.raidGain[roller] += took;
        wrong(st, pl.id, roller, 0.5);
        log(st, `Raid! ${st.players[roller].name} takes ${took} card${took > 1 ? 's' : ''} from ${pl.name}'s Hideout${n > 1 ? 's' : ''}.`, roller);
      }
    }
  }
  if ((o.disband || HIDEOUT_DISBAND).includes(roll)) {
    // disbandAny (balance runs only): every Hideout owner loses one, not just the roller.
    for (const pl of o.disbandAny ? st.players : [st.players[roller]]) disbandOne(st, pl.id, `${st.players[roller].name} rolled ${roll}: `);
  }
}

// The Rat or a Hit lands next to Hideouts (balance-run variants: ratRaid, ratBust, hitBust).
function heatLands(st, p, hexId, by) {
  const o = st.options;
  for (const b of hideoutsOnHex(st, hexId, p)) {
    if ((by === 'rat' && o.ratBust) || (by === 'hit' && o.hitBust)) {
      b.hideout = false; st.stats.disbanded[b.owner]++;
      wrong(st, b.owner, p);
      log(st, `${st.players[p].name} busts ${st.players[b.owner].name}'s Hideout by ${st.hexes[hexId].name}.`, p);
    } else if (by === 'rat' && o.ratTip) {
      const r = randomCard(st, st.players[b.owner].hand);
      if (r) {
        st.players[b.owner].hand[r]--; st.bank[r]++; st.stats.raidLoss[b.owner]++;
        log(st, `The Rat tips off the cops: ${st.players[b.owner].name}'s Hideout by ${st.hexes[hexId].name} loses a card.`, b.owner);
      }
    } else if (by === 'rat' && o.ratRaid) {
      if (steal(st, p, b.owner)) {
        st.stats.raidLoss[b.owner]++; st.stats.raidGain[p]++;
        wrong(st, b.owner, p, 0.5);
        log(st, `The Rat sniffs out ${st.players[b.owner].name}'s Hideout: ${st.players[p].name} takes a card.`, p);
      }
    }
  }
}

function disbandOne(st, p, why) {
  const mine = buildingsOf(st, p).filter((b) => b.hideout);
  if (!mine.length) return;
  const b = mine[randInt(st, mine.length)];
  st.buildings[b.v].hideout = false;
  st.stats.disbanded[p]++;
  log(st, `${why}one of ${st.players[p].name}'s Hideouts disbands.`, p);
}

function doRoll(st, dice) {
  st.dice = dice;
  const roll = dice[0] + dice[1];
  st.lastRoll = roll;
  st.stats.rolls++;
  const p = st.current;
  log(st, `${st.players[p].name} rolls ${roll}.`, p);
  hideoutRoll(st, roll);
  if (roll === 7) {
    const owed = {};
    st.players.forEach((pl) => { const n = handSize(pl.hand); if (n > HAND_LIMIT) owed[pl.id] = Math.floor(n / 2); });
    if (Object.keys(owed).length) {
      st.pending = { kind: 'discard', owed };
      st.phase = 'discard';
      for (const [i, n] of Object.entries(owed)) log(st, `${st.players[i].name} must discard ${n}.`, +i);
    } else st.phase = 'rat';
  } else {
    produce(st, roll);
    st.phase = 'main';
  }
}

/* ---------- Actions ---------- */
const fail = (error) => ({ ok: false, error });
const OK = { ok: true };

export function act(st, a) {
  if (st.phase === 'over') return fail('The game is over.');
  const p = a.player ?? st.current;
  const res = dispatch(st, a, p);
  if (res.ok) { updateAwards(st); checkWin(st); }
  return res;
}

function dispatch(st, a, p) {
  const pl = st.players[p];
  if (!pl) return fail('No such player.');
  const mine = p === st.current;
  switch (a.type) {
    case 'setupTenement': {
      if (st.phase !== 'setup' || st.setup.step !== 'tenement' || !mine) return fail('Not time to place a Tenement.');
      if (!canTenementAt(st, p, a.vertex, true)) return fail('A Tenement needs an open corner, not next to another building.');
      st.buildings[a.vertex] = { owner: p, type: 'tenement', hideout: false };
      st.setup.vertex = a.vertex; st.setup.step = 'sidewalk';
      const second = st.setup.idx >= st.players.length;
      if (second) {
        const got = emptyHand();
        for (const h of st.vertices[a.vertex].hexes) { const r = st.hexes[h].res; if (r) { addCard(st, p, r); got[r]++; } }
        log(st, `${pl.name} places a Tenement and collects ${fmtCards(got)}.`, p);
      } else log(st, `${pl.name} places a Tenement.`, p);
      return OK;
    }
    case 'setupSidewalk': {
      if (st.phase !== 'setup' || st.setup.step !== 'sidewalk' || !mine) return fail('Not time to place a Sidewalk.');
      if (!canSidewalkAt(st, p, a.edge)) return fail('The Sidewalk must touch the Tenement you just placed.');
      st.roads[a.edge] = p;
      log(st, `${pl.name} lays a Sidewalk.`, p);
      st.setup.idx++; st.setup.step = 'tenement'; st.setup.vertex = null;
      if (st.setup.idx >= st.setup.order.length) {
        st.phase = 'roll';
        log(st, 'Setup is done. The game begins.');
        st.turn = 0;
        beginTurn(st, 0);
      } else st.current = st.setup.order[st.setup.idx];
      return OK;
    }
    case 'roll': {
      if (st.phase !== 'roll' || !mine) return fail('Not time to roll.');
      let dice;
      if (a.dice && st.options.allowForcedDice) dice = a.dice;
      else dice = [1 + randInt(st, 6), 1 + randInt(st, 6)];
      doRoll(st, dice);
      return OK;
    }
    case 'discard': {
      if (st.phase !== 'discard') return fail('Nobody needs to discard.');
      const owe = st.pending.owed[p];
      if (!owe) return fail(`${pl.name} doesn't need to discard.`);
      const c = a.cards || {};
      const n = RES.reduce((s, r) => s + (c[r] || 0), 0);
      if (n !== owe) return fail(`Discard exactly ${owe}.`);
      if (!RES.every((r) => (c[r] || 0) >= 0 && pl.hand[r] >= (c[r] || 0))) return fail('You don\'t have those cards.');
      pay(st, p, c);
      delete st.pending.owed[p];
      log(st, `${pl.name} discards ${fmtCards(c)}.`, p);
      if (!Object.keys(st.pending.owed).length) { st.pending = null; st.phase = 'rat'; }
      return OK;
    }
    case 'moveRat': {
      if (st.phase !== 'rat' || !mine) return fail('Not time to move The Rat.');
      if (a.hex === st.rat || !st.hexes[a.hex]) return fail('Move The Rat to a different space.');
      const r = ratAndSteal(st, p, a.hex, a.victim, 'rat7');
      if (!r.ok) return r;
      st.phase = 'main';
      return OK;
    }
    case 'build': return build(st, p, a);
    case 'bankTrade': {
      if (st.phase !== 'main' || !mine) return fail('Trade after you roll, on your turn.');
      const rate = tradeRate(st, p, a.give);
      if (!RES.includes(a.give) || !RES.includes(a.get) || a.give === a.get) return fail('Pick two different resources.');
      if (pl.hand[a.give] < rate) return fail(`You need ${rate} ${RES_NAME[a.give]}.`);
      if (st.bank[a.get] < 1) return fail(`The bank is out of ${RES_NAME[a.get]}.`);
      pl.hand[a.give] -= rate; st.bank[a.give] += rate;
      addCard(st, p, a.get);
      log(st, `${pl.name} trades ${rate} ${RES_NAME[a.give]} for 1 ${RES_NAME[a.get]}.`, p);
      return OK;
    }
    case 'playerTrade': {
      if (st.phase !== 'main' || !mine) return fail('Trade after you roll, on your turn.');
      const o = st.players[a.other];
      if (!o || a.other === p) return fail('Pick another player.');
      const give = a.give || {}, get = a.get || {};
      const ng = RES.reduce((s, r) => s + (give[r] || 0), 0), nr = RES.reduce((s, r) => s + (get[r] || 0), 0);
      if (!ng || !nr) return fail('Both sides need to give something.');
      if (RES.some((r) => (give[r] || 0) > 0 && (get[r] || 0) > 0)) return fail('Don\'t trade a resource for itself.');
      if (!RES.every((r) => pl.hand[r] >= (give[r] || 0))) return fail(`${pl.name} doesn't have those cards.`);
      if (!RES.every((r) => o.hand[r] >= (get[r] || 0))) return fail(`${o.name} doesn't have those cards.`);
      for (const r of RES) { pl.hand[r] += (get[r] || 0) - (give[r] || 0); o.hand[r] += (give[r] || 0) - (get[r] || 0); }
      for (const r of RES) { emit({ r, n: give[r] || 0, from: { p }, to: { p: a.other }, trade: true }); emit({ r, n: get[r] || 0, from: { p: a.other }, to: { p }, trade: true }); }
      log(st, `${pl.name} trades ${fmtCards(give)} to ${o.name} for ${fmtCards(get)}.`, p);
      return OK;
    }
    case 'offerTrade': {
      // An open offer: to everyone, or to the players named in a.to. They answer in turn order.
      if (st.phase !== 'main' || !mine) return fail('Offer trades after you roll, on your turn.');
      const give = cleanCards(a.give), get = cleanCards(a.get);
      const ng = RES.reduce((s, r) => s + give[r], 0), nr = RES.reduce((s, r) => s + get[r], 0);
      if (!ng || !nr) return fail('Both sides need to give something.');
      if (RES.some((r) => give[r] > 0 && get[r] > 0)) return fail('Don\'t trade a resource for itself.');
      if (!RES.every((r) => pl.hand[r] >= give[r])) return fail(`${pl.name} doesn't have those cards.`);
      const order = st.players.map((_, i) => (p + 1 + i) % st.players.length).filter((i) => i !== p);
      const to = a.to ? order.filter((i) => a.to.includes(i)) : order;
      if (!to.length) return fail('Offer it to someone.');
      st.pending = { kind: 'offer', from: p, give, get, to, answers: {} };
      st.phase = 'offer';
      st.stats.offers = (st.stats.offers || 0) + 1;
      const who = to.length === st.players.length - 1 && to.length > 1 ? 'the room' : to.map((i) => st.players[i].name).join(' and ');
      log(st, `${pl.name} offers ${who} ${fmtCards(give)} for ${fmtCards(get)}.`, p);
      return OK;
    }
    case 'answerOffer': {
      if (st.phase !== 'offer' || st.pending.choose || waitingOn(st) !== p) return fail('No offer to answer.');
      const o = st.pending;
      if (a.yes && !RES.every((r) => pl.hand[r] >= o.get[r])) return fail('You don\'t have those cards.');
      o.answers[p] = !!a.yes;
      log(st, a.yes ? `${pl.name} is in.` : `${pl.name} passes.`, p);
      if (o.to.every((i) => i in o.answers)) {
        const yes = o.to.filter((i) => o.answers[i]);
        if (!yes.length) { log(st, `Nobody takes ${st.players[o.from].name}'s offer.`, o.from); st.pending = null; st.phase = 'main'; }
        else if (yes.length === 1) closeOffer(st, yes[0]);
        else o.choose = yes;
      }
      return OK;
    }
    case 'closeOffer': {
      if (st.phase !== 'offer' || !st.pending.choose || p !== st.pending.from) return fail('No offer to close.');
      if (a.with === null || a.with === undefined) { log(st, `${pl.name} calls the deal off.`, p); st.pending = null; st.phase = 'main'; return OK; }
      if (!st.pending.choose.includes(a.with)) return fail('Pick a player who said yes.');
      closeOffer(st, a.with);
      return OK;
    }
    case 'playFavor': return playFavor(st, p, a);
    case 'freeSidewalk': {
      if (st.phase !== 'roadwork' || !mine) return fail('No free Sidewalks to place.');
      if (count(st, p, 'sidewalk') >= LIMITS.sidewalk) return fail('You have no Sidewalks left.');
      if (!canSidewalkAt(st, p, a.edge)) return fail('A Sidewalk must connect to your own Sidewalks or buildings.');
      st.roads[a.edge] = p;
      st.pending.left--;
      log(st, `${pl.name} lays a free Sidewalk.`, p);
      if (st.pending.left <= 0 || !legalSidewalks(st, p).length || count(st, p, 'sidewalk') >= LIMITS.sidewalk) { st.phase = st.pending.back; st.pending = null; }
      return OK;
    }
    case 'endRoadwork': {
      if (st.phase !== 'roadwork' || !mine) return fail('No free Sidewalks to place.');
      st.phase = st.pending.back; st.pending = null;
      return OK;
    }
    case 'grant': {
      if (st.phase !== 'grant') return fail('No grant to take.');
      if (!st.pending.players.includes(p)) return fail(`${pl.name} doesn't get the grant.`);
      if (!RES.includes(a.res)) return fail('Pick a resource.');
      if (st.bank[a.res] < 1) return fail(`The bank is out of ${RES_NAME[a.res]}.`);
      addCard(st, p, a.res);
      log(st, `${pl.name} takes 1 ${RES_NAME[a.res]} from the Neighborhood grant.`, p);
      st.pending.players = st.pending.players.filter((x) => x !== p);
      if (!st.pending.players.length) { st.phase = st.pending.back; st.pending = null; }
      return OK;
    }
    case 'endTurn': {
      if (st.phase !== 'main' || !mine) return fail('Roll first.');
      beginTurn(st, (p + 1) % st.players.length);
      return OK;
    }
    default: return fail('Unknown action.');
  }
}

function cleanCards(c = {}) { const h = emptyHand(); for (const r of RES) h[r] = Math.max(0, Math.floor(+c[r] || 0)); return h; }
function closeOffer(st, other) {
  const o = st.pending, pl = st.players[o.from], ot = st.players[other];
  st.pending = null; st.phase = 'main';
  if (!RES.every((r) => pl.hand[r] >= o.give[r]) || !RES.every((r) => ot.hand[r] >= o.get[r])) { log(st, 'The deal falls through.'); return; }
  for (const r of RES) { pl.hand[r] += o.get[r] - o.give[r]; ot.hand[r] += o.give[r] - o.get[r]; }
  for (const r of RES) { emit({ r, n: o.give[r], from: { p: o.from }, to: { p: other }, trade: true }); emit({ r, n: o.get[r], from: { p: other }, to: { p: o.from }, trade: true }); }
  st.stats.offersTaken = (st.stats.offersTaken || 0) + 1;
  log(st, `${pl.name} trades ${fmtCards(o.give)} to ${ot.name} for ${fmtCards(o.get)}.`, o.from);
}

// Who has wronged whom: st.wrongs[victim][culprit]. Public: everyone saw it happen. Bots hold grudges with it.
function wrong(st, victim, culprit, n = 1) {
  if (victim === culprit || victim === undefined || victim === null) return;
  if (!st.wrongs) st.wrongs = st.players.map(() => st.players.map(() => 0));
  st.wrongs[victim][culprit] += n;
}
export function wrongsBy(st, victim, culprit) { return st.wrongs ? st.wrongs[victim][culprit] : 0; }

function ratAndSteal(st, p, hexId, victim, via) {
  const targets = stealTargets(st, p, hexId, via);
  if (targets.length && !targets.includes(victim)) return fail('Pick a player there to steal from.');
  st.rat = hexId;
  log(st, `${st.players[p].name} moves The Rat to ${st.hexes[hexId].name}.`, p);
  if (targets.length) {
    const r = steal(st, p, victim);
    if (r) { wrong(st, victim, p); log(st, `${st.players[p].name} steals a card from ${st.players[victim].name}.`, p); }
  }
  heatLands(st, p, hexId, 'rat');
  return OK;
}

function build(st, p, a) {
  const pl = st.players[p];
  if (st.phase !== 'main' || p !== st.current) return fail('Build after you roll, on your turn.');
  const kind = a.kind;
  if (!COSTS[kind]) return fail('Unknown build.');
  const c = cost(st, kind);
  if (!hasAll(pl.hand, c)) return fail(`Not enough cards for a ${BUILD_NAME[kind]}.`);
  switch (kind) {
    case 'sidewalk':
      if (count(st, p, 'sidewalk') >= LIMITS.sidewalk) return fail('You have no Sidewalks left.');
      if (!canSidewalkAt(st, p, a.edge)) return fail('A Sidewalk must connect to your own Sidewalks or buildings.');
      pay(st, p, c); st.roads[a.edge] = p;
      log(st, `${pl.name} builds a Sidewalk.`, p);
      return OK;
    case 'tenement':
      if (count(st, p, 'tenement') >= LIMITS.tenement) return fail('You have no Tenements left. Upgrade one to a Neighborhood.');
      if (!canTenementAt(st, p, a.vertex)) return fail('A Tenement needs an open corner on your Sidewalk, not next to another building.');
      pay(st, p, c); st.buildings[a.vertex] = { owner: p, type: 'tenement', hideout: false };
      log(st, `${pl.name} builds a Tenement.`, p);
      return OK;
    case 'neighborhood': {
      const b = st.buildings[a.vertex];
      if (!b || b.owner !== p || b.type !== 'tenement') return fail('Pick one of your Tenements to upgrade.');
      if (count(st, p, 'neighborhood') >= LIMITS.neighborhood) return fail('You have no Neighborhoods left.');
      pay(st, p, c); b.type = 'neighborhood';
      log(st, `${pl.name} upgrades a Tenement to a Neighborhood.`, p);
      return OK;
    }
    case 'favor': {
      if (!st.favorDeck.length) return fail('The Favors deck is empty.');
      pay(st, p, c);
      const type = st.favorDeck.pop();
      pl.favors.push({ type, turn: st.turn });
      log(st, `${pl.name} buys a Favor.`, p);
      return OK;
    }
    case 'hideout': {
      if (st.options.noHideouts) return fail('Hideouts are off in this game.');
      const b = st.buildings[a.vertex];
      if (!b || b.owner !== p) return fail('Build a Hideout on your own Tenement or Neighborhood.');
      if (b.hideout) return fail('That building already has a Hideout.');
      if (count(st, p, 'hideout') >= LIMITS.hideout) return fail('Two Hideouts per player.');
      pay(st, p, c, a.extra); b.hideout = true;
      st.stats.hideoutsBuilt[p]++;
      log(st, `${pl.name} opens a Hideout.`, p);
      return OK;
    }
    case 'protection': {
      if (protectionOf(st, p)) return fail('You can protect one space at a time.');
      const h = st.hexes[a.hex];
      if (!h || !h.res || !ownersOnHex(st, a.hex).includes(p)) return fail('Protect a space where you have a building.');
      pay(st, p, c);
      st.protection.push({ owner: p, hex: a.hex, until: st.round + PROTECTION_ROUNDS });
      st.stats.protections[p]++;
      log(st, `${pl.name} buys Protection on ${h.name} for ${PROTECTION_ROUNDS} rounds.`, p);
      return OK;
    }
  }
  return fail('Unknown build.');
}

function playFavor(st, p, a) {
  const pl = st.players[p];
  const idx = pl.favors.findIndex((f, i) => f.type === a.card && canPlayFavor(st, p, i));
  if (idx < 0) {
    if (st.current !== p || !(st.phase === 'roll' || st.phase === 'main')) return fail('Play a Favor on your turn.');
    if (pl.playedFavor) return fail('One Favor per turn.');
    if (pl.favors.some((f) => f.type === a.card)) return fail('You can\'t play a Favor on the turn you bought it.');
    return fail('You don\'t have that Favor.');
  }
  switch (a.card) {
    case 'hit': {
      if (a.mode === 'rat') {
        if (a.hex === st.rat || !st.hexes[a.hex]) return fail('Move The Rat to a different space.');
        const t = stealTargets(st, p, a.hex, 'hitRat');
        if (t.length && !t.includes(a.victim)) return fail('Pick a player there to steal from.');
        log(st, `${pl.name} calls in a Hit on The Rat.`, p);
        ratAndSteal(st, p, a.hex, a.victim, 'hitRat');
        st.stats.hitsRat[p]++;
      } else if (a.mode === 'space') {
        const h = st.hexes[a.hex];
        if (!h || !h.res) return fail('Hit a space that produces.');
        if (hexProtection(st, a.hex).length) { return fail(`${h.name} is Protected.`); }
        if (hexHit(st, a.hex)) return fail(`${h.name} is already Hit.`);
        const t = stealTargets(st, p, a.hex, 'hitSpace');
        if (t.length && !t.includes(a.victim)) return fail('Pick a player there to steal from.');
        st.hits.push({ hex: a.hex, by: p, until: pl.turnNo + 2 });
        for (const o of ownersOnHex(st, a.hex)) wrong(st, o, p);
        log(st, `${pl.name} calls in a Hit on ${h.name}. It produces nothing until ${pl.name}'s second turn from now.`, p);
        if (t.length) { steal(st, p, a.victim); wrong(st, a.victim, p); log(st, `${pl.name} steals a card from ${st.players[a.victim].name}.`, p); }
        heatLands(st, p, a.hex, 'hit');
        st.stats.hitsSpace[p]++;
      } else return fail('Choose: Hit on The Rat, or Hit a space.');
      pl.hitsPlayed++; st.stats.hits[p]++;
      break;
    }
    case 'roadwork': {
      if (!legalSidewalks(st, p).length || count(st, p, 'sidewalk') >= LIMITS.sidewalk) return fail('There\'s nowhere to build a Sidewalk.');
      st.pending = { kind: 'roadwork', left: 2, back: st.phase };
      st.phase = 'roadwork';
      log(st, `${pl.name} plays Roadwork: 2 free Sidewalks.`, p);
      break;
    }
    case 'noshow': {
      const take = a.take || [];
      if (take.length !== 2 || !take.every((r) => RES.includes(r))) return fail('Pick 2 resources.');
      const need = emptyHand(); take.forEach((r) => need[r]++);
      if (!RES.every((r) => st.bank[r] >= need[r])) return fail('The bank doesn\'t have those.');
      take.forEach((r) => addCard(st, p, r));
      log(st, `${pl.name} plays No-Show Job and takes ${fmtCards(need)}.`, p);
      break;
    }
    case 'shakedown': {
      if (!RES.includes(a.res)) return fail('Name a resource.');
      let total = 0;
      for (const o of st.players) {
        if (o.id === p) continue;
        const n = o.hand[a.res];
        o.hand[a.res] = 0; pl.hand[a.res] += n; total += n;
        if (n) wrong(st, o.id, p, n >= 3 ? 2 : 1);
      }
      log(st, `${pl.name} plays Shakedown on ${RES_NAME[a.res]} and collects ${total}.`, p);
      break;
    }
    default: return fail('That Favor can\'t be played.');
  }
  pl.favors.splice(idx, 1);
  pl.playedFavor = true;
  return OK;
}

/* ---------- Who acts next ---------- */
// The player whose input the game is waiting on (for pass screens and bots).
export function waitingOn(st) {
  if (st.phase === 'over') return null;
  if (st.phase === 'discard') return Number(Object.keys(st.pending.owed)[0]);
  if (st.phase === 'grant') return st.pending.players[0];
  if (st.phase === 'offer') { const o = st.pending; return o.choose ? o.from : o.to.find((i) => !(i in o.answers)); }
  return st.current;
}

export function clone(st) { return JSON.parse(JSON.stringify(st)); }

// For the browser tests only.
export const _internal = { beginTurn, beginRound, applyHeadline, produce, longestWalk, refillHeadlines };

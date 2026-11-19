// Seeded, crypto-grade random numbers.
//
// The game core needs randomness that is BOTH unbiased/unpredictable AND
// reproducible from a seed (so a game is initial state + seed + command log).
// We use the ChaCha20 block function as a deterministic random bit generator:
// the seed is mixed into a 256-bit key, and each named stream ("dice",
// "world", "flavor") gets its own nonce, so drawing flavor text never shifts
// the dice. Dice values use rejection sampling, so every face of a dN is
// exactly equally likely.
//
// The free-roll dice tray (outside the game core) uses the browser's
// crypto.getRandomValues directly; see cryptoDie().

const SIGMA = [0x61707865, 0x3320646e, 0x79622d32, 0x6b206574];

function rotl(v, c) { return ((v << c) | (v >>> (32 - c))) >>> 0; }

function quarter(x, a, b, c, d) {
  x[a] = (x[a] + x[b]) >>> 0; x[d] = rotl(x[d] ^ x[a], 16);
  x[c] = (x[c] + x[d]) >>> 0; x[b] = rotl(x[b] ^ x[c], 12);
  x[a] = (x[a] + x[b]) >>> 0; x[d] = rotl(x[d] ^ x[a], 8);
  x[c] = (x[c] + x[d]) >>> 0; x[b] = rotl(x[b] ^ x[c], 7);
}

function chachaBlock(key, counter, nonce) {
  const s = [...SIGMA, ...key, counter >>> 0, ...nonce];
  const x = s.slice();
  for (let i = 0; i < 10; i++) {
    quarter(x, 0, 4, 8, 12); quarter(x, 1, 5, 9, 13); quarter(x, 2, 6, 10, 14); quarter(x, 3, 7, 11, 15);
    quarter(x, 0, 5, 10, 15); quarter(x, 1, 6, 11, 12); quarter(x, 2, 7, 8, 13); quarter(x, 3, 4, 9, 14);
  }
  return x.map((v, i) => (v + s[i]) >>> 0);
}

// Mix an arbitrary string into n 32-bit words (not a password hash; the seed
// is public by design, ChaCha supplies the quality).
export function mixWords(str, n) {
  const out = [];
  let h1 = 0x9e3779b9, h2 = 0x85ebca6b, h3 = 0xc2b2ae35, h4 = 0x27d4eb2f;
  for (let i = 0; i < str.length; i++) {
    const k = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ k, 0x85ebca77) >>> 0; h2 = Math.imul(h2 ^ h1, 0xc2b2ae3d) >>> 0;
    h3 = Math.imul(h3 ^ h2, 0x27d4eb2f) >>> 0; h4 = Math.imul(h4 ^ h3, 0x165667b1) >>> 0;
  }
  let a = h1, b = h2;
  for (let i = 0; i < n; i++) {
    a = Math.imul(a ^ (a >>> 16), 0x7feb352d) >>> 0; a = Math.imul(a ^ (a >>> 15), 0x846ca68b) >>> 0;
    a = (a ^ (a >>> 16) ^ b ^ (i * 0x9e3779b9)) >>> 0;
    b = (b + a + h3 + h4) >>> 0;
    out.push(a);
  }
  return out;
}

const cache = new Map(); // `${seed}|${stream}|${block}` -> words (small LRU)

function blockFor(seed, stream, blockIdx) {
  const id = `${seed}|${stream}|${blockIdx}`;
  let b = cache.get(id);
  if (!b) {
    b = chachaBlock(mixWords('key:' + seed, 8), blockIdx, mixWords('nonce:' + stream, 3));
    cache.set(id, b);
    if (cache.size > 512) cache.delete(cache.keys().next().value);
  }
  return b;
}

// An Rng reads and advances a counter object stored in game state:
//   state.rng = { seed, pos: { dice: 0, world: 0, flavor: 0 } }
export class Rng {
  constructor(rngState, stream) {
    this.st = rngState; this.stream = stream;
    if (this.st.pos[stream] == null) this.st.pos[stream] = 0;
  }
  u32() {
    const p = this.st.pos[this.stream]++;
    return blockFor(this.st.seed, this.stream, Math.floor(p / 16))[p % 16];
  }
  // Unbiased integer in [0, n) via rejection sampling.
  int(n) {
    if (n <= 0) throw new Error('int(n) needs n > 0');
    const limit = Math.floor(0x100000000 / n) * n;
    let u;
    do { u = this.u32(); } while (u >= limit);
    return u % n;
  }
  die(sides) { return this.int(sides) + 1; }
  float() { return this.u32() / 0x100000000; }
  chance(p) { return this.float() < p; }
  pick(arr) { return arr[this.int(arr.length)]; }
  weighted(items, w = (x) => x.weight ?? 1) {
    const total = items.reduce((s, x) => s + Math.max(0, w(x)), 0);
    if (total <= 0) return items[0];
    let r = this.float() * total;
    for (const x of items) { r -= Math.max(0, w(x)); if (r < 0) return x; }
    return items[items.length - 1];
  }
  shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = this.int(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
}

export function newRngState(seed) { return { seed: String(seed), pos: { dice: 0, world: 0, flavor: 0 } }; }

export function randomSeed() {
  const b = new Uint32Array(2);
  globalThis.crypto.getRandomValues(b);
  return (b[0].toString(36) + b[1].toString(36)).slice(0, 10).toUpperCase();
}

export function dailySeed(date = new Date()) {
  return 'DAY-' + date.toISOString().slice(0, 10);
}

// Free-roll die for the dice tray: browser CSPRNG with rejection sampling.
export function cryptoDie(sides) {
  const limit = Math.floor(0x100000000 / sides) * sides;
  const b = new Uint32Array(1);
  do { globalThis.crypto.getRandomValues(b); } while (b[0] >= limit);
  return (b[0] % sides) + 1;
}

// Roll an expression like {count, sides, mod, mode:'adv'|'dis'|null} using a die function.
export function rollExpr({ count = 1, sides = 20, mod = 0, mode = null }, die) {
  if (sides === 20 && count === 1 && mode) {
    const a = die(20), b = die(20);
    const kept = mode === 'adv' ? Math.max(a, b) : Math.min(a, b);
    return { dice: [a, b], kept: [kept], total: kept + mod, mod, sides, count, mode };
  }
  const dice = Array.from({ length: count }, () => die(sides));
  return { dice, kept: dice, total: dice.reduce((s, x) => s + x, 0) + mod, mod, sides, count, mode: null };
}

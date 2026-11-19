import { test, assert, eq } from './t.mjs';
import { Rng, newRngState, cryptoDie } from '../core/rng.js';
import { mod, d20Test, tierOf, derive, newRuntime, rest, levelUp, spendSlot, concentrationCheck, applyDamage, slotsLeft } from '../core/rules.js';
import { encryptJSON, decryptJSON, ENVELOPE_VERSION, b64, unb64 } from '../core/crypto.js';
import { validateCampaign, validatePack, checkMystery } from '../core/validate.js';
import { validateSheet, autoFill } from '../core/characters.js';
import { unlockWithPasskey } from '../core/packs.js';
import { interpret } from '../core/lexicon.js';
import { MemoryAdapter, Store, migrate } from '../core/storage.js';
import { loadData } from './harness.mjs';
import { dummyPack, TEST_PASSKEY } from './fixtures.mjs';

const data = loadData();
const CRIT = { 4: 16.27, 6: 20.52, 8: 24.32, 10: 27.88, 12: 31.26, 20: 43.82, 100: 148.23 }; // chi-square, p = 0.001

function chi(counts, n) { const e = n / counts.length; return counts.reduce((s, c) => s + (c - e) ** 2 / e, 0); }

test('RNG: seeded dice are unbiased (chi-square, every die)', () => {
  const out = {};
  for (const sides of [4, 6, 8, 10, 12, 20, 100]) {
    const r = new Rng(newRngState('chi-' + sides), 'dice');
    const N = sides * 2000; const counts = new Array(sides).fill(0);
    for (let i = 0; i < N; i++) { const v = r.die(sides); assert(v >= 1 && v <= sides, 'out of range'); counts[v - 1]++; }
    const x = chi(counts, N); out['d' + sides] = +x.toFixed(1);
    assert(x < CRIT[sides], `d${sides} chi-square ${x.toFixed(2)} exceeds ${CRIT[sides]}`);
  }
  return out;
});
test('RNG: device dice (dice tray) are unbiased', () => {
  const out = {};
  for (const sides of [6, 20, 100]) { const N = sides * 1500; const c = new Array(sides).fill(0); for (let i = 0; i < N; i++) c[cryptoDie(sides) - 1]++; const x = chi(c, N); out['d' + sides] = +x.toFixed(1); assert(x < CRIT[sides], `crypto d${sides} chi ${x}`); }
  return out;
});
test('RNG: rejection sampling (no modulo bias, rejects the top band)', () => {
  // Fake a stream that returns values in the rejected zone first.
  const st = newRngState('x'); const r = new Rng(st, 'dice');
  const vals = [0xffffffff, 0xfffffffe, 7]; let i = 0; r.u32 = () => vals[i++];
  eq(r.int(10), 7, 'should skip rejected values (both are above the largest multiple of 10)'); eq(i, 3, 'should have consumed three draws');
});
test('RNG: same seed, same stream; streams are independent', () => {
  const a = new Rng(newRngState('S'), 'dice'), b = new Rng(newRngState('S'), 'dice');
  for (let i = 0; i < 50; i++) eq(a.u32(), b.u32());
  const st = newRngState('S'); const w = new Rng(st, 'world'); const d = new Rng(st, 'dice');
  const first = d.u32(); w.u32(); w.u32();
  const st2 = newRngState('S'); const d2 = new Rng(st2, 'dice'); eq(d2.u32(), first, 'world draws must not shift dice');
});

test('Rules: modifiers, advantage, disadvantage, tiers', () => {
  eq(mod(10), 0); eq(mod(17), 3); eq(mod(8), -1); eq(mod(1), -5); eq(mod(20), 5);
  const fake = (seq) => ({ die: () => seq.shift() });
  let r = d20Test({ bonus: 3, mode: 'adv', rng: fake([4, 17]) }); eq(r.nat, 17); eq(r.total, 20);
  r = d20Test({ bonus: 3, mode: 'dis', rng: fake([4, 17]) }); eq(r.nat, 4);
  r = d20Test({ bonus: 0, rng: fake([1, 15]), rerollOnes: true }); eq(r.nat, 15, 'halfling luck rerolls a 1');
  eq(tierOf({ nat: 20, total: 5 }, 30), 'critSuccess'); eq(tierOf({ nat: 1, total: 30 }, 5), 'critFail');
  eq(tierOf({ nat: 10, total: 19 }, 14), 'successBig'); eq(tierOf({ nat: 10, total: 14 }, 14), 'success');
  eq(tierOf({ nat: 10, total: 13 }, 14), 'fail'); eq(tierOf({ nat: 3, total: 9 }, 14), 'failBig');
});
test('Rules: level-up math, slots, and class features for all five classes', () => {
  const byId = Object.fromEntries(data.sheets.map((s) => [s.id, s]));
  const hilda = [1, 2, 3, 4, 5].map((l) => derive(byId.hilda, data.srd, l));
  eq(hilda.map((d) => d.hpMax).join(','), '13,22,31,40,49', 'Hilda HP'); eq(hilda[0].ac, 19, 'Hilda AC'); eq(hilda[0].attacks[0].toHit, 5, 'Hilda longsword');
  assert(hilda[1].has('actionSurge') && !hilda[0].has('actionSurge'), 'Action Surge at 2');
  assert(hilda[4].has('extraAttack'), 'Extra Attack at 5'); eq(hilda[4].pb, 3, 'proficiency +3 at 5');
  const sorrel = [1, 2, 3, 4, 5].map((l) => derive(byId.sorrel, data.srd, l));
  eq(sorrel.map((d) => d.hpMax).join(','), '8,14,20,26,32'); eq(sorrel[0].ac, 12); eq(sorrel[0].mageArmorAC, 15); eq(sorrel[0].spellAttack, 5, 'Fire Bolt +5');
  assert(sorrel[1].expertise.includes('investigation'), 'Scholar expertise at 2');
  eq(JSON.stringify(sorrel.map((d) => d.slots)), JSON.stringify([[2], [3], [4, 2], [4, 3], [4, 3, 2]]), 'full caster slots');
  const kes = [1, 3, 5].map((l) => derive(byId.kestrel, data.srd, l)); eq(kes.map((d) => d.sneakDice).join(','), '1,2,3', 'sneak attack dice');
  assert(derive(byId.kestrel, data.srd, 2).has('cunningAction'), 'Cunning Action at 2');
  const bran = derive(byId.bran, data.srd, 3); assert(bran.has('discipleOfLife') && bran.prepared.includes('cureWounds') && bran.prepared.includes('bless'), 'Life domain at 3');
  assert(derive(byId.bran, data.srd, 2).resources.channelDivinity.max === 2, 'Channel Divinity at 2');
  const gr = derive(byId.grushka, data.srd, 2); assert(gr.has('jackOfAllTrades'), 'Jack of All Trades at 2'); eq(gr.resources.bardicInspiration.max, 3, 'inspiration = CHA mod');
  eq(derive(byId.grushka, data.srd, 5).inspireDie, 8, 'd8 inspiration at 5');
  eq(derive(byId.rook, data.srd, 3).critRange, 19, 'Improved Critical');
  // level up runtime
  const rt = newRuntime(byId.bran, data.srd, 1); rt.hp = 5;
  const res = levelUp(rt, data.srd, 2); eq(rt.level, 2); assert(rt.hp > 5, 'HP rises on level up'); assert(res.gained.some((f) => f.id === 'channelDivinity'));
});
test('Rules: spell slots, concentration, rests', () => {
  const s = data.sheets.find((x) => x.id === 'sorrel'); const d = derive(s, data.srd, 3); const rt = newRuntime(s, data.srd, 3);
  eq(spendSlot(rt, d, 1), 1); eq(spendSlot(rt, d, 2), 2); eq(slotsLeft(rt, d).join(','), '3,1');
  rt.concentration = 'invisibility';
  const always = { die: () => 1 }; assert(!concentrationCheck(rt, d, 30, always), 'concentration should break on a 1 vs DC 15'); eq(rt.concentration, null);
  rt.hp = 2; rest(rt, d, 'short', always); assert(rt.hp > 2, 'short rest heals some');
  rt.res.arcaneRecovery = 0; rt.slotsUsed = [4, 2]; rest(rt, d, 'short', always); assert(rt.slotsUsed[0] < 4 || rt.slotsUsed[1] < 2, 'arcane recovery');
  rest(rt, d, 'long', always); eq(rt.hp, d.hpMax); eq(rt.slotsUsed.join(','), '0,0');
  const rt2 = newRuntime(s, data.srd, 3); rt2.lattice = 5; const dmg = applyDamage(rt2, derive(s, data.srd, 3), 8, 'slashing', always); eq(dmg.soaked, 5, 'ward lattice soaks first');
});
test('Roster: every preloaded character passes SRD validation at levels 1-5', () => {
  const bad = {};
  for (const s of data.sheets) { const e = validateSheet(s, data.srd); if (e.length) bad[s.id] = e; }
  eq(Object.keys(bad).length, 0, JSON.stringify(bad));
  eq(data.sheets.length, 10, 'ten public characters');
  for (const s of data.sheets) { const n = Object.values(s.banter).flat().length; assert(n >= 12, `${s.id} has ${n} banter lines`); assert(s.backstory && s.role && s.quirk, `${s.id} needs backstory, role, quirk`); }
  return { characters: data.sheets.length };
});
test('Roster: auto-fill builds a balanced party', () => {
  const party = autoFill([data.sheets.find((s) => s.id === 'zeph')], data.sheets, 4, null);
  assert(party.some((c) => c.role === 'tank'), 'has a front-liner'); assert(party.some((c) => ['healer', 'support'].includes(c.role)), 'has healer or support');
});

test('Validator: every campaign passes', () => {
  const out = {};
  for (const c of Object.values(data.campaigns)) { const r = validateCampaign(c, data); eq(r.errors.length, 0, `${c.id}: ${r.errors.join('; ')}`); out[c.id] = c.status; }
  return out;
});
test('Validator: catches broken campaigns (dead ends, missing fail-forward, missing companion fallback)', () => {
  const c = JSON.parse(JSON.stringify(data.campaigns.hollowtooth));
  const sc = c.chapters[0].scenes.c1_trail;
  sc.choices = [{ id: 'x', label: 'Big friend only', companionRequest: true, requires: { companionSize: 'L' }, check: { skill: 'athletics', dc: 10, tiers: { success: { text: ['ok'] } } }, next: 'nowhere' }];
  const r = validateCampaign(c, data);
  assert(r.errors.some((e) => /fail/.test(e)), 'should require a failure outcome');
  assert(r.errors.some((e) => /non-companion fallback/.test(e)), 'should require a companion fallback');
  assert(r.errors.some((e) => /does not exist|unreachable/.test(e)), 'should catch a broken link');
});
test('Mystery: every culprit and clue layout is solvable', () => {
  const c = data.campaigns.hollowtooth; const errs = checkMystery(c, null); eq(errs.length, 0, errs.join('; '));
  return { culprits: c.slots.culprit.variants.length, motives: c.slots.motive.variants.length, layouts: c.slots.clueSpots.variants.length };
});
test('Pack validator: dummy pack is valid; broken pack is rejected', () => {
  const ctx = { srd: data.srd, campaigns: data.campaigns, rosterIds: data.sheets.map((s) => s.id) };
  eq(validatePack(dummyPack(), ctx).errors.length, 0, JSON.stringify(validatePack(dummyPack(), ctx).errors));
  const bad = dummyPack(); bad.companions[0].owner = 'nobody'; bad.hooks[0].scenes.noSuchScene = {};
  assert(validatePack(bad, ctx).errors.length >= 2);
});

test('Crypto: envelope round-trip, wrong passkey, tampering, version check', async () => {
  const obj = { hello: 'world', n: [1, 2, 3] };
  const env = await encryptJSON(obj, TEST_PASSKEY);
  eq(env.v, ENVELOPE_VERSION); assert(env.iter >= 600000, 'PBKDF2 iterations'); eq(env.kdf, 'PBKDF2-SHA256');
  eq(unb64(env.salt).length, 16, 'salt 16 bytes'); eq(unb64(env.iv).length, 12, 'iv 12 bytes');
  eq(JSON.stringify(await decryptJSON(env, TEST_PASSKEY)), JSON.stringify(obj));
  let failed = false; try { await decryptJSON(env, 'wrong-passkey'); } catch { failed = true; } assert(failed, 'wrong passkey must fail');
  const ct = unb64(env.ct); ct[5] ^= 1; failed = false; try { await decryptJSON({ ...env, ct: b64(ct) }, TEST_PASSKEY); } catch { failed = true; } assert(failed, 'tampered ciphertext must fail');
  failed = false; try { await decryptJSON({ ...env, v: 99 }, TEST_PASSKEY); } catch { failed = true; } assert(failed, 'unknown version must fail');
  failed = false; try { await decryptJSON({ ...env, iter: 1000 }, TEST_PASSKEY); } catch { failed = true; } assert(failed, 'weak iteration count must fail');
  const env2 = await encryptJSON(obj, TEST_PASSKEY); assert(env2.salt !== env.salt && env2.iv !== env.iv, 'fresh salt and IV each time');
});
test('Packs: unlock flow tries every pack and reports counts only', async () => {
  const env = await encryptJSON(dummyPack(), TEST_PASSKEY);
  const ctx = { srd: data.srd, campaigns: data.campaigns, rosterIds: data.sheets.map((s) => s.id) };
  const none = await unlockWithPasskey('nope', ['p-a'], async () => env, ctx); eq(none.unlocked.length, 0);
  const yes = await unlockWithPasskey(TEST_PASSKEY, ['p-a'], async () => env, ctx); eq(yes.characters, 1); eq(yes.companions, 1);
});
test('Storage: versioned records, migration, export/import, forget pack', async () => {
  const st = new Store(new MemoryAdapter());
  await st.saveSheet({ id: 'a', name: 'A' }); await st.savePack('p-1', { characters: [] }); await st.saveGame('auto', { title: 't', state: { x: 1 }, initOpts: {}, log: [] });
  eq((await st.sheets()).length, 1); eq((await st.packs()).length, 1);
  const ex = await st.exportAll(); assert(!Object.keys(ex.items).some((k) => k.startsWith('pack:')), 'decrypted packs are not exported by default');
  const st2 = new Store(new MemoryAdapter()); eq(await st2.importAll(ex), 2);
  await st.forgetPack('p-1'); eq((await st.packs()).length, 0);
  const old = migrate({ kind: 'save', data: { state: 1 } }); eq(old.v, 2); assert(Array.isArray(old.data.log));
  let threw = false; try { migrate({ v: 99, kind: 'x', data: {} }); } catch { threw = true; } assert(threw, 'newer saves refused');
});
test('Lexicon: free text maps to approaches, spells, items, or nothing', () => {
  const party = data.sheets.slice(0, 2).map((s) => ({ id: s.id, d: derive(s, data.srd, 1) }));
  const ctx = { common: data.common, srd: data.srd, party, items: ['rope'], custom: [] };
  eq(interpret('I lie and tell the guard we are tax inspectors', ctx).approach, 'deceive');
  eq(interpret('sneak around the back', ctx).approach, 'sneak');
  eq(interpret('cast magic missile at the lock', ctx).spell, 'magicMissile');
  eq(interpret('tie the rope to the chimney', ctx).item, 'rope');
  eq(interpret('zzz qqq', ctx), null);
});

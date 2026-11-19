// Test-only fixtures. The dummy pack and passkey here are throwaway test values,
// generated for tests only; they are not the real personal pack.
import { encryptJSON } from '../core/crypto.js';
import { loadData } from './harness.mjs';
import { mergePacks } from '../core/packs.js';
import { completeSheet, extendSrd } from '../core/characters.js';

export const TEST_PASSKEY = 'throwaway-test-passkey-0000';

export function dummyPack() {
  return {
    schema: 'pack', v: 1, id: 'dummy', name: 'Dummy test pack',
    rules: { subclasses: { bard: { testcollege: { name: 'College of Testing', homebrew: true, level: 3, features: [{ id: 'testFeature', level: 3, homebrew: true, name: 'Test Feature', desc: 'Does nothing; used by tests.' }] } } } },
    characters: [{
      id: 'testbard', template: true, name: 'Dummy Testbard', pronouns: 'they', species: 'gnome', class: 'bard', subclass: 'testcollege', background: 'wanderingPlayer',
      skills: ['persuasion', 'deception', 'performance'], weapons: ['dagger'], armor: 'leather', role: 'face',
      cantrips: { 1: ['viciousMockery', 'minorIllusion'] }, spells: { 1: ['healingWord', 'charmPerson', 'sleep', 'heroism'] },
      personality: { bravery: 5, honesty: 5, greed: 5, curiosity: 5, caution: 5, loyalty: 5 },
      banter: { enter: ['Testbard waves at the test runner.', 'Testbard checks the assertions.'], plan: ['"Let us test this."'] }
    }],
    companions: [{ id: 'testbeast', name: 'Test Beast', owner: 'testbard', pronouns: 'it', baseMonster: 'troll', size: 'L', traits: ['regeneration'], weakTo: ['fire'], mount: 2, loyalty: 6,
      banter: { enter: ['Test Beast sniffs the scenery.'], request: ['Test Beast agrees, testily.'], fed: ['Test Beast eats a test sandwich.'], win: ['Test Beast cheers.'] } }],
    hooks: [{ campaign: 'hollowtooth', when: { present: 'testbard' }, titleOverride: 'Test Title Override', chapterTitles: { ch7: 'Test Chapter Override' },
      scenes: { c1_arrive: { append: ['A test line appears because the dummy pack is active.'] },
        c3_ridge: { choices: [{ id: 'testHook', label: 'Run the hook test', approach: 'perform', check: { skill: 'performance', dc: 10, tiers: { success: { text: ['The hook test passes.'], effects: [{ flag: 'hookTested' }] }, fail: { text: ['The hook test fails forward.'], effects: [{ flag: 'hookTested' }, { tension: 1 }] } } } }] } },
      epilogue: { ch7: [{ text: ['Test epilogue line from the dummy pack.'] }] } }],
    presets: [{ id: 'testCrew', name: 'Test Crew', members: ['testbard', 'hilda', 'bran'] }]
  };
}

export async function dummyEnvelope() { return encryptJSON(dummyPack(), TEST_PASSKEY); }

// Data with the dummy pack merged in (as the app does after unlocking).
export function dataWithDummy() {
  const base = loadData();
  const pack = dummyPack();
  const srd = extendSrd(base.srd, pack.rules);
  const merged = mergePacks({ sheets: base.sheets, companions: [], presets: base.presets }, [{ id: 'p-test', content: pack }]);
  return { ...base, srd, sheets: merged.sheets.map((s) => completeSheet(s, srd)), companions: merged.companions, hooks: merged.hooks, presets: merged.presets };
}

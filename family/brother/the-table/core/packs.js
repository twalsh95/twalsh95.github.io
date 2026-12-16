// Packs: versioned bundles of characters, companions, campaign hooks, and preset
// parties. Public packs are plain JSON; private packs are encrypted envelopes
// listed by opaque id only. Unlocked content is stored under a pack namespace.
import { decryptJSON } from './crypto.js';
import { validatePack } from './validate.js';

export const PACK_SCHEMA_VERSION = 1;

// Try a passkey against every bundled encrypted pack.
// fetchEnvelope(id) -> envelope object. Returns { unlocked: [{id, content}], characters, companions }.
export async function unlockWithPasskey(passkey, ids, fetchEnvelope, ctx) {
  const unlocked = [];
  for (const id of ids) {
    let env;
    try { env = await fetchEnvelope(id); } catch { continue; }
    let content;
    try { content = await decryptJSON(env, passkey); } catch { continue; }
    const { errors } = validatePack(content, ctx);
    if (errors.length) throw new Error('A pack unlocked but failed validation: ' + errors[0]);
    unlocked.push({ id, content });
  }
  return {
    unlocked,
    characters: unlocked.reduce((n, p) => n + (p.content.characters?.length || 0), 0),
    companions: unlocked.reduce((n, p) => n + (p.content.companions?.length || 0), 0)
  };
}

// Merge stored packs into the game's catalogs.
export function mergePacks(base, packs) {
  const out = { sheets: [...base.sheets], companions: [...(base.companions || [])], hooks: [], presets: [...(base.presets || [])], packOf: {} };
  for (const { id, content } of packs) {
    for (const c of content.characters || []) { if (!out.sheets.some((s) => s.id === c.id)) { out.sheets.push({ ...c, template: true, pack: id }); out.packOf[c.id] = id; } }
    for (const c of content.companions || []) if (!out.companions.some((x) => x.id === c.id)) out.companions.push({ ...c, pack: id });
    for (const h of content.hooks || []) out.hooks.push({ ...h, pack: id });
    for (const p of content.presets || []) if (!out.presets.some((x) => x.id === p.id)) out.presets.push({ ...p, pack: id });
  }
  return out;
}

// Decrypt every bundled pack the passkey opens, and validate it against the pack schema.
//   node tools/pack-verify.mjs   (prompts)   or   PACK_PASSKEY=... node tools/pack-verify.mjs
// Prints only counts, never content.
import fs from 'fs';
import { getPasskey, readIndex, packFile } from './packlib.mjs';
import { decryptJSON } from '../core/crypto.js';
import { validatePack } from '../core/validate.js';
import { loadData } from '../tests/harness.mjs';

const passkey = await getPasskey();
const data = loadData();
const index = readIndex();
let opened = 0, bad = 0;
for (const id of index.packs) {
  const env = JSON.parse(fs.readFileSync(packFile(id), 'utf8'));
  let content;
  try { content = await decryptJSON(env, passkey); } catch { console.log(`${id}: not unlocked by this passkey`); continue; }
  opened++;
  const { errors } = validatePack(content, { srd: data.srd, campaigns: data.campaigns, rosterIds: data.sheets.map((s) => s.id) });
  console.log(`${id}: unlocked; ${content.characters?.length || 0} characters, ${content.companions?.length || 0} companions, ${content.hooks?.length || 0} hooks; ${errors.length ? 'INVALID' : 'valid'}`);
  if (errors.length) { bad++; errors.forEach((e) => console.log('  ' + e)); }
}
if (!opened) console.log('That passkey didn\'t unlock anything.');
process.exitCode = bad || !opened ? 1 : 0;

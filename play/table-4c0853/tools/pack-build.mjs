// Encrypt plaintext pack sources from the git-ignored private folder.
//   node tools/pack-build.mjs            (prompts for the passkey)
//   PACK_PASSKEY=... node tools/pack-build.mjs
// Each source private/packs/<name>.json becomes packs/<opaque-id>.pack.json.
// The name -> opaque id map is kept in private/pack-ids.json (also git-ignored),
// so rebuilding keeps the same file names. Re-running re-encrypts with a fresh
// salt and IV (use this to change the passkey).
import fs from 'fs';
import path from 'path';
import { PRIVATE, PACKS, getPasskey, readIndex, writeIndex, packFile, opaqueId } from './packlib.mjs';
import { encryptJSON, decryptJSON } from '../core/crypto.js';
import { validatePack } from '../core/validate.js';
import { loadData } from '../tests/harness.mjs';

const srcDir = path.join(PRIVATE, 'packs');
if (!fs.existsSync(srcDir)) { console.error('No private/packs folder found. Nothing to build.'); process.exit(1); }
const sources = fs.readdirSync(srcDir).filter((f) => f.endsWith('.json'));
if (!sources.length) { console.error('No pack sources found.'); process.exit(1); }

fs.mkdirSync(PACKS, { recursive: true });
const passkey = await getPasskey();
if (!passkey) { console.error('Empty passkey.'); process.exit(1); }
const data = loadData();
const idsPath = path.join(PRIVATE, 'pack-ids.json');
const ids = fs.existsSync(idsPath) ? JSON.parse(fs.readFileSync(idsPath, 'utf8')) : {};
const index = readIndex();
for (const f of sources) {
  const content = JSON.parse(fs.readFileSync(path.join(srcDir, f), 'utf8'));
  const { errors } = validatePack(content, { srd: data.srd, campaigns: data.campaigns, rosterIds: data.sheets.map((s) => s.id) });
  if (errors.length) { console.error(`Pack source ${f} is invalid:\n  ` + errors.join('\n  ')); process.exit(1); }
  const key = path.basename(f, '.json');
  if (!ids[key]) ids[key] = opaqueId();
  const env = await encryptJSON(content, passkey);
  await decryptJSON(env, passkey); // round-trip check before writing
  fs.writeFileSync(packFile(ids[key]), JSON.stringify(env) + '\n');
  if (!index.packs.includes(ids[key])) index.packs.push(ids[key]);
  console.log(`Encrypted 1 pack -> packs/${ids[key]}.pack.json`);
}
fs.writeFileSync(idsPath, JSON.stringify(ids, null, 2) + '\n');
writeIndex(index);
console.log('Done. Remember to back up the private folder outside the repo.');

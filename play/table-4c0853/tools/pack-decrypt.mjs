// Recover plaintext pack sources from the ciphertext (if the private folder is lost).
//   node tools/pack-decrypt.mjs [outDir]     default outDir: <repo>/private/recovered
// Writes only into the git-ignored private folder unless you pass another folder.
import fs from 'fs';
import path from 'path';
import { PRIVATE, getPasskey, readIndex, packFile } from './packlib.mjs';
import { decryptJSON } from '../core/crypto.js';

const outDir = process.argv[2] ? path.resolve(process.argv[2]) : path.join(PRIVATE, 'recovered');
const passkey = await getPasskey();
fs.mkdirSync(outDir, { recursive: true });
let n = 0;
for (const id of readIndex().packs) {
  const env = JSON.parse(fs.readFileSync(packFile(id), 'utf8'));
  try {
    const content = await decryptJSON(env, passkey);
    fs.writeFileSync(path.join(outDir, `${id}.json`), JSON.stringify(content, null, 2) + '\n');
    n++;
  } catch { /* not this passkey */ }
}
console.log(n ? `Recovered ${n} pack(s) into ${outDir}` : 'That passkey didn\'t unlock anything.');

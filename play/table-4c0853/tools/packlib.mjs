// Shared helpers for the pack tools. Contains no secrets and no pack content.
import fs from 'fs';
import path from 'path';
import readline from 'readline';
import { fileURLToPath } from 'url';

export const GAME = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const REPO = path.resolve(GAME, '..', '..');
export const PRIVATE = process.env.PACK_PRIVATE_DIR || path.join(REPO, 'private');
export const PACKS = path.join(GAME, 'packs');
export const INDEX = path.join(PACKS, 'index.json');

// Passkey comes from the PACK_PASSKEY environment variable, or a hidden prompt.
// It is never printed, logged, or written anywhere.
export async function getPasskey(label = 'Passkey') {
  if (process.env.PACK_PASSKEY) return process.env.PACK_PASSKEY;
  if (!process.stdin.isTTY) throw new Error('Set PACK_PASSKEY or run in a terminal to be prompted.');
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = (s) => { if (s.includes(label)) rl.output.write(s); };
    rl.question(`${label}: `, (a) => { rl.close(); process.stdout.write('\n'); resolve(a); });
  });
}

export function readIndex() {
  if (!fs.existsSync(INDEX)) return { schema: 'packIndex', v: 1, packs: [] };
  return JSON.parse(fs.readFileSync(INDEX, 'utf8'));
}
export function writeIndex(idx) { fs.mkdirSync(PACKS, { recursive: true }); fs.writeFileSync(INDEX, JSON.stringify(idx, null, 2) + '\n'); }
export const packFile = (id) => path.join(PACKS, `${id}.pack.json`);
export function opaqueId() { return 'p-' + [...globalThis.crypto.getRandomValues(new Uint8Array(3))].map((b) => b.toString(16).padStart(2, '0')).join(''); }

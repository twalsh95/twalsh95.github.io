// Encrypted pack envelopes (WebCrypto only; works in browsers and Node 20+).
//   PBKDF2-HMAC-SHA-256 (>= 600,000 iterations, random 16-byte salt) -> AES-256-GCM key
//   AES-256-GCM with a random 12-byte IV (authenticated: tampering is detected)
// Envelope: { v, kdf, iter, salt, iv, ct }  (salt, iv, ct are base64)
//
// Honest note: this keeps content away from casual browsing. Anyone who downloads
// the ciphertext can try passkeys offline, so a short or guessable passkey can be
// cracked. Use a long passphrase for real protection.

export const ENVELOPE_VERSION = 1;
export const MIN_ITER = 600000;
const subtle = () => globalThis.crypto.subtle;
const te = new TextEncoder();
const td = new TextDecoder();

export function b64(bytes) {
  if (typeof Buffer !== 'undefined') return Buffer.from(bytes).toString('base64');
  let s = ''; const b = new Uint8Array(bytes);
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}
export function unb64(str) {
  if (typeof Buffer !== 'undefined') return new Uint8Array(Buffer.from(str, 'base64'));
  const s = atob(str); const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

async function deriveKey(passkey, salt, iter) {
  const base = await subtle().importKey('raw', te.encode(passkey.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return subtle().deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export async function encryptJSON(obj, passkey, { iter = MIN_ITER } = {}) {
  if (!passkey || typeof passkey !== 'string') throw new Error('A passkey is required.');
  if (iter < MIN_ITER) throw new Error(`Iterations must be at least ${MIN_ITER}.`);
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(passkey, salt, iter);
  const ct = await subtle().encrypt({ name: 'AES-GCM', iv }, key, te.encode(JSON.stringify(obj)));
  return { v: ENVELOPE_VERSION, kdf: 'PBKDF2-SHA256', iter, salt: b64(salt), iv: b64(iv), ct: b64(new Uint8Array(ct)) };
}

// Returns the decrypted object, or throws a generic error (wrong passkey or tampered data).
export async function decryptJSON(env, passkey) {
  if (!env || env.v !== ENVELOPE_VERSION) throw new Error('Unsupported envelope version.');
  if (env.kdf !== 'PBKDF2-SHA256' || !(env.iter >= MIN_ITER)) throw new Error('Unsupported key derivation.');
  const salt = unb64(env.salt), iv = unb64(env.iv), ct = unb64(env.ct);
  if (salt.length !== 16 || iv.length !== 12) throw new Error('Malformed envelope.');
  const key = await deriveKey(passkey, salt, env.iter);
  let pt;
  try { pt = await subtle().decrypt({ name: 'AES-GCM', iv }, key, ct); } catch { throw new Error('Could not decrypt.'); }
  return JSON.parse(td.decode(pt));
}

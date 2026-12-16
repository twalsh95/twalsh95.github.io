// The only game code that talks to an outside service, and only when the player has
// turned on "Smarter DM (uses AI)". The engine never imports this file.
//
// Every interpreter has the same shape:
//   interpretFreeText(context) -> Promise<answer | null>   (null = use the offline matcher)
//   sceneFlavor(context)       -> Promise<answer | null>
// Answers are raw; the caller validates them (core/interp.js) and the engine re-validates.
import { AI_MODEL, AI_TIMEOUT_MS, buildMessagesRequest, answerFromMessage, checkRequestShape } from '../core/interp.js';

export const ANTHROPIC_URL = 'https://api.anthropic.com/v1/messages';

// Offline: the keyword-and-synonym matcher inside the engine does the work, so this
// returns null and makes no network calls.
export class OfflineInterpreter {
  constructor() { this.kind = 'offline'; }
  async interpretFreeText() { return null; }
  async sceneFlavor() { return null; }
  async test() { return { ok: true, note: 'Offline: the built-in matcher handles your words.' }; }
}

// Runs fn(signal) with a timeout. Resolves to null on timeout or any error.
export async function withTimeout(fn, ms) {
  const ctl = typeof AbortController === 'function' ? new AbortController() : null;
  let timer;
  const timeout = new Promise((res) => { timer = setTimeout(() => { try { ctl?.abort(); } catch { /* ignore */ } res(null); }, ms); });
  try { return await Promise.race([Promise.resolve().then(() => fn(ctl?.signal)).catch(() => null), timeout]); }
  finally { clearTimeout(timer); }
}

// Through the game's own Cloudflare Worker (the API key lives there as a secret).
export class RemoteInterpreter {
  constructor({ url, secret, fetchImpl, timeoutMs = AI_TIMEOUT_MS }) {
    this.kind = 'remote';
    this.base = String(url || '').replace(/\/+$/, '');
    this.secret = String(secret || '');
    this.fetch = fetchImpl || ((...a) => globalThis.fetch(...a));
    this.timeoutMs = timeoutMs;
  }
  ready() { return /^https:\/\/[^/\s]+/.test(this.base) && this.secret.length >= 8; }
  async call(context) {
    if (!this.ready() || !checkRequestShape(context).ok) return null;
    return withTimeout(async (signal) => {
      const res = await this.fetch(this.base + '/v1/interpret', { method: 'POST', signal, credentials: 'omit', referrerPolicy: 'no-referrer', headers: { 'content-type': 'application/json', 'x-table-key': this.secret }, body: JSON.stringify(context) });
      if (!res || !res.ok) return null;
      const body = await res.json();
      return body && typeof body === 'object' && body.answer && typeof body.answer === 'object' ? body.answer : null;
    }, this.timeoutMs);
  }
  interpretFreeText(context) { return this.call(context); }
  sceneFlavor(context) { return this.call(context); }
  async test() {
    if (!this.ready()) return { ok: false, note: 'Add the proxy address (https://…) and your access code.' };
    const r = await withTimeout(async (signal) => {
      const res = await this.fetch(this.base + '/v1/ping', { method: 'GET', signal, credentials: 'omit', referrerPolicy: 'no-referrer', headers: { 'x-table-key': this.secret } });
      const body = await res.json().catch(() => ({}));
      return { status: res.status, body };
    }, this.timeoutMs);
    if (!r) return { ok: false, note: 'No answer from the proxy (offline, or the address is wrong).' };
    if (r.status === 401) return { ok: false, note: 'The proxy did not accept that access code.' };
    if (r.status !== 200) return { ok: false, note: `The proxy answered ${r.status}.` };
    const b = r.body || {};
    return { ok: true, note: `Connected. This month: $${(b.spent ?? 0).toFixed(2)} of $${(b.cap ?? 0).toFixed(2)}.` };
  }
}

// "Use my own Anthropic API key": the player's key stays in this browser and goes only
// to api.anthropic.com. The player pays for their own use.
export class DirectInterpreter {
  constructor({ apiKey, fetchImpl, timeoutMs = AI_TIMEOUT_MS, model = AI_MODEL }) {
    this.kind = 'direct';
    this.key = String(apiKey || '').trim();
    this.fetch = fetchImpl || ((...a) => globalThis.fetch(...a));
    this.timeoutMs = timeoutMs; this.model = model;
  }
  ready() { return /^sk-ant-[A-Za-z0-9_-]{20,}$/.test(this.key); }
  headers() { return { 'content-type': 'application/json', 'x-api-key': this.key, 'anthropic-version': '2026-10-21', 'anthropic-dangerous-direct-browser-access': 'true' }; }
  async call(context) {
    if (!this.ready() || !checkRequestShape(context).ok) return null;
    return withTimeout(async (signal) => {
      const res = await this.fetch(ANTHROPIC_URL, { method: 'POST', signal, credentials: 'omit', referrerPolicy: 'no-referrer', headers: this.headers(), body: JSON.stringify(buildMessagesRequest(context, this.model)) });
      if (!res || !res.ok) return null;
      return answerFromMessage(await res.json());
    }, this.timeoutMs);
  }
  interpretFreeText(context) { return this.call(context); }
  sceneFlavor(context) { return this.call(context); }
  async test() {
    if (!this.ready()) return { ok: false, note: 'That doesn\'t look like an Anthropic API key (it starts with sk-ant-).' };
    // Looking up the model is free, so this checks the key without spending anything.
    const r = await withTimeout(async (signal) => (await this.fetch('https://api.anthropic.com/v1/models/' + this.model, { method: 'GET', signal, credentials: 'omit', referrerPolicy: 'no-referrer', headers: this.headers() })).status, this.timeoutMs);
    if (r === 200) return { ok: true, note: 'Your key works. Use is billed to your own Anthropic account.' };
    if (r === 401 || r === 403) return { ok: false, note: 'Anthropic did not accept that key.' };
    return { ok: false, note: r ? `Anthropic answered ${r}.` : 'No answer from Anthropic (offline?).' };
  }
}

// Pick the interpreter for the current settings. AI off (the default) always means offline.
export function pickInterpreter(settings, creds = {}, fetchImpl) {
  if (!settings?.ai) return new OfflineInterpreter();
  if (creds.mode === 'direct') { const d = new DirectInterpreter({ apiKey: creds.apiKey, fetchImpl }); return d.ready() ? d : new OfflineInterpreter(); }
  const r = new RemoteInterpreter({ url: creds.url, secret: creds.secret, fetchImpl });
  return r.ready() ? r : new OfflineInterpreter();
}

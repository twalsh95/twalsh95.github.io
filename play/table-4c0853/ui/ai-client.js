// The only game code that talks to an outside service, and only when the player has
// turned on "Smarter DM (uses AI)" and pasted their own API key. The engine never
// imports this file. There is no game server: the player's key goes straight from
// this browser to the AI company they picked, and that company bills the player.
//
// Every interpreter has the same shape:
//   interpretFreeText(context) -> Promise<answer | null>   (null = use the offline matcher)
//   sceneFlavor(context)       -> Promise<answer | null>
// Answers are raw; the caller validates them (core/interp.js) and the engine re-validates.
import {
  AI_MODELS, AI_TIMEOUT_MS, checkRequestShape,
  buildMessagesRequest, answerFromMessage,
  buildOpenAIRequest, answerFromOpenAI,
  buildGeminiRequest, answerFromGemini
} from '../core/interp.js';

const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta/models/';

// What each provider needs. `check` is a free request (look up the model) used by
// "Test connection", so testing a key spends nothing.
export const PROVIDERS = {
  anthropic: {
    name: 'Anthropic (Claude)', company: 'Anthropic', host: 'api.anthropic.com', model: AI_MODELS.anthropic,
    keyHint: 'sk-ant-…', keyOk: (k) => /^sk-ant-[A-Za-z0-9_-]{20,}$/.test(k),
    badKey: 'That doesn\'t look like an Anthropic API key (it starts with sk-ant-).',
    headers: (k) => ({ 'content-type': 'application/json', 'x-api-key': k, 'anthropic-version': '2026-10-21', 'anthropic-dangerous-direct-browser-access': 'true' }),
    url: () => 'https://api.anthropic.com/v1/messages',
    body: (ctx, model) => buildMessagesRequest(ctx, model),
    read: answerFromMessage,
    check: (model) => 'https://api.anthropic.com/v1/models/' + model
  },
  openai: {
    name: 'OpenAI (ChatGPT)', company: 'OpenAI', host: 'api.openai.com', model: AI_MODELS.openai,
    keyHint: 'sk-…', keyOk: (k) => /^sk-[A-Za-z0-9_-]{20,}$/.test(k) && !k.startsWith('sk-ant-'),
    badKey: 'That doesn\'t look like an OpenAI API key (it starts with sk-).',
    headers: (k) => ({ 'content-type': 'application/json', authorization: 'Bearer ' + k }),
    url: () => 'https://api.openai.com/v1/responses',
    body: (ctx, model) => buildOpenAIRequest(ctx, model),
    read: answerFromOpenAI,
    check: (model) => 'https://api.openai.com/v1/models/' + model
  },
  gemini: {
    name: 'Google (Gemini)', company: 'Google', host: 'generativelanguage.googleapis.com', model: AI_MODELS.gemini,
    keyHint: 'AIza… or AQ.…', keyOk: (k) => /^[A-Za-z0-9._-]{30,300}$/.test(k), // older keys: AIza…; newer ones can contain dots
    badKey: 'That doesn\'t look like a Gemini API key (from Google AI Studio).',
    headers: (k) => ({ 'content-type': 'application/json', 'x-goog-api-key': k }),
    url: (model) => GEMINI_BASE + model + ':generateContent',
    body: (ctx) => buildGeminiRequest(ctx),
    read: answerFromGemini,
    check: (model) => GEMINI_BASE + model
  }
};

// Offline: the keyword-and-synonym matcher inside the engine does the work, so this
// returns null and makes no network calls.
export class OfflineInterpreter {
  constructor() { this.kind = 'offline'; }
  async interpretFreeText() { return null; }
  async sceneFlavor() { return null; }
  async test() { return { ok: false, note: 'Pick an AI company and paste your API key first.' }; }
}

// Runs fn(signal) with a timeout. Resolves to null on timeout or any error.
export async function withTimeout(fn, ms) {
  const ctl = typeof AbortController === 'function' ? new AbortController() : null;
  let timer;
  const timeout = new Promise((res) => { timer = setTimeout(() => { try { ctl?.abort(); } catch { /* ignore */ } res(null); }, ms); });
  try { return await Promise.race([Promise.resolve().then(() => fn(ctl?.signal)).catch(() => null), timeout]); }
  finally { clearTimeout(timer); }
}

// "Use my own API key": the player's key stays in this browser and goes only to the
// provider they picked. The player pays for their own use.
export class KeyInterpreter {
  constructor({ provider, apiKey, fetchImpl, timeoutMs = AI_TIMEOUT_MS }) {
    this.p = PROVIDERS[provider] || null;
    this.kind = provider;
    this.key = String(apiKey || '').trim();
    this.fetch = fetchImpl || ((...a) => globalThis.fetch(...a));
    this.timeoutMs = timeoutMs;
  }
  ready() { return !!this.p && this.p.keyOk(this.key); }
  async call(context) {
    if (!this.ready() || !checkRequestShape(context).ok) return null;
    const p = this.p;
    return withTimeout(async (signal) => {
      const res = await this.fetch(p.url(p.model), { method: 'POST', signal, credentials: 'omit', referrerPolicy: 'no-referrer', headers: p.headers(this.key), body: JSON.stringify(p.body(context, p.model)) });
      if (!res || !res.ok) return null;
      return p.read(await res.json());
    }, this.timeoutMs);
  }
  interpretFreeText(context) { return this.call(context); }
  sceneFlavor(context) { return this.call(context); }
  async test() {
    const p = this.p;
    if (!p) return { ok: false, note: 'Pick an AI company first.' };
    if (!this.ready()) return { ok: false, note: p.badKey };
    const r = await withTimeout(async (signal) => (await this.fetch(p.check(p.model), { method: 'GET', signal, credentials: 'omit', referrerPolicy: 'no-referrer', headers: p.headers(this.key) })).status, this.timeoutMs);
    if (r === 200) return { ok: true, note: `Your key works. Use is billed to your own ${p.company} account.` };
    if (r === 400 || r === 401 || r === 403) return { ok: false, note: `${p.company} did not accept that key.` };
    if (r === 404) return { ok: false, note: `Your key works, but it can't use ${p.model}. Check your ${p.company} account.` };
    return { ok: false, note: r ? `${p.company} answered ${r}.` : `No answer from ${p.company} (offline?).` };
  }
}

// For "Test connection": always the chosen company, so a bad key gets a useful message.
export function interpreterForTest(creds = {}, fetchImpl) {
  return new KeyInterpreter({ provider: creds.provider, apiKey: creds.keys?.[creds.provider], fetchImpl });
}

// Pick the interpreter for the current settings. AI off (the default), or no usable
// key, always means offline.
export function pickInterpreter(settings, creds = {}, fetchImpl) {
  if (!settings?.ai) return new OfflineInterpreter();
  const provider = creds.provider;
  const it = new KeyInterpreter({ provider, apiKey: creds.keys?.[provider], fetchImpl });
  return it.ready() ? it : new OfflineInterpreter();
}

// Older saved settings used { mode, apiKey } (Anthropic only, plus a game proxy that
// no longer exists). Keep an Anthropic key if there was one; drop the rest.
export function migrateCreds(saved) {
  const out = { provider: 'anthropic', keys: { anthropic: '', openai: '', gemini: '' } };
  if (!saved || typeof saved !== 'object') return out;
  if (saved.provider in PROVIDERS) out.provider = saved.provider;
  if (saved.keys && typeof saved.keys === 'object') for (const k of Object.keys(out.keys)) out.keys[k] = String(saved.keys[k] || '');
  if (!saved.keys && typeof saved.apiKey === 'string') out.keys.anthropic = saved.apiKey;
  return out;
}

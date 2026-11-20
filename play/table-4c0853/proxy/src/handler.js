// The game's own AI proxy (a Cloudflare Worker). It belongs only to this game.
// - The Anthropic API key is a Worker secret; it never reaches the browser.
// - Only the game's origins and holders of an access code may use it.
// - Only one request shape is accepted (see checkRequestShape); the Worker writes the
//   prompt itself, so it can't be used as a general chatbot.
// - A per-code rate limit, a daily request cap, and a monthly spending cap.
// - Nothing about requests is logged or stored except running cost and counts.
import { checkRequestShape, buildMessagesRequest, answerFromMessage, AI_MODEL, LIMITS } from '../../core/interp.js';

// Claude Haiku 5.5, US dollars per million tokens (prompts up to 100K tokens).
export const RATES = { input: 0.10, output: 0.50, cacheWrite: 0.125, cacheRead: 0.01 };

// Cost of one response in millionths of a dollar (rounded up).
export function costMicros(usage = {}) {
  const t = (n) => (Number.isFinite(n) && n > 0 ? n : 0);
  const usd = (t(usage.input_tokens) * RATES.input + t(usage.output_tokens) * RATES.output + t(usage.cache_creation_input_tokens) * RATES.cacheWrite + t(usage.cache_read_input_tokens) * RATES.cacheRead) / 1e6;
  return Math.ceil(usd * 1e6);
}

async function sha256(s) { const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return new Uint8Array(d); }
function sameBytes(a, b) { if (a.length !== b.length) return false; let x = 0; for (let i = 0; i < a.length; i++) x |= a[i] ^ b[i]; return x === 0; }
const hex = (b) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');

export async function checkKey(given, env) {
  if (!given || given.length < 8 || given.length > 200) return null;
  const g = await sha256(given);
  let ok = false;
  for (const k of String(env.TABLE_KEYS || '').split(',').map((s) => s.trim()).filter((s) => s.length >= 8)) if (sameBytes(g, await sha256(k))) ok = true;
  return ok ? hex(g).slice(0, 16) : null;
}

export function createHandler({ makeClient, now = () => new Date() }) {
  return {
    async fetch(request, env) {
      const origin = request.headers.get('origin');
      const origins = String(env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
      if (origin && !origins.includes(origin)) return new Response('Forbidden', { status: 403 });
      const cors = origin ? { 'access-control-allow-origin': origin, vary: 'origin', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-allow-headers': 'content-type, x-table-key', 'access-control-max-age': '86400' } : {};
      const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...cors } });
      if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
      const path = new URL(request.url).pathname;
      if (!['/v1/ping', '/v1/interpret'].includes(path)) return json(404, { error: 'not found' });

      const who = await checkKey(request.headers.get('x-table-key'), env);
      if (!who) return json(401, { error: 'access code not accepted' });
      if (env.RATE_LIMITER) { const { success } = await env.RATE_LIMITER.limit({ key: 'k:' + who }); if (!success) return json(429, { error: 'slow down' }); }

      const d = now(); const month = d.toISOString().slice(0, 7); const day = d.toISOString().slice(0, 10);
      const cap = Number(env.MONTHLY_CAP_USD || 5); const dailyMax = Number(env.DAILY_MAX || 500);
      const key = 'usage:' + month;
      let usage = { micros: 0, n: 0, day, dayN: 0 };
      try { usage = { ...usage, ...((await env.USAGE?.get(key, 'json')) || {}) }; } catch { /* treat as empty */ }
      if (usage.day !== day) { usage.day = day; usage.dayN = 0; }
      const spent = usage.micros / 1e6;

      if (path === '/v1/ping') {
        if (request.method !== 'GET') return json(405, { error: 'method' });
        return json(200, { ok: true, spent, cap, model: env.MODEL || AI_MODEL, today: usage.dayN });
      }
      if (request.method !== 'POST') return json(405, { error: 'method' });
      if (!/^application\/json/.test(request.headers.get('content-type') || '')) return json(415, { error: 'json only' });
      const raw = await request.text();
      if (raw.length > LIMITS.requestBytes) return json(413, { error: 'too big' });
      let context; try { context = JSON.parse(raw); } catch { return json(400, { error: 'bad json' }); }
      const shape = checkRequestShape(context);
      if (!shape.ok) return json(400, { error: 'request shape', why: shape.why });
      if (spent >= cap) return json(402, { error: 'monthly cap reached' });
      if (usage.dayN >= dailyMax) return json(429, { error: 'daily limit reached' });

      let msg;
      try { msg = await makeClient(env).messages.create(buildMessagesRequest(context, env.MODEL || AI_MODEL)); }
      catch (e) { return json(502, { error: 'upstream', status: e?.status || null }); }
      usage.micros += costMicros(msg?.usage); usage.n += 1; usage.dayN += 1;
      try { await env.USAGE?.put(key, JSON.stringify(usage), { expirationTtl: 60 * 60 * 24 * 100 }); } catch { /* the Console spend limit is the backstop */ }
      return json(200, { answer: answerFromMessage(msg) });
    }
  };
}

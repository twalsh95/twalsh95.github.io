// Minimal test runner.
export const results = [];
const queue = [];
export function test(name, fn) { queue.push({ name, fn }); }
export function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }
export function eq(a, b, msg) { if (a !== b) throw new Error(`${msg || 'not equal'}: ${JSON.stringify(a)} !== ${JSON.stringify(b)}`); }
export async function runQueued(file) {
  for (const t of queue.splice(0)) {
    const t0 = Date.now();
    try { const info = await t.fn(); results.push({ file, name: t.name, ok: true, ms: Date.now() - t0, info }); }
    catch (e) { results.push({ file, name: t.name, ok: false, ms: Date.now() - t0, err: e.stack || String(e) }); }
  }
}

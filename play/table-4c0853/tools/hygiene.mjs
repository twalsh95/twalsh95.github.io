// Repo hygiene scan (critical). Makes sure private pack content never appears in
// plaintext anywhere outside the encrypted envelopes.
//
// Forbidden terms are read at run time and never stored here:
//   - names from the plaintext sources in the git-ignored private folder
//   - the passkey, from PACK_PASSKEY (optional; the scan still runs without it)
// Scanned: every tracked file, every non-ignored untracked file, every file name,
// and the full patch + message history of this branch since it left main.
// Allowed: the base64 fields (salt, iv, ct) of packs/*.pack.json envelopes.
//
// Exit code 1 (and a loud message) if anything is found. Matches are reported by
// location only; the matched text is never printed.
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { REPO, PRIVATE } from './packlib.mjs';

const STOP = new Set(['the', 'and', 'of', 'crew', 'party', 'chapter', 'campaign']);
const git = (...args) => execFileSync('git', args, { cwd: REPO, encoding: 'utf8', maxBuffer: 1 << 28 });

export function collectTerms() {
  const terms = new Set();
  const dir = path.join(PRIVATE, 'packs');
  if (fs.existsSync(dir)) for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json'))) {
    const p = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    const add = (s, min = 3) => String(s || '').split(/[^A-Za-z']+/).filter((w) => w.length >= min && !STOP.has(w.toLowerCase())).forEach((w) => terms.add(w.toLowerCase()));
    for (const c of p.characters || []) add(c.name);
    for (const c of p.companions || []) add(c.name);
    for (const h of p.hooks || []) { add(h.titleOverride, 5); Object.values(h.chapterTitles || {}).forEach((t) => add(t, 5)); }
    for (const pr of p.presets || []) add(pr.name, 5);
  }
  const pass = process.env.PACK_PASSKEY ? [process.env.PACK_PASSKEY.toLowerCase()] : [];
  return { names: [...terms], passkeys: pass };
}

export function scan({ names, passkeys }, { history = true } = {}) {
  const hits = [];
  const all = [...names.map((t) => ({ t, re: new RegExp(`(^|[^a-z])${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z]|$)`, 'i'), kind: 'name' })),
    ...passkeys.map((t) => ({ t, re: new RegExp(t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), kind: 'passkey' }))];
  if (!all.length) return { hits, scanned: 0, skipped: 'no terms (private folder missing and no PACK_PASSKEY)' };
  const check = (where, text) => { for (const a of all) if (a.re.test(text)) hits.push({ where, kind: a.kind }); };
  const files = [...git('ls-files').split('\n'), ...git('ls-files', '--others', '--exclude-standard').split('\n')].filter(Boolean);
  let scanned = 0;
  for (const f of files) {
    check(`file name ${f}`, f);
    const full = path.join(REPO, f);
    if (!fs.existsSync(full) || fs.statSync(full).size > 20e6) continue;
    let text = fs.readFileSync(full, 'utf8');
    if (/\.pack\.json$/.test(f)) { try { const env = JSON.parse(text); text = JSON.stringify({ ...env, salt: '', iv: '', ct: '' }); } catch { /* scan raw */ } }
    check(f, text); scanned++;
  }
  if (history) {
    let base = '';
    try { base = git('merge-base', 'HEAD', 'main').trim(); } catch { /* no main */ }
    const range = base ? `${base}..HEAD` : 'HEAD';
    const msgs = git('log', '--format=%H%n%B%n----', range);
    check('commit messages', msgs);
    const patches = git('log', '-p', '--no-color', '--format=commit %H', range);
    // drop base64 lines from envelope diffs before scanning
    const cleaned = patches.split('\n').filter((l) => !/^[+-]\{"v":\d+,"kdf"/.test(l)).join('\n');
    check('branch history (patches)', cleaned);
  }
  return { hits, scanned };
}

export function privateIsIgnored() {
  try { git('check-ignore', '-q', 'private/x.json'); return true; } catch { return false; }
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}` || process.argv[1].endsWith('hygiene.mjs')) {
  const terms = collectTerms();
  const ignored = privateIsIgnored();
  const res = scan(terms);
  console.log(`Hygiene: ${terms.names.length} name terms, ${terms.passkeys.length ? 'passkey' : 'no passkey'} checked across ${res.scanned} files${res.skipped ? ' (' + res.skipped + ')' : ''}.`);
  console.log(`private/ is ${ignored ? '' : 'NOT '}git-ignored.`);
  if (res.hits.length || !ignored) {
    console.error('\n!!! HYGIENE FAILURE !!!');
    for (const h of res.hits) console.error(`  ${h.kind} found in: ${h.where}`);
    process.exitCode = 1;
  } else console.log('Clean.');
}

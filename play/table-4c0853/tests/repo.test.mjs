import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { test, assert, eq } from './t.mjs';
import { ROOT } from './harness.mjs';
import { collectTerms, scan, privateIsIgnored } from '../tools/hygiene.mjs';

const REPO = path.resolve(ROOT, '..', '..');
const SLUG = path.basename(ROOT);
const rel = path.relative(REPO, ROOT).replace(/\\/g, '/');
const git = (...a) => execFileSync('git', a, { cwd: REPO, encoding: 'utf8' });

test('Hygiene (critical): personal names and passkey never appear outside ciphertext; private/ is ignored', () => {
  assert(privateIsIgnored(), 'private/ must be git-ignored');
  const terms = collectTerms();
  const res = scan(terms);
  if (res.skipped) return { skipped: res.skipped };
  eq(res.hits.length, 0, 'HYGIENE FAILURE in: ' + res.hits.map((h) => `${h.kind}@${h.where}`).join(', '));
  return { nameTerms: terms.names.length, passkeyChecked: terms.passkeys.length > 0, filesScanned: res.scanned };
});

test('Hidden page: not linked, not in sitemap or robots, noindex on every page', () => {
  const tracked = git('ls-files').split('\n').filter(Boolean);
  const outside = tracked.filter((f) => !f.startsWith(rel + '/') && /\.(html|js|mjs|json|xml|txt|md|yml|css|bat)$/.test(f));
  for (const f of outside) {
    const t = fs.readFileSync(path.join(REPO, f), 'utf8');
    assert(!t.includes(SLUG), `${f} mentions the hidden folder`);
    assert(!/\/play\//.test(t), `${f} links into /play/`);
  }
  for (const f of fs.readdirSync(ROOT).filter((x) => x.endsWith('.html'))) assert(/<meta name="robots" content="noindex,nofollow">/.test(fs.readFileSync(path.join(ROOT, f), 'utf8')), `${f} lacks noindex`);
  assert(!/play/.test(fs.readFileSync(path.join(REPO, 'robots.txt'), 'utf8')), 'robots.txt must not name the path');
  assert(!/play/.test(fs.readFileSync(path.join(REPO, 'sitemap.xml'), 'utf8')), 'sitemap must not list the path');
  const wf = fs.readFileSync(path.join(REPO, '.github/workflows/app-list.yml'), 'utf8');
  assert(!/play/.test(wf), 'workflow must not touch the game');
  return { filesCheckedOutsideGame: outside.length };
});

test('No network, no accounts: only the optional AI client calls out, and only to the three AI companies', () => {
  const files = ['app.js', ...fs.readdirSync(path.join(ROOT, 'core')).map((f) => 'core/' + f), ...fs.readdirSync(path.join(ROOT, 'ui')).map((f) => 'ui/' + f), 'index.html'];
  for (const f of files) {
    const t = fs.readFileSync(path.join(ROOT, f), 'utf8');
    assert(!/XMLHttpRequest|sendBeacon|WebSocket\(|firebase|wc\.js|platform\//i.test(t), `${f} must not use other network channels or the classroom platform`);
    assert(!/<script[^>]+src="https?:/.test(t), `${f} loads an outside script`);
    if (f === 'ui/ai-client.js') {
      const hosts = [...t.matchAll(/https:\/\/([a-z0-9.-]+)/gi)].map((m) => m[1]);
      const allowed = ['api.anthropic.com', 'api.openai.com', 'generativelanguage.googleapis.com'];
      assert(hosts.length && hosts.every((h) => allowed.includes(h)), 'the AI client may only name ' + allowed.join(', ') + ': ' + hosts.join(', '));
      continue;
    }
    assert(!/fetch\(\s*['"`]https?:/.test(t) && !/fetch\([^)]*(anthropic|openai|googleapis)/.test(t) && !/['"`]https:\/\/(api\.anthropic|api\.openai|generativelanguage)/.test(t), `${f} must not make outside network calls`);
    if (f.startsWith('core/')) assert(!/\bfetch\(/.test(t) && !/ai-client/.test(t), `${f}: the engine must never touch the network`);
    if (f !== 'app.js') assert(!/ai-client/.test(t), `${f} must not import the AI client`);
  }
});

test('Mobile and accessibility basics (static checks)', () => {
  const css = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8');
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert(/--tap:\s*44px/.test(css) && /min-height:\s*var\(--tap\)/.test(css), 'tap targets are at least 44px');
  assert(/prefers-reduced-motion:\s*reduce/.test(css), 'reduced motion respected');
  assert(/focus-visible/.test(css), 'visible keyboard focus');
  assert(/width=device-width/.test(html), 'mobile viewport');
  assert(/overflow-x:\s*hidden/.test(css), 'no horizontal page scroll');
  assert(!/:hover[^{]*\{[^}]*display:\s*(block|flex)/.test(css), 'no hover-only reveals');
});

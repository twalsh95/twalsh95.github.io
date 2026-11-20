// Run every test file and print a summary.   node tests/run-all.mjs [filter]
import { results, runQueued } from './t.mjs';

const files = ['core.test.mjs', 'play.test.mjs', 'ai.test.mjs', 'repo.test.mjs'];
const filter = process.argv[2] || '';
const t0 = Date.now();
for (const f of files) { await import('./' + f); await runQueued(f); }
let fail = 0;
for (const r of results) {
  if (filter && !r.name.toLowerCase().includes(filter.toLowerCase())) continue;
  console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}  (${(r.ms / 1000).toFixed(1)}s)`);
  if (r.info) console.log('      ' + JSON.stringify(r.info));
  if (!r.ok) { fail++; console.log('      ' + r.err.split('\n').slice(0, 4).join('\n      ')); }
}
console.log(`\n${results.length - fail}/${results.length} passed in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
process.exitCode = fail ? 1 : 0;

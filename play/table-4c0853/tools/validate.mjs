// Validate every campaign file (and plain-JSON packs). Usage: node tools/validate.mjs
import { loadData, readJSON } from '../tests/harness.mjs';
import { validateCampaign } from '../core/validate.js';

const data = loadData();
let bad = 0;
for (const camp of Object.values(data.campaigns)) {
  const { errors, warnings, combos } = validateCampaign(camp, data);
  console.log(`${camp.id} (${camp.status}): ${errors.length} errors, ${warnings.length} warnings${combos != null ? `, ${combos} slot combinations` : ''}`);
  for (const e of errors) console.log('  ERROR ' + e);
  if (process.argv.includes('--warnings')) for (const w of warnings) console.log('  warn  ' + w);
  bad += errors.length;
}
process.exitCode = bad ? 1 : 0;

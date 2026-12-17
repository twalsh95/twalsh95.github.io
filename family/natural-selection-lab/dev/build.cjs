// Builds the single self-contained page: family/natural-selection-lab/index.html
//   node family/natural-selection-lab/dev/build.cjs
const fs = require('fs'), path = require('path');
const src = f => fs.readFileSync(path.join(__dirname, 'src', f), 'utf8');
const scripts = ['engine.js', 'scenarios.js', 'custom.js', 'report-config.js', 'art.js', 'app.js'].map(src).join('\n');
if (/<\/script/i.test(scripts)) throw new Error('A script contains </script>');
const html = src('shell.html')
  .replace('/*INLINE:app.css*/', () => src('app.css'))
  .replace('/*INLINE:scripts*/', () => scripts);
const out = path.join(__dirname, '..', 'index.html');
fs.writeFileSync(out, html);
console.log('Wrote ' + out + ' (' + (Buffer.byteLength(html) / 1024).toFixed(1) + ' KB)');

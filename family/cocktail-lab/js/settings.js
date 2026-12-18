/* Settings view: dilution assumptions and display options. */
import { h, clear, toast, downloadJson, pickJsonFile } from './ui.js';
import * as store from './store.js';
import { METHODS, ICE, DEFAULT_ASSUMPTIONS, mergeAssumptions, round } from './engine.js';
import { BANDS, FAMILY_LABELS } from './balance.js';

/* What each setting does to the drink, for the (i) buttons. */
const WHY = {
  dilution: {
    shake: 'Water the ice adds while you shake. Raise it and shaken drinks come out weaker, bigger and softer (less sweet, less sour); lower it and they come out stronger and sharper. If your shaken drinks taste more watery than the app predicts, raise this.',
    dry_shake: 'For egg-white and foamy drinks: a shake without ice, then one with it. Slightly more water than a plain shake. Higher means weaker and softer.',
    stir: 'Water the ice adds while you stir (Martini, Manhattan, Old Fashioned). A long stir adds more. Raising it lowers the ABV and rounds off spirit-forward drinks, which can turn a "too strong" drink green.',
    build: 'Drinks poured over ice right in the glass (highballs, spritzes). This counts only the first melt; the drink keeps diluting as it sits. Raising it makes built drinks read weaker.',
    blend: 'Frozen drinks. Blended ice adds a lot of water, so these need more spirit and sugar to taste balanced. Raising it makes blended drinks read weaker and less sweet.',
    throw: 'Pouring the drink back and forth between tins over ice: between a stir and a shake. Higher means weaker and softer.'
  },
  ice: {
    large: 'A big cube has less surface, so it melts slowly. This is a share of the method\'s water: at 80%, a stirred drink on a large cube gets 80% of the Stir number. Lower keeps drinks stronger.',
    standard: 'Ordinary ice cubes: the baseline. At 100% the method\'s number is used as is.',
    crushed: 'Crushed ice melts fast: more water, a colder and softer drink. At 130% a drink gets 1.3 times the method\'s water. Raise it if your juleps and tiki drinks taste thinner than predicted.'
  },
  reset: 'Puts every dilution and ice number back to the values in the Default column. Your recipes stay as they are; only the predictions change.',
  kcal: 'Adds a calorie estimate to the Projected numbers (alcohol counts 7 kcal per gram, sugar 4). It doesn\'t change the drink or the tips.',
  strict: 'For guests who avoid alcohol entirely. On: a zero-proof drink has to be truly 0.0%, so a drink with regular bitters or kombucha gets flagged and the tips never suggest them. Off: anything under 0.5% counts as zero-proof, like a dash of bitters in a long drink.',
  cost: 'Shows what each drink costs to pour on Build, from each bottle\'s size and price in Inventory. It doesn\'t affect balance.',
  currency: 'The symbol shown before prices, up to three characters (for example $, £ or CAD).',
  export: 'Saves one file with your recipes, menus, inventory, stock counts, prices and settings. Keep it somewhere safe, such as iCloud Drive or an email to yourself.',
  restore: 'Opens a backup file and replaces everything in Cocktail Lab on this device with what\'s in it. Use it on a new phone or computer, or after the browser clears its data.'
};

/* An (i) button that shows or hides a short explanation. Returns [button, text]. */
let infoN = 0;
function info(text, label) {
  const id = 'why-' + (++infoN);
  const p = h('p', { class: 'cl-info__text', id, hidden: true }, text);
  const b = h('button', { type: 'button', class: 'cl-info', 'aria-expanded': 'false', 'aria-controls': id, 'aria-label': 'What ' + label + ' does' }, 'i');
  b.addEventListener('click', () => { const open = p.hidden; p.hidden = !open; b.setAttribute('aria-expanded', String(open)); });
  return [b, p];
}
/* A control with its (i) beside it and the explanation underneath. */
function withInfo(control, text, label) {
  const [b, p] = info(text, label);
  return h('div', { class: 'cl-info__wrap' }, h('div', { class: 'cl-info__line' }, control, b), p);
}
/* A table row with (i) after its label, plus a row under it for the explanation. */
function infoRow(label, text, cells) {
  const [b, p] = info(text, label);
  return [h('tr', null, h('th', { scope: 'row' }, h('span', { class: 'cl-info__label' }, label, b)), ...cells),
    h('tr', { class: 'cl-info__row' }, h('td', { colspan: 3 }, p))];
}

export function mountSettings(root, app) {
  const body = h('div');
  root.append(body);

  function pctInput(value, onChange, label) {
    const input = h('input', { class: 'cl-input cl-num', type: 'number', inputmode: 'decimal', min: 0, max: 200, step: 1,
      value: String(round(value * 100, 1)), 'aria-label': label });
    input.addEventListener('change', () => {
      const v = Number(input.value);
      if (!isFinite(v) || v < 0) { input.value = String(round(value * 100, 1)); return; }
      onChange(v / 100);
    });
    return input;
  }

  function render() {
    clear(body);
    const s = app.state.settings;
    const a = mergeAssumptions(s.assumptions);
    const setA = (group, key, v) => {
      s.assumptions = s.assumptions || {};
      s.assumptions[group] = Object.assign({}, s.assumptions[group] || {}, { [key]: v });
      app.saveSettings();
    };

    const dil = h('table', { class: 'cl-table' },
      h('caption', { class: 'fam-visually-hidden' }, 'Dilution by method'),
      h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Method'), h('th', { scope: 'col' }, 'Water added (%)'), h('th', { scope: 'col' }, 'Default'))),
      h('tbody', null, Object.entries(METHODS).filter(([k]) => k !== 'none').map(([k, m]) =>
        infoRow(m.label, WHY.dilution[k], [
          h('td', null, pctInput(a.dilution[k], (v) => setA('dilution', k, v), `${m.label} dilution percent`)),
          h('td', { class: 'cl-muted' }, Math.round(DEFAULT_ASSUMPTIONS.dilution[k] * 100) + '%')]))));

    const ice = h('table', { class: 'cl-table' },
      h('caption', { class: 'fam-visually-hidden' }, 'Ice multipliers'),
      h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Ice'), h('th', { scope: 'col' }, 'Multiplier (%)'), h('th', { scope: 'col' }, 'Default'))),
      h('tbody', null, Object.entries(ICE).map(([k, m]) =>
        infoRow(m.label, WHY.ice[k], [
          h('td', null, pctInput(a.iceFactor[k], (v) => setA('iceFactor', k, v), `${m.label} multiplier percent`)),
          h('td', { class: 'cl-muted' }, Math.round(DEFAULT_ASSUMPTIONS.iceFactor[k] * 100) + '%')]))));

    const kcal = h('input', { type: 'checkbox', checked: !!s.showKcal, id: 'set-kcal' });
    kcal.addEventListener('change', () => { s.showKcal = kcal.checked; app.saveSettings(); });
    const costBox = h('input', { type: 'checkbox', checked: !!s.showCost, id: 'set-cost' });
    costBox.addEventListener('change', () => { s.showCost = costBox.checked; app.saveSettings(); });
    const cur = h('input', { class: 'cl-input cl-num', type: 'text', id: 'set-cur', maxlength: 3, value: s.currency || '$', autocomplete: 'off' });
    cur.addEventListener('change', () => { s.currency = cur.value.trim().slice(0, 3) || '$'; app.saveSettings(); });
    const strict = h('input', { type: 'checkbox', checked: !!s.strictZero, id: 'set-strict' });
    strict.addEventListener('change', () => { s.strictZero = strict.checked; app.saveSettings(); });

    body.append(
      h('section', { class: 'fam-card cl-card', 'aria-labelledby': 'guide-h' },
        h('h2', { id: 'guide-h', class: 'cl-h2' }, 'Guide'),
        h('p', { class: 'cl-muted' }, 'New to Cocktail Lab, or wondering what something does? Tap the ', h('b', null, 'i'), ' beside any setting below for what it changes.'),
        h('div', { class: 'cl-actions' },
          h('a', { class: 'fam-btn', href: '#help' }, 'Take the tour'),
          h('a', { class: 'fam-btn fam-btn--outline', href: '#help/ref' }, 'Look something up'))),
      h('section', { class: 'fam-card cl-card', 'aria-labelledby': 'dil-h' },
        h('h2', { id: 'dil-h', class: 'cl-h2' }, 'Dilution assumptions'),
        h('p', { class: 'cl-muted' }, 'Water added as a share of the drink\'s volume before ice. Defaults sit in commonly cited ranges: about 20-30% for shaken and stirred, less for built, more for blended. Hard shakes and long stirs can run much higher (measured figures of 40-60% are common), so set these to match your bar.'),
        dil,
        h('h3', { class: 'cl-h3' }, 'Ice'),
        h('p', { class: 'cl-muted' }, 'Multiplies the method\'s dilution. Large cubes melt slower, crushed faster.'),
        ice,
        withInfo(h('button', { type: 'button', class: 'fam-btn fam-btn--outline', onclick: () => { s.assumptions = {}; app.saveSettings(); render(); toast('Assumptions reset'); } }, 'Reset to defaults'), WHY.reset, 'Reset to defaults')),
      h('section', { class: 'fam-card cl-card', 'aria-labelledby': 'disp-h' },
        h('h2', { id: 'disp-h', class: 'cl-h2' }, 'Display'),
        withInfo(h('label', { class: 'cl-check', for: 'set-kcal' }, kcal, ' Show calories'), WHY.kcal, 'Show calories'),
        withInfo(h('label', { class: 'cl-check', for: 'set-strict' }, strict, ' Zero-proof drinks must be 0.0%'), WHY.strict, 'Zero-proof 0.0%'),
        withInfo(h('label', { class: 'cl-check', for: 'set-cost' }, costBox, ' Show pour cost'), WHY.cost, 'Pour cost'),
        s.showCost ? withInfo(h('div', { class: 'cl-row' }, h('label', { for: 'set-cur', class: 'cl-label' }, 'Currency symbol'), cur), WHY.currency, 'Currency symbol') : null,
        h('p', { class: 'cl-hint' }, 'Prices are stored only in this browser and are never part of share links or the inventory file.')),
      howItWorks(),
      backup(),
      ...(app.settingsSections || []).map((fn) => fn()));
  }

  function backup() {
    return h('section', { class: 'fam-card cl-card', 'aria-labelledby': 'bk-h' },
      h('h2', { id: 'bk-h', class: 'cl-h2' }, 'Backup'),
      h('p', { class: 'cl-muted' }, 'Everything (inventory, recipes, menus, prices, settings) is saved only in this browser on this device. Export a backup now and then, and to move to a new phone or computer. ',
        h('a', { href: '#help/ref/safe' }, 'Keeping your work safe'), '.'),
      h('div', { class: 'cl-backup-actions' },
        withInfo(h('button', { type: 'button', class: 'fam-btn fam-btn--outline', onclick: () => {
          downloadJson('cocktail-lab-backup-' + new Date().toISOString().slice(0, 10) + '.json', store.exportAll());
          store.noteBackup();
        } }, 'Export everything'), WHY.export, 'Export everything'),
        withInfo(h('button', { type: 'button', class: 'fam-btn fam-btn--outline', onclick: async () => {
          try {
            const data = await pickJsonFile();
            if (!data) return;
            if (!confirm('Restore this backup? It replaces your inventory, recipes, menus, prices and settings on this device.')) return;
            const done = store.importAll(data);
            toast('Restored: ' + done.join(', '));
            setTimeout(() => location.reload(), 600);
          } catch (e) { toast(e.message || 'Restore failed'); }
        } }, 'Restore backup'), WHY.restore, 'Restore backup')));
  }

  function howItWorks() {
    const rng = (r, unit = '') => (r ? `${r[0]}-${r[1]}${unit}` : '–');
    const rows = ['sour', 'spirit_forward', 'highball', 'other'].map((f) => {
      const b = BANDS[f];
      return h('tr', null, h('th', { scope: 'row' }, FAMILY_LABELS[f]),
        h('td', null, rng(b.abv, '%')), h('td', null, rng(b.sugar)), h('td', null, `≤ ${b.acid[1]}%`), h('td', null, `≤ ${b.bitterMax}`));
    });
    const z = BANDS.zero_proof;
    return h('section', { class: 'fam-card cl-card', 'aria-labelledby': 'how-h' },
      h('h2', { id: 'how-h', class: 'cl-h2' }, 'How the tips work'),
      h('p', null, 'Each drink is sorted into a family by what is in it: ',
        h('b', null, 'zero-proof'), ' (under 0.5% ABV), ', h('b', null, 'highball'), ' (40%+ carbonated or mixer), ',
        h('b', null, 'sour'), ' (real acid from juice or cordial, plus sugar), ', h('b', null, 'spirit-forward'),
        ' (80%+ spirits, liqueurs, vermouth and bitters), or ', h('b', null, 'other'), '.'),
      h('div', { class: 'cl-scroll' }, h('table', { class: 'cl-table' },
        h('caption', { class: 'cl-muted' }, 'Target bands (after dilution)'),
        h('thead', null, h('tr', null, ['Family', 'ABV', 'Sugar g/100 ml', 'Acid', 'Bitter'].map((t) => h('th', { scope: 'col' }, t)))),
        h('tbody', null, rows))),
      h('p', null, 'Sours also check the sweet:sour ratio (sugar g/100 ml ÷ acid %), ', `${BANDS.sour.ratio[0]}-${BANDS.sour.ratio[1]}`,
        '. The tight Margarita sits near 5, the Whiskey Sour near 11.'),
      h('p', null, h('b', null, 'Zero-proof'), ` drinks have no alcohol backbone, so they are checked differently: sugar ${z.sugar[0]}-${z.sugar[1]} g/100 ml, `,
        `acid up to ${z.acid[1]}%, a structure score of at least ${z.structure} (bitterness + spice + half of smoke + bubbles + acidity), `,
        `and a flavor concentration of at least ${z.concentration} instead of an ABV floor. Sweet with nothing to cut it reads as cloying.`),
      h('p', null, 'For each flag the app tries cutting the biggest contributor, adding an in-stock ingredient, or changing the ice; it steps through practical amounts (⅛ oz, a dash, a drop) and keeps the smallest change that clears the flag without causing or worsening another. Bands were tuned so 11 classics and 3 zero-proof drinks land in "balanced".'),
      h('p', { class: 'cl-hint' }, 'Many bitters are 35-45% alcohol, but a dash or two leaves a long drink well under 0.5%. Turn on "strictly 0.0%" above for guests who avoid all alcohol.'));
  }

  app.on('settings', render);
  render();
  return { render };
}

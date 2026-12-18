/* Settings view: dilution assumptions and display options. */
import { h, clear, toast, downloadJson, pickJsonFile } from './ui.js';
import * as store from './store.js';
import { METHODS, ICE, DEFAULT_ASSUMPTIONS, mergeAssumptions, round } from './engine.js';
import { BANDS, FAMILY_LABELS } from './balance.js';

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
        h('tr', null, h('th', { scope: 'row' }, m.label),
          h('td', null, pctInput(a.dilution[k], (v) => setA('dilution', k, v), `${m.label} dilution percent`)),
          h('td', { class: 'cl-muted' }, Math.round(DEFAULT_ASSUMPTIONS.dilution[k] * 100) + '%')))));

    const ice = h('table', { class: 'cl-table' },
      h('caption', { class: 'fam-visually-hidden' }, 'Ice multipliers'),
      h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Ice'), h('th', { scope: 'col' }, 'Multiplier (%)'), h('th', { scope: 'col' }, 'Default'))),
      h('tbody', null, Object.entries(ICE).map(([k, m]) =>
        h('tr', null, h('th', { scope: 'row' }, m.label),
          h('td', null, pctInput(a.iceFactor[k], (v) => setA('iceFactor', k, v), `${m.label} multiplier percent`)),
          h('td', { class: 'cl-muted' }, Math.round(DEFAULT_ASSUMPTIONS.iceFactor[k] * 100) + '%')))));

    const kcal = h('input', { type: 'checkbox', checked: !!s.showKcal, id: 'set-kcal' });
    kcal.addEventListener('change', () => { s.showKcal = kcal.checked; app.saveSettings(); });
    const costBox = h('input', { type: 'checkbox', checked: !!s.showCost, id: 'set-cost' });
    costBox.addEventListener('change', () => { s.showCost = costBox.checked; app.saveSettings(); });
    const cur = h('input', { class: 'cl-input cl-num', type: 'text', id: 'set-cur', maxlength: 3, value: s.currency || '$', autocomplete: 'off' });
    cur.addEventListener('change', () => { s.currency = cur.value.trim().slice(0, 3) || '$'; app.saveSettings(); });
    const strict = h('input', { type: 'checkbox', checked: !!s.strictZero, id: 'set-strict' });
    strict.addEventListener('change', () => { s.strictZero = strict.checked; app.saveSettings(); });

    body.append(
      h('section', { class: 'fam-card cl-card', 'aria-labelledby': 'dil-h' },
        h('h2', { id: 'dil-h', class: 'cl-h2' }, 'Dilution assumptions'),
        h('p', { class: 'cl-muted' }, 'Water added as a share of the drink\'s volume before ice. Defaults sit in commonly cited ranges: about 20-30% for shaken and stirred, less for built, more for blended. Hard shakes and long stirs can run much higher (measured figures of 40-60% are common), so set these to match your bar.'),
        dil,
        h('h3', { class: 'cl-h3' }, 'Ice'),
        h('p', { class: 'cl-muted' }, 'Multiplies the method\'s dilution. Large cubes melt slower, crushed faster.'),
        ice,
        h('button', { type: 'button', class: 'fam-btn fam-btn--outline', onclick: () => { s.assumptions = {}; app.saveSettings(); render(); toast('Assumptions reset'); } }, 'Reset to defaults')),
      h('section', { class: 'fam-card cl-card', 'aria-labelledby': 'disp-h' },
        h('h2', { id: 'disp-h', class: 'cl-h2' }, 'Display'),
        h('label', { class: 'cl-check', for: 'set-kcal' }, kcal, ' Show calories (alcohol 7 kcal/g, sugar 4 kcal/g)'),
        h('label', { class: 'cl-check', for: 'set-strict' }, strict, ' Zero-proof: strictly 0.0% (never suggest bitters or kombucha that contain alcohol)'),
        h('label', { class: 'cl-check', for: 'set-cost' }, costBox, ' Pour cost (enter bottle size and price per ingredient in Inventory)'),
        s.showCost ? h('div', { class: 'cl-row' }, h('label', { for: 'set-cur', class: 'cl-label' }, 'Currency symbol'), cur) : null,
        h('p', { class: 'cl-hint' }, 'Prices are stored only in this browser and are never part of share links or the inventory file.')),
      howItWorks(),
      backup(),
      ...(app.settingsSections || []).map((fn) => fn()));
  }

  function backup() {
    return h('section', { class: 'fam-card cl-card', 'aria-labelledby': 'bk-h' },
      h('h2', { id: 'bk-h', class: 'cl-h2' }, 'Backup'),
      h('p', { class: 'cl-muted' }, 'Everything (inventory, recipes, menus, prices, settings) lives only in this browser. Export a backup now and then, and to move to a new phone.'),
      h('div', { class: 'cl-actions' },
        h('button', { type: 'button', class: 'fam-btn fam-btn--outline', onclick: () => {
          downloadJson('cocktail-lab-backup-' + new Date().toISOString().slice(0, 10) + '.json', store.exportAll());
          store.noteBackup();
        } }, 'Export everything'),
        h('button', { type: 'button', class: 'fam-btn fam-btn--outline', onclick: async () => {
          try {
            const data = await pickJsonFile();
            if (!data) return;
            if (!confirm('Restore this backup? It replaces your inventory, recipes, menus, prices and settings on this device.')) return;
            const done = store.importAll(data);
            toast('Restored: ' + done.join(', '));
            setTimeout(() => location.reload(), 600);
          } catch (e) { toast(e.message || 'Restore failed'); }
        } }, 'Restore backup')));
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

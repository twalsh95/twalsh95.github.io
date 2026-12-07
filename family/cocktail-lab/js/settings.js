/* Settings view: dilution assumptions and display options. */
import { h, clear, field, toast } from './ui.js';
import { METHODS, ICE, DEFAULT_ASSUMPTIONS, mergeAssumptions, round } from './engine.js';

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
        h('label', { class: 'cl-check', for: 'set-kcal' }, kcal, ' Show calories (alcohol 7 kcal/g, sugar 4 kcal/g)')),
      ...(app.settingsSections || []).map((fn) => fn()));
  }

  app.on('settings', render);
  render();
  return { render };
}

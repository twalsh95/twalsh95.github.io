/* Settings: units, seam allowance, clients, look, backup. */
import { h, clear, field, input, select, segmented, toast, download, pickFiles, confirmSheet } from './ui.js';
import { exportAll, importAll } from './backup.js';
import { fmtLen } from './units.js';

const SAS = [['0.635', '¼″ (6 mm)'], ['0.9525', '⅜″ (1 cm)'], ['1', '1 cm'], ['1.27', '½″ (1.3 cm)'], ['1.5', '1.5 cm'], ['1.5875', '⅝″ (1.6 cm)'], ['2.54', '1″ (2.5 cm)']];

export function mountSettings(root, app) {
  function render() {
    const s = app.state.settings;
    clear(root);
    const sa = select(SAS, String(s.sa));
    sa.addEventListener('change', () => { s.sa = Number(sa.value); app.saveSettings(); });
    const clients = h('input', { type: 'checkbox', checked: !!s.clients, id: 'st-clients' });
    clients.addEventListener('change', () => { s.clients = clients.checked; app.saveSettings(); render(); });
    const cur = input({ value: s.currency, maxlength: 3, class: 'bn-input bn-input--num', style: 'max-width:5rem;text-align:left' });
    cur.addEventListener('change', () => { s.currency = cur.value.trim().slice(0, 3) || '$'; app.saveSettings(); });
    const rate = input({ value: s.rate ? String(s.rate) : '', inputmode: 'decimal', class: 'bn-input bn-input--num', placeholder: '0' });
    rate.addEventListener('change', () => { const v = parseFloat(rate.value.replace(',', '.')); s.rate = isFinite(v) && v > 0 ? v : 0; app.saveSettings(); });

    root.append(
      h('div', { class: 'bn-page-head' }, h('div', null, h('p', { class: 'bn-kicker' }, 'Bench'), h('h2', { class: 'bn-title' }, 'Settings'))),

      h('section', { class: 'bn-card' },
        h('h3', { class: 'bn-h2' }, 'Guide'),
        h('p', { class: 'bn-muted' }, 'What each tab does, how to measure, and how to keep your work safe.'),
        h('a', { class: 'fam-btn fam-btn--outline', href: '#help' }, 'Open the guide')),

      h('section', { class: 'bn-card' },
        h('h3', { class: 'bn-h2' }, 'Measuring'),
        field('Units', h('div', null, segmented([['in', 'Inches'], ['cm', 'Centimetres']], s.unit, (u) => { s.unit = u; app.saveSettings(); }, 'Units')),
          'The default everywhere. Each person can have their own in Measure.'),
        field('Seam allowance', sa, 'Used by the fabric and circle skirt calculators.')),

      h('section', { class: 'bn-card' },
        h('h3', { class: 'bn-h2' }, 'Clients'),
        h('label', { class: 'bn-check', for: 'st-clients' }, clients, 'I sew for clients'),
        h('p', { class: 'bn-hint' }, 'Adds contact details to people, and time tracking with costs and a quoted price to projects.'),
        s.clients ? h('div', { class: 'bn-grid2', style: 'margin-top:.75rem' },
          field('Currency', cur), field(`Hourly rate (${s.currency})`, rate)) : null),

      h('section', { class: 'bn-card' },
        h('h3', { class: 'bn-h2' }, 'Look'),
        segmented([['dark', 'Dark'], ['light', 'Light']], s.theme === 'light' ? 'light' : 'dark', (t) => { s.theme = t; app.saveSettings(); }, 'Theme')),

      h('section', { class: 'bn-card' },
        h('h3', { class: 'bn-h2' }, 'Backup'),
        h('p', { class: 'bn-muted' }, 'Everything is saved in this browser on this device only. Export a backup now and then, and to move to a new phone or computer. ',
          h('a', { href: '#help/safe' }, 'Keeping your work safe'), '.'),
        h('div', { class: 'bn-actions' },
          h('button', { type: 'button', class: 'fam-btn', onclick: async () => {
            toast('Making the backup…');
            try {
              const data = await exportAll(app.state.settings);
              const json = JSON.stringify(data);
              const name = 'bench-backup-' + new Date().toISOString().slice(0, 10) + '.json';
              const file = new File([json], name, { type: 'application/json' });
              if (navigator.canShare && navigator.canShare({ files: [file] }) && /iPhone|iPad|Android/i.test(navigator.userAgent)) {
                try { await navigator.share({ files: [file], title: 'Bench backup' }); } catch (e) { if (!e || e.name !== 'AbortError') download(name, file); }
              } else download(name, file);
              if (window.Family) window.Family.store.set('bench:backupMeta', { ...(window.Family.store.get('bench:backupMeta', {}) || {}), lastBackup: Date.now(), snoozeUntil: 0 });
              document.querySelectorAll('.bn-backup-nudge').forEach((n) => n.remove());
              toast(`Backup ready (${Math.max(1, Math.round(json.length / 1024 / 1024 * 10) / 10)} MB)`);
            } catch (e) { toast(e.message || 'Backup failed'); }
          } }, 'Export everything'),
          h('button', { type: 'button', class: 'fam-btn fam-btn--outline', onclick: async () => {
            const [file] = await pickFiles('application/json,.json');
            if (!file) return;
            let data;
            try { data = JSON.parse(await file.text()); } catch (e) { toast('That file isn\'t a Bench backup.'); return; }
            if (!(await confirmSheet('Restore this backup?', 'Everything in Bench on this device is replaced with what\'s in the file.', 'Restore', true))) return;
            try {
              const c = await importAll(data);
              if (data.settings) { app.state.settings = { ...app.state.settings, ...data.settings }; app.saveSettings(); }
              toast(`Restored ${c.projects || 0} projects, ${c.sketches || 0} sketches, ${c.people || 0} people`);
              setTimeout(() => location.reload(), 900);
            } catch (e) { toast(e.message || 'Restore failed'); }
          } }, 'Restore backup'))));
  }
  app.on('route', (r) => { if (r.view === 'settings') render(); });
  app.on('settings', () => { if (location.hash.startsWith('#settings')) render(); });
}

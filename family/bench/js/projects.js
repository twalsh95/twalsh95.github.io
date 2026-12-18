/* Projects: one per garment, from idea to done. */
import { h, clear, sheet, confirmSheet, field, input, select, toast, uid, today, fmtDate, money, emptyState, icon, pickFiles } from './ui.js';
import { addPhoto, deletePhoto, photoImg, photoUrl } from './photos.js';
import { fmtLen, parseLen, toUnit } from './units.js';

export const STATUSES = [['idea', 'Idea'], ['planning', 'Planning'], ['cutting', 'Cutting'], ['sewing', 'Sewing'], ['fitting', 'Fitting'], ['done', 'Done']];
const LABEL = Object.fromEntries(STATUSES);
const GARMENT_IDEAS = ['Dress', 'Skirt', 'Trousers', 'Shirt', 'Blouse', 'Top', 'Jacket', 'Blazer', 'Coat', 'Waistcoat', 'Jumpsuit', 'Alteration'];

export function blankProject(extra = {}) {
  return { id: uid('j'), title: 'Untitled project', status: 'idea', personId: 'me', garment: '', due: '', notes: '',
    photoIds: [], fabrics: [], materials: [], hours: [], price: null, ...extra };
}

export function mountProjects(root, app) {
  let current = { parts: ['projects'] };
  let filter = 'active';

  function render() {
    clear(root);
    const id = current.parts[1];
    if (!id) return renderList();
    const p = app.project(id);
    if (!p) { root.append(emptyState('Not found', 'That project may have been deleted.', h('a', { class: 'fam-btn', href: '#projects' }, 'All projects'))); return; }
    renderProject(p);
  }

  /* ---------- List ---------- */
  function renderList() {
    root.append(h('div', { class: 'bn-page-head' },
      h('div', null, h('p', { class: 'bn-kicker' }, 'On the bench'), h('h2', { class: 'bn-title' }, 'Projects')),
      h('button', { type: 'button', class: 'fam-btn fam-btn--small', onclick: newProject }, icon('plus', 18), 'New')));
    const all = app.state.projects;
    if (!all.length) {
      root.append(emptyState('Nothing on the bench yet', 'A project holds everything for one garment: photos, fabric, sketches, notes and who it\'s for.',
        h('button', { type: 'button', class: 'fam-btn', onclick: newProject }, 'Start a project')));
      return;
    }
    const chips = [['active', 'In progress'], ...STATUSES, ['all', 'All']];
    const bar = h('div', { class: 'bn-chips', role: 'group', 'aria-label': 'Show' });
    for (const [k, l] of chips) {
      const n = k === 'all' ? all.length : k === 'active' ? all.filter((p) => p.status !== 'done').length : all.filter((p) => p.status === k).length;
      if (n === 0 && k !== 'active' && k !== 'all' && k !== filter) continue;
      bar.append(h('button', { type: 'button', class: 'bn-chip', 'aria-pressed': String(filter === k), onclick: () => { filter = k; render(); } }, `${l} ${n}`));
    }
    root.append(bar);
    const shown = all.filter((p) => filter === 'all' ? true : filter === 'active' ? p.status !== 'done' : p.status === filter)
      .sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999') || b.updatedAt - a.updatedAt);
    if (!shown.length) { root.append(h('p', { class: 'bn-muted' }, 'Nothing here.')); return; }
    root.append(h('div', { class: 'bn-pgrid' }, shown.map(card)));
  }

  function card(p) {
    const cover = h('span', { class: 'bn-pcard__cover' });
    const sk = app.state.sketches.filter((s) => s.projectId === p.id && s.thumb).sort((a, b) => b.updatedAt - a.updatedAt)[0];
    if (p.photoIds && p.photoIds.length) cover.append(photoImg(p.photoIds[0], ''));
    else if (sk) { cover.style.background = 'var(--bn-paper)'; cover.append(h('img', { src: sk.thumb, alt: '', style: 'object-fit:contain' })); }
    else cover.append(h('span', { class: 'bn-mono', 'aria-hidden': 'true' }, (p.title || '?').trim()[0] || '?'));
    cover.append(h('span', { class: 'bn-badge bn-pcard__badge' + (p.status === 'done' ? ' bn-badge--done' : '') }, LABEL[p.status] || p.status));
    const who = app.person(p.personId);
    const meta = [p.garment, who && !who.isMe ? who.name : null, p.due && p.status !== 'done' ? 'due ' + fmtDate(p.due, { month: 'short', day: 'numeric' }) : null].filter(Boolean).join(' · ');
    return h('a', { class: 'bn-pcard', href: '#projects/' + p.id }, cover, h('span', { class: 'bn-pcard__title' }, p.title), meta ? h('span', { class: 'bn-pcard__meta' }, meta) : null);
  }

  async function newProject() {
    const p = await app.save('projects', blankProject());
    app.go('projects/' + p.id);
  }

  /* ---------- One project ---------- */
  function renderProject(p) {
    const s = app.state.settings;
    const unit = app.unit;
    const save = () => app.save('projects', p);
    const title = h('input', { class: 'bn-input bn-input--title', value: p.title, 'aria-label': 'Project name', autocomplete: 'off' });
    title.addEventListener('change', () => { p.title = title.value.trim() || 'Untitled project'; save(); });
    title.addEventListener('focus', () => { if (p.title === 'Untitled project') title.select(); });

    const steps = h('div', { class: 'bn-steps', role: 'group', 'aria-label': 'Status' });
    const idx = STATUSES.findIndex(([k]) => k === p.status);
    STATUSES.forEach(([k, l], i) => steps.append(h('button', { type: 'button', 'aria-pressed': String(k === p.status), class: i < idx ? 'is-past' : null,
      onclick: () => { p.status = k; save(); render(); } }, l)));

    const people = select([['', 'Nobody in particular'], ...app.people().map((x) => [x.id, x.name])], p.personId || '');
    people.addEventListener('change', () => { p.personId = people.value; save(); });
    const garment = input({ value: p.garment, list: 'bn-garments', autocomplete: 'off', placeholder: 'Dress, jacket…' });
    garment.addEventListener('change', () => { p.garment = garment.value.trim(); save(); });
    const due = input({ type: 'date', value: p.due || '' });
    due.addEventListener('change', () => { p.due = due.value; save(); });
    const notes = h('textarea', { class: 'bn-input', rows: 5, placeholder: 'Pattern, alterations, fitting notes, what to do next…' }, p.notes || '');
    notes.addEventListener('change', () => { p.notes = notes.value; save(); });

    root.append(
      h('a', { class: 'bn-backlink', href: '#projects' }, icon('back', 16), 'Projects'),
      title, steps,
      h('datalist', { id: 'bn-garments' }, GARMENT_IDEAS.map((g) => h('option', { value: g }))),
      h('div', { class: 'bn-grid2' }, field('Garment', garment), field('Due', due)),
      field(s.clients ? 'For (client)' : 'For', people));

    // Photos
    const grid = h('div', { class: 'bn-photos' });
    for (const pid of p.photoIds || []) {
      grid.append(h('button', { type: 'button', class: 'bn-photo', 'aria-label': 'Open photo', onclick: () => viewPhoto(p, pid) }, photoImg(pid, '')));
    }
    grid.append(h('button', { type: 'button', class: 'bn-photo bn-photo--add', onclick: async () => {
      const files = await pickFiles('image/*', true);
      if (!files.length) return;
      toast(files.length > 1 ? `Adding ${files.length} photos…` : 'Adding photo…');
      for (const f of files) {
        try { const rec = await addPhoto(f); p.photoIds = [...(p.photoIds || []), rec.id]; }
        catch (e) { toast(e.message || 'Could not add that photo.'); }
      }
      await save(); render();
    } }, icon('camera'), 'Add'));
    root.append(h('h3', { class: 'bn-h3' }, 'Photos'), grid);

    // Sketches
    const sks = app.state.sketches.filter((x) => x.projectId === p.id);
    root.append(h('h3', { class: 'bn-h3' }, 'Sketches'),
      h('div', { class: 'bn-photos' },
        sks.map((x) => h('a', { class: 'bn-photo bn-photo--sketch', href: '#sketch/' + x.id, 'aria-label': 'Open sketch ' + x.title }, x.thumb ? h('img', { src: x.thumb, alt: '' }) : null)),
        h('a', { class: 'bn-photo bn-photo--add', href: `#sketch/new/${p.personId || 'std'}/${p.id}` }, icon('sketch'), 'Sketch')));

    // Fabric
    root.append(h('h3', { class: 'bn-h3' }, 'Fabric'), fabricList(p, unit, save));
    // Materials
    root.append(h('h3', { class: 'bn-h3' }, 'Notions and materials'), materialList(p, save));
    // Notes
    root.append(h('h3', { class: 'bn-h3' }, 'Notes'), notes);
    // Hours & pricing (client mode)
    if (s.clients) root.append(h('h3', { class: 'bn-h3' }, 'Time and price'), hoursBlock(p, save));

    root.append(h('div', { class: 'bn-actions' },
      h('button', { type: 'button', class: 'fam-btn fam-btn--quiet', onclick: async () => {
        if (!(await confirmSheet('Delete this project?', 'Its photos are deleted too. Sketches stay in the Sketch tab.', 'Delete', true))) return;
        for (const pid of p.photoIds || []) await deletePhoto(pid);
        for (const x of sks) { x.projectId = null; await app.save('sketches', x); }
        await app.remove('projects', p.id);
        app.go('projects');
      } }, icon('trash', 18), 'Delete project')));
  }

  function viewPhoto(p, pid) {
    sheet('Photo', (close) => {
      const img = h('img', { alt: 'Project photo' });
      photoUrl(pid, 'full').then((u) => { if (u) img.src = u; });
      return [h('div', { class: 'bn-viewer' }, img),
        h('div', { class: 'bn-actions' },
          h('button', { type: 'button', class: 'fam-btn fam-btn--outline', onclick: async () => {
            p.photoIds = [pid, ...p.photoIds.filter((x) => x !== pid)]; await app.save('projects', p); close(); render(); toast('Set as cover');
          } }, 'Make it the cover'),
          h('button', { type: 'button', class: 'fam-btn fam-btn--quiet', onclick: async () => {
            p.photoIds = p.photoIds.filter((x) => x !== pid); await app.save('projects', p); await deletePhoto(pid); close(); render();
          } }, 'Delete photo'))];
    });
  }

  function fabricList(p, unit, save) {
    const wrap = h('div');
    const draw = () => {
      clear(wrap);
      const list = h('ul', { class: 'bn-list' });
      for (const f of p.fabrics || []) {
        list.append(h('li', null, h('button', { type: 'button', class: 'bn-item', onclick: () => editFabric(p, f, unit).then((r) => { if (r) { save(); draw(); } }) },
          f.photoId ? h('span', { style: 'width:3rem;height:3rem;flex:none;overflow:hidden' }, photoImg(f.photoId, '', 'thumb')) : null,
          h('span', { class: 'bn-item__main' },
            h('span', { class: 'bn-item__title', style: 'font-size:1.0625rem' }, f.name || 'Fabric'),
            h('span', { class: 'bn-item__meta' }, [f.content, f.amount ? fmtLen(f.amount, unit === 'in' ? 'in' : 'cm') : null, f.cost ? money(f.cost, app.state.settings.currency) : null].filter(Boolean).join(' · '))))));
      }
      wrap.append(list, h('button', { type: 'button', class: 'bn-linkbtn', onclick: async () => {
        const f = { id: uid('f'), name: '', content: '', width: null, amount: null, cost: null, photoId: null };
        const r = await editFabric(p, f, unit);
        if (r) { p.fabrics = [...(p.fabrics || []), f]; save(); draw(); }
      } }, '+ Add fabric'));
    };
    draw();
    return wrap;
  }

  function editFabric(p, f, unit) {
    const name = input({ value: f.name, placeholder: 'Wool crepe, navy', autocomplete: 'off' });
    const content = input({ value: f.content, placeholder: '100% wool', autocomplete: 'off' });
    const width = input({ value: f.width ? toUnit(f.width, unit) : '', inputmode: 'decimal', class: 'bn-input bn-input--num' });
    const amount = input({ value: f.amount ? toUnit(f.amount, unit) : '', inputmode: 'decimal', class: 'bn-input bn-input--num' });
    const cost = input({ value: f.cost != null ? String(f.cost) : '', inputmode: 'decimal', class: 'bn-input bn-input--num' });
    const care = input({ value: f.care || '', placeholder: 'Pre-washed? Dry clean?', autocomplete: 'off' });
    let photoId = f.photoId;
    const sw = h('div', { class: 'bn-photos', style: 'grid-template-columns: 6rem' });
    const drawSw = () => {
      clear(sw);
      sw.append(h('button', { type: 'button', class: 'bn-photo' + (photoId ? '' : ' bn-photo--add'), onclick: async () => {
        const [file] = await pickFiles('image/*');
        if (!file) return;
        const rec = await addPhoto(file); photoId = rec.id; drawSw();
      } }, photoId ? photoImg(photoId, 'Swatch') : [icon('camera'), 'Swatch']));
    };
    drawSw();
    return sheet(f.name ? 'Edit fabric' : 'Add fabric', (close) => h('form', { onsubmit: (e) => {
      e.preventDefault();
      f.name = name.value.trim(); f.content = content.value.trim(); f.care = care.value.trim();
      const w = parseLen(width.value, unit), a = parseLen(amount.value, unit), c = parseFloat(cost.value.replace(',', '.'));
      f.width = w > 0 ? w : null; f.amount = a > 0 ? a : null; f.cost = isFinite(c) ? c : null; f.photoId = photoId;
      close(true);
    } },
      sw, h('p', { class: 'bn-hint' }, 'A swatch photo can be used for colours in the Sketch tab.'),
      field('Name', name), field('Fibre content', content),
      h('div', { class: 'bn-grid2' },
        field(`Width (${unit})`, width), field(`Bought (${unit})`, amount, unit === 'in' ? '1 yd = 36″' : '1 m = 100 cm')),
      h('div', { class: 'bn-grid2' }, field(`Cost (${app.state.settings.currency})`, cost), field('Care', care)),
      h('div', { class: 'bn-actions' },
        h('button', { type: 'submit', class: 'fam-btn' }, 'Save'),
        p.fabrics && p.fabrics.includes(f) ? h('button', { type: 'button', class: 'fam-btn fam-btn--quiet', onclick: () => { p.fabrics = p.fabrics.filter((x) => x !== f); close(true); } }, 'Remove') : null)));
  }

  function materialList(p, save) {
    const cur = app.state.settings.currency;
    const wrap = h('div');
    const draw = () => {
      clear(wrap);
      const ul = h('ul', { class: 'bn-lines' });
      for (const m of p.materials || []) {
        const name = input({ value: m.name, 'aria-label': 'Item', placeholder: 'Zip, thread, interfacing…', autocomplete: 'off' });
        const cost = input({ value: m.cost != null ? String(m.cost) : '', 'aria-label': 'Cost', inputmode: 'decimal', class: 'bn-input bn-input--num', style: 'max-width:5.5rem', placeholder: cur });
        name.addEventListener('change', () => { m.name = name.value; save(); });
        cost.addEventListener('change', () => { const c = parseFloat(cost.value.replace(',', '.')); m.cost = isFinite(c) ? c : null; save(); draw(); });
        ul.append(h('li', { class: 'bn-line' }, name, cost, h('button', { type: 'button', class: 'bn-line__x', 'aria-label': 'Remove ' + (m.name || 'item'), onclick: () => { p.materials = p.materials.filter((x) => x !== m); save(); draw(); } }, '✕')));
      }
      const total = [...(p.materials || []), ...(p.fabrics || [])].reduce((s, x) => s + (x.cost || 0), 0);
      wrap.append(...[ul,
        h('button', { type: 'button', class: 'bn-linkbtn', onclick: () => { p.materials = [...(p.materials || []), { name: '', cost: null }]; save(); draw(); const all = wrap.querySelectorAll('.bn-line input'); if (all.length) all[all.length - 2].focus(); } }, '+ Add an item'),
        total ? h('div', { class: 'bn-total' }, h('span', null, 'Materials and fabric'), h('span', null, money(total, cur))) : null].filter(Boolean));
    };
    draw();
    return wrap;
  }

  function hoursBlock(p, save) {
    const s = app.state.settings;
    const wrap = h('div');
    const draw = () => {
      clear(wrap);
      const hrs = (p.hours || []).reduce((a, x) => a + (x.h || 0), 0);
      const mats = [...(p.materials || []), ...(p.fabrics || [])].reduce((a, x) => a + (x.cost || 0), 0);
      const hIn = input({ inputmode: 'decimal', class: 'bn-input bn-input--num', placeholder: 'hrs', 'aria-label': 'Hours' });
      const what = input({ placeholder: 'What you did', 'aria-label': 'What you did', autocomplete: 'off' });
      const price = input({ inputmode: 'decimal', class: 'bn-input bn-input--num', value: p.price != null ? String(p.price) : '', 'aria-label': 'Price quoted' });
      price.addEventListener('change', () => { const v = parseFloat(price.value.replace(',', '.')); p.price = isFinite(v) ? v : null; save(); draw(); });
      wrap.append(
        h('ul', { class: 'bn-list' }, (p.hours || []).map((x) => h('li', { class: 'bn-row', style: 'min-height:2.75rem' },
          h('span', { class: 'bn-grow' }, `${fmtDate(x.date, { month: 'short', day: 'numeric' })} · ${x.what || 'Work'}`),
          h('b', null, `${x.h} h`),
          h('button', { type: 'button', class: 'bn-line__x', 'aria-label': 'Remove', onclick: () => { p.hours = p.hours.filter((y) => y !== x); save(); draw(); } }, '✕')))),
        h('form', { class: 'bn-row', style: 'margin:.5rem 0', onsubmit: (e) => {
          e.preventDefault();
          const v = parseFloat(hIn.value.replace(',', '.'));
          if (!(v > 0)) { hIn.focus(); return; }
          p.hours = [...(p.hours || []), { date: today(), h: Math.round(v * 100) / 100, what: what.value.trim() }]; save(); draw();
        } }, hIn, what, h('button', { type: 'submit', class: 'fam-btn fam-btn--small' }, 'Log')),
        h('table', { class: 'bn-table' }, h('tbody', null,
          h('tr', null, h('td', null, 'Time'), h('td', { class: 'r' }, `${Math.round(hrs * 100) / 100} h`)),
          s.rate ? h('tr', null, h('td', null, `Labour at ${money(s.rate, s.currency)}/h`), h('td', { class: 'r' }, money(hrs * s.rate, s.currency))) : null,
          h('tr', null, h('td', null, 'Materials'), h('td', { class: 'r' }, money(mats, s.currency))),
          s.rate ? h('tr', null, h('td', null, h('b', null, 'Cost to you')), h('td', { class: 'r' }, h('b', null, money(hrs * s.rate + mats, s.currency)))) : null)),
        field(`Price quoted (${s.currency})`, price, s.rate ? null : 'Set an hourly rate in Settings to see labour cost.'));
    };
    draw();
    return wrap;
  }

  app.on('route', (r) => { if (r.view === 'projects') { current = r; render(); } });
  app.on('change', (kind) => { if ((kind === 'projects' || kind === 'sketches') && current.parts[0] === 'projects' && !current.parts[1]) render(); });
  app.on('settings', () => { if (current.parts[0] === 'projects' && location.hash.startsWith('#projects')) render(); });
}

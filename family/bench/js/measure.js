/* Measure: people (her, friends, later clients) and their dated measurements. */
import { h, clear, sheet, confirmSheet, field, input, select, segmented, toast, uid, today, fmtDate, emptyState, icon } from './ui.js';
import { MEASURES, GROUPS, BY_KEY, BASES, fillBody, latest, previous, takenOn } from './measures.js';
import { build, svg, measureMarks } from './figure.js';
import { fmtLen, toUnit, parseLen, CM_PER_IN } from './units.js';

const ESSENTIALS = ['height', 'bust', 'waist', 'hip'];

/* The figure for a person, drawn on paper. */
export function personFigure(person, opts = {}) {
  const { m, estimated } = fillBody(latest(person), person.base);
  const geo = build(m, { pose: opts.pose || 'front', base: person.base, guides: opts.guides !== false });
  return { svg: svg(geo, { width: opts.width, label: `${person.name}'s figure`, marksExtra: opts.key ? measureMarks(opts.key, geo) : null }), estimated, m };
}

export function diagram(person, key) {
  const def = BY_KEY[key];
  const base = person ? person.base : 'feminine';
  const vals = person ? latest(person) : {};
  const { m } = fillBody(vals, base);
  const geo = build(m, { pose: def.view, base, guides: false });
  return svg(geo, { label: `Where to measure: ${def.label}`, marksExtra: measureMarks(key, geo) });
}

export function unitOf(app, person) { return (person && person.unit) || app.unit; }

/* Store one value (cm) in today's entry. */
export function recordValue(person, key, cm) {
  const d = today();
  person.history = person.history || [];
  let entry = person.history.find((e) => e.date === d);
  if (!entry) { entry = { date: d, values: {} }; person.history.push(entry); }
  if (cm == null) delete entry.values[key]; else entry.values[key] = Math.round(cm * 100) / 100;
  if (!Object.keys(entry.values).length) person.history = person.history.filter((e) => e !== entry);
}

export function mountMeasure(root, app) {
  let current = { parts: ['measure'] };

  function render() {
    const [, id, mode, scope] = current.parts;
    clear(root);
    if (!id) return renderList();
    const person = app.person(id);
    if (!person) { root.append(emptyState('Not found', 'That person may have been deleted.', h('a', { class: 'fam-btn', href: '#measure' }, 'All people'))); return; }
    if (mode === 'take') return renderTake(person, scope === 'all' ? MEASURES.map((d) => d.key) : ESSENTIALS);
    renderPerson(person);
  }

  /* ---------- People ---------- */
  function renderList() {
    const clients = app.state.settings.clients;
    root.append(
      h('div', { class: 'bn-page-head' },
        h('div', null, h('p', { class: 'bn-kicker' }, 'Measure'), h('h2', { class: 'bn-title' }, clients ? 'Clients' : 'People')),
        h('button', { type: 'button', class: 'fam-btn fam-btn--small', onclick: addPerson }, icon('plus', 18), clients ? 'Client' : 'Person')),
      h('p', { class: 'bn-lede' }, 'Measurements for you and anyone you sew for. Each person also gets a figure in the Sketch tab, drawn to their measurements.'));
    const list = h('ul', { class: 'bn-list' });
    for (const p of app.people()) {
      const vals = latest(p);
      const n = Object.keys(vals).length;
      const last = (p.history || []).map((e) => e.date).sort().pop();
      list.append(h('li', null, h('a', { class: 'bn-item', href: '#measure/' + p.id },
        h('span', { class: 'bn-item__main' },
          h('span', { class: 'bn-item__title' }, p.name),
          h('span', { class: 'bn-item__meta' }, n ? `${n} measurement${n === 1 ? '' : 's'} · ${fmtDate(last)}` : 'No measurements yet')))));
    }
    root.append(list);
  }

  async function addPerson() {
    const clients = app.state.settings.clients;
    const res = await personSheet(app, { name: '', base: 'feminine' }, clients ? 'New client' : 'New person');
    if (!res) return;
    const p = await app.save('people', { id: uid('h'), history: [], ...res });
    app.go('measure/' + p.id);
  }

  /* ---------- One person ---------- */
  function renderPerson(p) {
    const unit = unitOf(app, p);
    const vals = latest(p), prev = previous(p), when = takenOn(p);
    const { svg: fig, estimated } = personFigure(p, { width: null });
    const missingEss = ESSENTIALS.filter((k) => !vals[k]);

    root.append(
      h('a', { class: 'bn-backlink', href: '#measure' }, icon('back', 16), app.state.settings.clients ? 'Clients' : 'People'),
      h('div', { class: 'bn-page-head' },
        h('div', null, h('p', { class: 'bn-kicker' }, p.isMe ? 'You' : (app.state.settings.clients ? 'Client' : 'Measurements')), h('h2', { class: 'bn-title bn-title--sm' }, p.name)),
        segmented([['in', 'in'], ['cm', 'cm']], unit, (u) => { p.unit = u; app.save('people', p).then(render); }, 'Units')),
      h('div', { class: 'bn-figure-card bn-card' },
        h('div', { class: 'bn-diagram', html: fig }),
        h('div', null,
          h('p', { class: 'bn-muted' }, missingEss.length
            ? `Add ${missingEss.map((k) => BY_KEY[k].label.toLowerCase()).join(', ')} and the figure takes their shape.`
            : estimated.length ? `Drawn from ${MEASURES.length - estimated.length} measurements; the rest are typical for that height.` : 'Drawn from every measurement.'),
          h('a', { class: 'fam-btn fam-btn--small fam-btn--outline', href: '#sketch/new/' + p.id }, 'Sketch on this figure'))),
      h('div', { class: 'bn-actions' },
        h('a', { class: 'fam-btn', href: `#measure/${p.id}/take` }, 'Take the essentials'),
        h('a', { class: 'fam-btn fam-btn--outline', href: `#measure/${p.id}/take/all` }, 'Take them all')));

    for (const [g, label] of GROUPS) {
      const sec = h('div', { class: 'bn-mgroup' }, h('h3', { class: 'bn-h3' }, label));
      for (const def of MEASURES.filter((d) => d.group === g)) {
        const v = vals[def.key];
        const d = v && prev[def.key] ? v - prev[def.key] : 0;
        const deltaText = Math.abs(d) >= (unit === 'in' ? CM_PER_IN / 16 : 0.1)
          ? (d > 0 ? '+' : '') + fmtLen(d, unit) : '';
        sec.append(h('button', { type: 'button', class: 'bn-mrow', onclick: () => editOne(p, def.key) },
          h('span', { class: 'bn-mrow__label' }, def.label),
          h('span', { class: 'bn-mrow__delta', title: when[def.key] ? 'Since the time before' : null }, deltaText),
          h('span', { class: 'bn-mrow__val' + (v ? '' : ' is-empty') }, v ? fmtLen(v, unit) : 'Add')));
      }
      root.append(sec);
    }

    const hist = [...(p.history || [])].sort((a, b) => b.date.localeCompare(a.date));
    if (hist.length) {
      root.append(h('h3', { class: 'bn-h3' }, 'History'),
        h('ul', { class: 'bn-list bn-history' }, hist.map((e) => h('li', null,
          h('div', { class: 'bn-row' },
            h('span', { class: 'bn-grow' }, h('b', null, fmtDate(e.date)), h('span', { class: 'bn-muted' }, ` · ${Object.keys(e.values).length} taken`)),
            h('button', { type: 'button', class: 'bn-linkbtn', onclick: () => showEntry(p, e) }, 'View'))))));
    }

    if (app.state.settings.clients && !p.isMe && (p.phone || p.email)) {
      root.append(h('h3', { class: 'bn-h3' }, 'Contact'),
        h('p', null, p.phone ? h('a', { href: 'tel:' + p.phone }, p.phone) : null, p.phone && p.email ? ' · ' : '', p.email ? h('a', { href: 'mailto:' + p.email }, p.email) : null));
    }
    if (p.notes) root.append(h('h3', { class: 'bn-h3' }, 'Notes'), h('p', { style: 'white-space: pre-line' }, p.notes));

    root.append(h('div', { class: 'bn-actions' },
      h('button', { type: 'button', class: 'fam-btn fam-btn--outline', onclick: async () => {
        const res = await personSheet(app, p, 'Edit details');
        if (res) { Object.assign(p, res); await app.save('people', p); render(); }
      } }, 'Edit details'),
      p.isMe ? null : h('button', { type: 'button', class: 'fam-btn fam-btn--quiet', onclick: async () => {
        if (!(await confirmSheet('Delete ' + p.name + '?', 'Their measurements are deleted. Projects and sketches for them stay.', 'Delete', true))) return;
        await app.remove('people', p.id); app.go('measure');
      } }, 'Delete')));
  }

  async function editOne(p, key) {
    const def = BY_KEY[key];
    const unit = unitOf(app, p);
    const cur = latest(p)[key];
    const box = input({ inputmode: 'decimal', class: 'bn-input bn-input--num', value: cur ? toUnit(cur, unit) : '', autocomplete: 'off' });
    const res = await sheet(def.label, (close) => [
      h('div', { class: 'bn-diagram', html: diagram(p, key) }),
      h('p', { class: 'bn-hint', style: 'margin: .75rem 0' }, def.how),
      h('form', { onsubmit: (e) => { e.preventDefault(); close(box.value); } },
        field(`Today's measurement (${unit === 'in' ? 'inches' : 'cm'})`, h('div', { class: 'bn-inline' }, box, h('span', { class: 'bn-unit' }, unit)),
          unit === 'in' ? 'Fractions work: 34 1/2 or 34.5.' : null),
        h('div', { class: 'bn-actions' },
          h('button', { class: 'fam-btn', type: 'submit' }, 'Save'),
          cur ? h('button', { class: 'fam-btn fam-btn--quiet', type: 'button', onclick: () => close('') }, 'Clear today\'s') : null))
    ]);
    if (res === undefined) return;
    const cm = res === '' ? null : parseLen(res, unit);
    if (res !== '' && !(cm > 0)) { toast('That doesn\'t look like a number.'); return; }
    recordValue(p, key, cm);
    await app.save('people', p);
    render();
  }

  function showEntry(p, e) {
    const unit = unitOf(app, p);
    sheet(fmtDate(e.date), (close) => [
      h('table', { class: 'bn-table' }, h('tbody', null, MEASURES.filter((d) => e.values[d.key]).map((d) =>
        h('tr', null, h('td', null, d.label), h('td', { class: 'r' }, fmtLen(e.values[d.key], unit)))))),
      h('div', { class: 'bn-actions' },
        h('button', { type: 'button', class: 'fam-btn fam-btn--quiet', onclick: async () => {
          if (!(await confirmSheet('Delete this entry?', `The measurements taken on ${fmtDate(e.date)} are removed.`, 'Delete', true))) return;
          p.history = p.history.filter((x) => x !== e);
          await app.save('people', p); close(); render();
        } }, 'Delete this entry'))
    ]);
  }

  /* ---------- Step-by-step ---------- */
  function renderTake(p, keys) {
    const unit = unitOf(app, p);
    const vals = latest(p);
    let i = 0;
    const taken = {};
    const wrap = h('div', { class: 'bn-take' });
    root.append(h('a', { class: 'bn-backlink', href: '#measure/' + p.id }, icon('back', 16), p.name), wrap);

    function step() {
      clear(wrap);
      const key = keys[i], def = BY_KEY[key];
      const box = input({ inputmode: 'decimal', class: 'bn-input', value: taken[key] ? toUnit(taken[key], unit) : '', autocomplete: 'off', 'aria-label': def.label + ' in ' + unit });
      const save = () => {
        const v = box.value.trim();
        if (!v) { delete taken[key]; return true; }
        const cm = parseLen(v, unit);
        if (!(cm > 0)) { toast('That doesn\'t look like a number.'); box.focus(); return false; }
        taken[key] = cm; return true;
      };
      const next = async () => {
        if (!save()) return;
        if (i < keys.length - 1) { i++; step(); return; }
        const n = Object.keys(taken).length;
        if (n) { for (const [k, v] of Object.entries(taken)) recordValue(p, k, v); await app.save('people', p); toast(`Saved ${n} measurement${n === 1 ? '' : 's'}`); }
        app.go('measure/' + p.id);
      };
      wrap.append(
        h('div', { class: 'bn-take__progress', 'aria-hidden': 'true' }, h('span', { style: `width:${((i + 1) / keys.length) * 100}%` })),
        h('p', { class: 'bn-kicker' }, `${i + 1} of ${keys.length}`),
        h('h2', { class: 'bn-title bn-title--sm' }, def.label),
        h('div', { class: 'bn-diagram', html: diagram(p, key) }),
        h('p', { class: 'bn-muted' }, def.how),
        h('form', { onsubmit: (e) => { e.preventDefault(); next(); } },
          h('div', { class: 'bn-take__input' }, box, h('span', { class: 'bn-unit' }, unit)),
          vals[key] ? h('p', { class: 'bn-hint' }, `Last time: ${fmtLen(vals[key], unit)}`) : null,
          h('div', { class: 'bn-actions' },
            i > 0 ? h('button', { type: 'button', class: 'fam-btn fam-btn--outline', onclick: () => { save(); i--; step(); } }, 'Back') : null,
            h('button', { type: 'submit', class: 'fam-btn' }, i < keys.length - 1 ? 'Next' : 'Save'))),
        h('p', { class: 'bn-hint' }, 'Leave a box empty to skip it.'));
      box.focus({ preventScroll: true });  // in the same tap, so the iPhone keyboard stays up
      if (document.activeElement !== box) setTimeout(() => box.focus({ preventScroll: true }), 50);
    }
    step();
  }

  app.on('route', (r) => { if (r.view === 'measure') { current = r; render(); } });
  app.on('change', (kind) => { if (kind === 'people' && current.parts[0] === 'measure' && !current.parts[2]) render(); });
  app.on('settings', () => { if (current.parts[0] === 'measure') render(); });
}

/* Name, figure type, contact and notes. Resolves the fields, or undefined. */
export function personSheet(app, p, title) {
  const clients = app.state.settings.clients;
  const name = input({ value: p.name || '', autocomplete: 'off', required: true });
  const base = select(Object.entries(BASES).map(([k, b]) => [k, b.label]), p.base || 'feminine');
  const phone = input({ type: 'tel', value: p.phone || '', autocomplete: 'off' });
  const email = input({ type: 'email', value: p.email || '', autocomplete: 'off' });
  const notes = h('textarea', { class: 'bn-input', rows: 3 }, p.notes || '');
  return sheet(title, (close) => h('form', { onsubmit: (e) => {
    e.preventDefault();
    if (!name.value.trim()) { name.focus(); return; }
    close({ name: name.value.trim(), base: base.value, phone: phone.value.trim(), email: email.value.trim(), notes: notes.value });
  } },
    p.isMe ? null : field('Name', name),
    field('Figure', base, 'Sets the body shape used to fill in measurements not taken yet.'),
    clients && !p.isMe ? h('div', { class: 'bn-grid2' }, field('Phone', phone), field('Email', email)) : null,
    field('Notes', notes, clients ? 'Fit preferences, posture, anything to remember at fittings.' : null),
    h('div', { class: 'bn-actions' }, h('button', { type: 'submit', class: 'fam-btn' }, 'Save'))));
}

/* Calculate: fabric amounts, circle skirts, ease, grading, buttons and a converter. */
import { h, clear, field, input, select, segmented, icon } from './ui.js';
import { GARMENTS, FABRIC_WIDTHS, yardage, circleSkirt, CIRCLE_TYPES, EASE, withEase, grade, buttons } from './calc.js';
import { fillBody, latest, BASES } from './measures.js';
import { fmtLen, toUnit, parseLen, fracIn, fmtCm, fabricAmount, CM_PER_IN } from './units.js';

const CALCS = [
  ['yardage', 'Fabric to buy', 'How much fabric a garment takes, from someone\'s measurements.'],
  ['circle', 'Circle skirt', 'Waist radius, hem radius and fabric for full, ¾, half and quarter circles.'],
  ['ease', 'Ease', 'Body measurements to finished garment measurements, by style of fit.'],
  ['grade', 'Grading', 'Step a measurement up or down sizes, and what that means per pattern piece.'],
  ['buttons', 'Button spacing', 'Evenly spaced buttons and buttonhole length.'],
  ['convert', 'Inches and centimetres', 'Fractions, decimals, yards and metres.']
];

export function mountCalc(root, app) {
  let current = { parts: ['calc'] };
  const unit = () => app.unit;

  function render() {
    clear(root);
    const which = current.parts[1];
    if (!which) return renderList();
    const def = CALCS.find((c) => c[0] === which);
    if (!def) return renderList();
    root.append(
      h('a', { class: 'bn-backlink', href: '#calc' }, icon('back', 16), 'Calculate'),
      h('div', { class: 'bn-page-head' },
        h('div', null, h('p', { class: 'bn-kicker' }, 'Calculate'), h('h2', { class: 'bn-title bn-title--sm' }, def[1])),
        segmented([['in', 'in'], ['cm', 'cm']], unit(), (u) => { app.state.settings.unit = u; app.saveSettings(); }, 'Units')));
    const body = h('div');
    root.append(body);
    ({ yardage: yardageCalc, circle: circleCalc, ease: easeCalc, grade: gradeCalc, buttons: buttonCalc, convert: convertCalc })[which](body);
  }

  function renderList() {
    root.append(
      h('div', { class: 'bn-page-head' }, h('div', null, h('p', { class: 'bn-kicker' }, 'Calculate'), h('h2', { class: 'bn-title' }, 'The maths'))),
      h('div', { class: 'bn-calcs' }, CALCS.map(([k, t, d]) => h('a', { class: 'bn-calc-card', href: '#calc/' + k }, h('b', null, t), h('span', null, d)))));
  }

  /* ---------- shared bits ---------- */
  function lenBox(cm, label, onChange, hint) {
    const box = input({ inputmode: 'decimal', class: 'bn-input bn-input--num', value: cm != null && isFinite(cm) ? toUnit(cm, unit()) : '', autocomplete: 'off' });
    box.addEventListener('input', () => onChange(parseLen(box.value, unit())));
    return field(label, h('div', { class: 'bn-inline' }, box, h('span', { class: 'bn-unit' }, unit())), hint);
  }
  function numBox(value, label, onChange, suffix, hint) {
    const box = input({ inputmode: 'decimal', class: 'bn-input bn-input--num', value: String(value), autocomplete: 'off' });
    box.addEventListener('input', () => onChange(parseFloat(box.value.replace(',', '.'))));
    return field(label, h('div', { class: 'bn-inline' }, box, suffix ? h('span', { class: 'bn-unit' }, suffix) : null), hint);
  }
  /* "Whose measurements" picker: people plus the two standard figures. */
  function whose(state, onChange) {
    const opts = app.people().map((p) => ['p:' + p.id, p.name + (Object.keys(latest(p)).length ? '' : ' (no measurements yet)')]);
    opts.push(['std:feminine', 'Standard, feminine'], ['std:masculine', 'Standard, masculine']);
    const sel = select(opts, state.who);
    sel.addEventListener('change', () => { state.who = sel.value; onChange(); });
    return field('Whose measurements', sel, 'Anything not measured yet uses typical values for their height.');
  }
  function bodyFor(who) {
    if (who.startsWith('std:')) return fillBody({}, who.slice(4)).m;
    const p = app.person(who.slice(2));
    return fillBody(p ? latest(p) : {}, p ? p.base : 'feminine').m;
  }
  function defaultWho() {
    const me = app.people().find((p) => p.isMe);
    return me && latest(me).bust ? 'p:' + me.id : 'std:feminine';
  }
  function widthPick(state, onChange) {
    const sel = select(FABRIC_WIDTHS.map(([v, l]) => [String(v), l]).concat([['custom', 'Other width']]), FABRIC_WIDTHS.some(([v]) => v === state.width) ? String(state.width) : 'custom');
    const wrap = h('div');
    const custom = lenBox(state.width, 'Fabric width', (cm) => { if (cm > 20) { state.width = cm; onChange(); } });
    custom.hidden = sel.value !== 'custom';
    sel.addEventListener('change', () => {
      custom.hidden = sel.value !== 'custom';
      if (sel.value !== 'custom') { state.width = Number(sel.value); onChange(); }
    });
    wrap.append(field('Fabric width', sel), custom);
    return wrap;
  }
  function widthText(cm) {
    const std = FABRIC_WIDTHS.find(([v]) => v === cm);
    if (std) return unit() === 'in' ? std[1].split(' / ')[0] : std[0] + ' cm';
    return fmtLen(cm, unit(), { d: 0 });
  }
  function bigAmount(cm) {
    const a = fabricAmount(cm);
    return unit() === 'in'
      ? [h('div', { class: 'bn-result__big' }, a.ydText), h('div', { class: 'bn-result__sub' }, `${a.mText} · ${fmtLen(cm, 'in', { step: 8 })} exactly`)]
      : [h('div', { class: 'bn-result__big' }, a.mText), h('div', { class: 'bn-result__sub' }, `${a.ydText} · ${Math.round(cm)} cm exactly`)];
  }

  /* ---------- Fabric to buy ---------- */
  const ys = { garment: 'pencil', who: null, width: 150, nap: false, repeat: 0, extra: 10, length: null };
  function yardageCalc(body) {
    if (!ys.who) ys.who = defaultWho();
    const out = h('div');
    let lengthWrap = h('div');
    const update = () => {
      clear(out);
      const m = bodyFor(ys.who);
      const g = GARMENTS[ys.garment];
      const res = yardage(m, { garment: ys.garment, length: ys.length || null, width: ys.width, sa: app.state.settings.sa, nap: ys.nap, repeat: ys.repeat, extraPct: ys.extra });
      if (!res.ok) { out.append(h('p', { class: 'bn-warn' }, res.notes.join(' '))); return; }
      out.append(h('div', { class: 'bn-result' }, ...bigAmount(res.cm)),
        h('p', { class: 'bn-muted' }, `${g.label}, ${fmtLen(res.length, unit())} long, on ${widthText(ys.width)} fabric. Includes ${ys.extra}% extra${ys.nap ? ', one-way layout' : ''}${ys.repeat ? ', matching the repeat' : ''}.`));
      for (const n of res.notes) out.append(h('p', { class: 'bn-note' }, n));
      if (res.layout) {
        out.append(h('h3', { class: 'bn-h3' }, 'Layout'), h('div', { class: 'bn-layout', html: layoutSvg(res.layout, ys.width) }),
          h('p', { class: 'bn-hint' }, 'Fabric folded selvedge to selvedge; the fold is on the left. Pieces stay on the grain.'),
          h('h3', { class: 'bn-h3' }, 'Pieces'),
          h('table', { class: 'bn-table' },
            h('thead', null, h('tr', null, h('th', null, 'Piece'), h('th', null, 'Cut'), h('th', { class: 'r' }, 'Size'))),
            h('tbody', null, res.pieces.map((p) => h('tr', null, h('td', null, p.name), h('td', null, p.fold ? '1 on fold' : (p.qty || 1) === 2 ? '2' : '1'),
              h('td', { class: 'r' }, `${fmtLen(p.w, unit(), { bare: true, d: 0 })} × ${fmtLen(p.h, unit(), { d: 0 })}`))))));
      } else if (res.circle) {
        out.append(h('p', null, res.circle.layoutText));
      }
      out.append(h('p', { class: 'bn-hint' }, 'An estimate from simplified pattern shapes with seam allowances and hems included. A commercial pattern\'s chart is more exact; buy a little extra when unsure.'));
    };
    const garment = select(Object.entries(GARMENTS).map(([k, g]) => [k, g.label]), ys.garment);
    const renderLength = () => {
      const g = GARMENTS[ys.garment];
      const m = bodyFor(ys.who);
      clear(lengthWrap);
      lengthWrap.append(lenBox(ys.length || g.length(m), g.lengthLabel, (cm) => { ys.length = cm > 5 ? cm : null; update(); }, 'Finished length. Filled in from the measurements; change it to suit the design.'));
    };
    garment.addEventListener('change', () => { ys.garment = garment.value; ys.length = null; renderLength(); update(); });
    const nap = h('input', { type: 'checkbox', checked: ys.nap, id: 'y-nap' });
    nap.addEventListener('change', () => { ys.nap = nap.checked; update(); });
    body.append(
      field('Garment', garment),
      whose(ys, () => { ys.length = null; renderLength(); update(); }),
      lengthWrap,
      widthPick(ys, update),
      h('label', { class: 'bn-check', for: 'y-nap' }, nap, 'Nap or one-way print (all pieces face the same way)'),
      h('div', { class: 'bn-grid2' },
        lenBox(ys.repeat, 'Pattern repeat', (cm) => { ys.repeat = cm > 0 ? cm : 0; update(); }, 'For plaids and prints to match. 0 if none.'),
        numBox(ys.extra, 'Extra', (v) => { ys.extra = isFinite(v) && v >= 0 ? v : 0; update(); }, '%', 'For shrinkage, straightening and mistakes.')),
      h('p', { class: 'bn-hint' }, `Seam allowance: ${fmtLen(app.state.settings.sa, unit())} (change it in Settings).`),
      out);
    renderLength();
    update();
  }

  function layoutSvg(lay, width) {
    const W = width;
    const parts = [];
    let y = 0;
    const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const text = (x, yy, s, size = 4.5) => `<text x="${x}" y="${yy}" font-size="${size}" font-family="system-ui, sans-serif" fill="#3a3a3a">${esc(s)}</text>`;
    /* A piece's name, sideways when the piece is too narrow for it. */
    const label = (it, yy) => {
      const size = Math.max(3, Math.min(5, it.w / 4, it.h / 4));
      if (it.label.length * size * 0.55 <= it.w - 2) return text(it.x + 1.5, yy + size + 1, it.label, size);
      return `<text transform="translate(${it.x + size + 0.8} ${yy + 1.5}) rotate(90)" font-size="${size}" font-family="system-ui, sans-serif" fill="#3a3a3a">${esc(it.label)}</text>`;
    };
    const rect = (x, yy, w, hh, fill) => `<rect x="${x}" y="${yy}" width="${w}" height="${hh}" fill="${fill}" stroke="#1d1b1e" stroke-width="0.35"/>`;
    const fills = ['#cfe8dc', '#e8dfcf', '#dcd6ea', '#f0d9d6', '#d6e4ee'];
    let k = 0;
    if (lay.folded.rows.length) {
      const fw = W / 2;
      parts.push(rect(0, y, fw, lay.folded.length, '#fbfaf7'));
      parts.push(`<line x1="0" y1="${y}" x2="0" y2="${y + lay.folded.length}" stroke="#2f9e78" stroke-width="1" stroke-dasharray="3 2"/>`);
      for (const r of lay.folded.rows) for (const it of r.items) {
        parts.push(rect(it.x, y + r.y, it.w, it.h, fills[k++ % fills.length]));
        parts.push(label(it, y + r.y));
      }
      parts.push(text(fw + 3, y + 6, 'Folded', 4.5));
      parts.push(text(fw + 3, y + 12, 'fabric', 4.5));
      y += lay.folded.length + 6;
    }
    if (lay.open.rows.length) {
      parts.push(rect(0, y, W, lay.open.length, '#fbfaf7'));
      for (const r of lay.open.rows) for (const it of r.items) {
        parts.push(rect(it.x, y + r.y, it.w, it.h, fills[k++ % fills.length]));
        parts.push(label(it, y + r.y));
      }
      parts.push(text(2, y - 2, 'Opened out, single layer', 4));
      y += lay.open.length;
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 ${W + 34} ${y + 4}" role="img" aria-label="Cutting layout">${parts.join('')}</svg>`;
  }

  /* ---------- Circle skirt ---------- */
  const cs = { who: null, type: 'full', waist: null, length: null, hem: 2.5, width: 150 };
  function circleCalc(body) {
    if (!cs.who) cs.who = defaultWho();
    const out = h('div');
    const inputs = h('div');
    const fill = () => { const m = bodyFor(cs.who); cs.waist = m.waist + 1; cs.length = m.waistToKnee; };
    if (cs.waist == null) fill();
    const update = () => {
      clear(out);
      const r = circleSkirt({ waist: cs.waist, length: cs.length, hem: cs.hem, sa: app.state.settings.sa, type: cs.type, width: cs.width });
      const u = unit();
      out.append(h('table', { class: 'bn-table' }, h('tbody', null,
        h('tr', null, h('td', null, 'Waist radius (stitching line)'), h('td', { class: 'r' }, h('b', null, fmtLen(r.r, u, { step: 16 })))),
        h('tr', null, h('td', null, 'Cut the waist at'), h('td', { class: 'r' }, fmtLen(r.cut, u, { step: 16 }))),
        h('tr', null, h('td', null, 'Cut the hem at'), h('td', { class: 'r' }, fmtLen(r.R, u))))));
      if (!r.ok) { out.append(h('p', { class: 'bn-warn' }, r.message)); return; }
      out.append(h('div', { class: 'bn-result' }, ...bigAmount(r.fabric * 1.05)),
        h('p', null, r.layoutText),
        h('div', { class: 'bn-layout', html: circleSvg(r) }),
        h('p', { class: 'bn-hint' }, 'Distances are measured from the centre point (the corner of the folded fabric). Includes 5% extra, no waistband. Let a circle skirt hang for a day before hemming; the bias stretches.'));
    };
    const renderInputs = () => {
      clear(inputs);
      inputs.append(
        h('div', { class: 'bn-grid2' },
          lenBox(cs.waist, 'Waist', (v) => { if (v > 10) { cs.waist = v; update(); } }, 'Plus ease, about 1 cm.'),
          lenBox(cs.length, 'Skirt length', (v) => { if (v > 5) { cs.length = v; update(); } })),
        lenBox(cs.hem, 'Hem allowance', (v) => { cs.hem = v >= 0 ? v : 0; update(); }));
    };
    const type = select(CIRCLE_TYPES, cs.type);
    type.addEventListener('change', () => { cs.type = type.value; update(); });
    body.append(whose(cs, () => { fill(); renderInputs(); update(); }), field('Type', type), inputs, widthPick(cs, update),
      h('p', { class: 'bn-hint' }, `Seam allowance at the waist: ${fmtLen(app.state.settings.sa, unit())}.`), out);
    renderInputs();
    update();
  }

  function circleSvg(r) {
    const R = r.R, s = r.r;
    const a = { full: 90, three: 90, half: 90, quarter: 90 }[cs.type];
    const arc = (rad) => `M ${rad} 0 A ${rad} ${rad} 0 0 1 0 ${rad}`;
    void a;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-6 -6 ${R + 20} ${R + 16}" role="img" aria-label="Quarter of the skirt on the folded corner">
      <rect x="0" y="0" width="${R + 8}" height="${R + 6}" fill="#fbfaf7" stroke="#1d1b1e" stroke-width="0.4"/>
      <path d="M0 0 L${R} 0 A ${R} ${R} 0 0 1 0 ${R} Z" fill="#cfe8dc" stroke="#1d1b1e" stroke-width="0.5"/>
      <path d="M0 0 L${s} 0 A ${s} ${s} 0 0 1 0 ${s} Z" fill="#fbfaf7" stroke="#1d1b1e" stroke-width="0.5"/>
      <path d="${arc(Math.max(0.5, r.cut))}" fill="none" stroke="#2f9e78" stroke-width="0.6" stroke-dasharray="2 1.5"/>
      <line x1="0" y1="0" x2="0" y2="${R + 6}" stroke="#2f9e78" stroke-width="0.8" stroke-dasharray="3 2"/>
      <line x1="0" y1="0" x2="${R + 8}" y2="0" stroke="#2f9e78" stroke-width="0.8" stroke-dasharray="3 2"/>
      <text x="${R * 0.45}" y="${R * 0.62}" font-size="${Math.max(3, R / 14)}" font-family="system-ui" fill="#333">skirt</text>
      <text x="1.5" y="${R + 4.5}" font-size="${Math.max(2.5, R / 20)}" font-family="system-ui" fill="#2f9e78">folds</text>
    </svg>`;
  }

  /* ---------- Ease ---------- */
  const es = { who: null, style: 'fitted', body: null };
  function easeCalc(body) {
    if (!es.who) es.who = defaultWho();
    const out = h('div'), inputs = h('div');
    const fill = () => { const m = bodyFor(es.who); es.body = { bust: m.bust, waist: m.waist, hip: m.hip }; };
    if (!es.body) fill();
    const update = () => {
      clear(out);
      const { style, finished } = withEase(es.body, es.style);
      const u = unit();
      out.append(h('table', { class: 'bn-table' },
        h('thead', null, h('tr', null, h('th', null, ''), h('th', { class: 'r' }, 'Body'), h('th', { class: 'r' }, 'Ease'), h('th', { class: 'r' }, 'Finished'))),
        h('tbody', null, ['bust', 'waist', 'hip'].map((k) => h('tr', null, h('td', null, k[0].toUpperCase() + k.slice(1)),
          h('td', { class: 'r' }, fmtLen(es.body[k], u)),
          h('td', { class: 'r' }, style[k] == null ? '–' : (style[k] > 0 ? '+' : '') + fmtLen(style[k], u)),
          h('td', { class: 'r' }, h('b', null, finished[k] == null ? '–' : fmtLen(finished[k], u))))))));
      if (style.note) out.append(h('p', { class: 'bn-note' }, style.note));
      out.append(h('h3', { class: 'bn-h3' }, 'Typical ease'),
        h('table', { class: 'bn-table' },
          h('thead', null, h('tr', null, h('th', null, 'Fit'), h('th', { class: 'r' }, 'Bust'), h('th', { class: 'r' }, 'Waist'), h('th', { class: 'r' }, 'Hip'))),
          h('tbody', null, EASE.map((e) => h('tr', null, h('td', null, e.label), ...['bust', 'waist', 'hip'].map((k) =>
            h('td', { class: 'r' }, e[k] == null ? '–' : fmtLen(e[k], u, { bare: true }))))))),
        h('p', { class: 'bn-hint' }, 'Wearing ease is room to move and breathe; design ease is extra fullness on top. These are common starting points. Check a pattern\'s finished measurements against these to see how it will fit.'));
    };
    const renderInputs = () => {
      clear(inputs);
      inputs.append(h('div', { class: 'bn-grid2' },
        lenBox(es.body.bust, 'Bust', (v) => { es.body.bust = v; update(); }),
        lenBox(es.body.waist, 'Waist', (v) => { es.body.waist = v; update(); })),
      lenBox(es.body.hip, 'Hip', (v) => { es.body.hip = v; update(); }));
    };
    const style = select(EASE.map((e) => [e.key, e.label]), es.style);
    style.addEventListener('change', () => { es.style = style.value; update(); });
    body.append(whose(es, () => { fill(); renderInputs(); update(); }), inputs, field('Fit', style), out);
    renderInputs();
    update();
  }

  /* ---------- Grading ---------- */
  const gs = { measure: 91.44, step: 5.08, down: 2, up: 2 };
  function gradeCalc(body) {
    const out = h('div');
    const update = () => {
      clear(out);
      const u = unit();
      out.append(h('table', { class: 'bn-table' },
        h('thead', null, h('tr', null, h('th', null, 'Size'), h('th', { class: 'r' }, 'Measurement'), h('th', { class: 'r' }, 'Each side seam'))),
        h('tbody', null, grade(gs.measure, gs.step, gs.down, gs.up).map((r) => h('tr', { style: r.size === 0 ? 'font-weight:700' : null },
          h('td', null, r.size === 0 ? 'Your pattern' : (r.size > 0 ? `${r.size} up` : `${-r.size} down`)),
          h('td', { class: 'r' }, fmtLen(r.measure, u)),
          h('td', { class: 'r' }, r.size === 0 ? '–' : (r.perQuarter > 0 ? '+' : '') + fmtLen(r.perQuarter, u, { step: 16 })))))),
      h('p', { class: 'bn-hint' }, 'Most patterns draw a quarter of the body (half the front or half the back), so each side seam moves a quarter of the grade. Spread it: some at the side seam, some through the centre of the piece, for a better fit than moving the side alone.'));
    };
    const stepSel = select([['2.54', '1″ (2.5 cm)'], ['3.81', '1½″ (4 cm)'], ['5.08', '2″ (5 cm)']], String(gs.step));
    stepSel.addEventListener('change', () => { gs.step = Number(stepSel.value); update(); });
    body.append(
      lenBox(gs.measure, 'Measurement on your pattern', (v) => { if (v > 0) { gs.measure = v; update(); } }, 'A bust, waist or hip circumference.'),
      field('Grade between sizes', stepSel, 'Misses patterns usually step 1″ in smaller sizes, 1½″ in the middle and 2″ in larger ones.'),
      out);
    update();
  }

  /* ---------- Buttons ---------- */
  const bs = { length: 55, top: 1.5, bottom: 12, count: 6, diameter: 1.27 };
  function buttonCalc(body) {
    const out = h('div');
    const update = () => {
      clear(out);
      const r = buttons(bs);
      if (!r.ok) { out.append(h('p', { class: 'bn-warn' }, r.message)); return; }
      const u = unit();
      out.append(h('div', { class: 'bn-result' }, h('div', { class: 'bn-result__big' }, fmtLen(r.gap, u, { step: 16 })), h('div', { class: 'bn-result__sub' }, `between buttons · buttonholes ${fmtLen(r.hole, u, { step: 16 })} long`)),
        h('div', { class: 'bn-row', style: 'align-items:flex-start; gap:1rem' },
          h('div', { class: 'bn-layout', style: 'width: 6rem; flex: none', html: placketSvg(r) }),
          h('ol', { class: 'bn-grow', style: 'margin:0; padding-left:1.25rem' }, r.positions.map((p) => h('li', null, `${fmtLen(p, u, { step: 16 })} from the top`)))),
        h('p', { class: 'bn-hint' }, 'Buttonhole = button diameter + its thickness. For a blouse or shirt, move the spacing so one button sits level with the fullest part of the bust; it stops gaping.'));
    };
    const dia = select([['0.95', '⅜″ (10 mm)'], ['1.27', '½″ (12–13 mm)'], ['1.59', '⅝″ (15 mm)'], ['1.91', '¾″ (19–20 mm)'], ['2.22', '⅞″ (22 mm)'], ['2.54', '1″ (25 mm)']], String(bs.diameter));
    dia.addEventListener('change', () => { bs.diameter = Number(dia.value); update(); });
    body.append(
      lenBox(bs.length, 'Opening length', (v) => { if (v > 0) { bs.length = v; update(); } }, 'From the top edge (neckline) to the hem.'),
      h('div', { class: 'bn-grid2' },
        lenBox(bs.top, 'First button from top', (v) => { if (v >= 0) { bs.top = v; update(); } }),
        lenBox(bs.bottom, 'Last button from hem', (v) => { if (v >= 0) { bs.bottom = v; update(); } })),
      h('div', { class: 'bn-grid2' },
        numBox(bs.count, 'Buttons', (v) => { if (v >= 1 && v < 60) { bs.count = Math.round(v); update(); } }),
        field('Button size', dia)),
      out);
    update();
  }
  function placketSvg(r) {
    const L = bs.length;
    const dots = r.positions.map((p) => `<circle cx="6" cy="${p}" r="${Math.max(0.7, bs.diameter / 2)}" fill="#1d1b1e"/>`).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-1 -2 14 ${L + 4}" role="img" aria-label="Button positions"><rect x="0" y="0" width="12" height="${L}" fill="#fbfaf7" stroke="#1d1b1e" stroke-width="0.3"/>${dots}</svg>`;
  }

  /* ---------- Converter ---------- */
  const cv = { value: '5/8', from: 'in' };
  function convertCalc(body) {
    const out = h('div');
    const update = () => {
      clear(out);
      const cm = parseLen(cv.value, cv.from === 'yd' || cv.from === 'm' ? 'cm' : cv.from) * (cv.from === 'yd' ? 91.44 : cv.from === 'm' ? 100 : 1);
      if (!(cm >= 0) || !isFinite(cm)) { out.append(h('p', { class: 'bn-muted' }, 'Type a number.')); return; }
      const inch = cm / CM_PER_IN;
      out.append(h('table', { class: 'bn-table' }, h('tbody', null,
        h('tr', null, h('td', null, 'Centimetres'), h('td', { class: 'r' }, h('b', null, fmtCm(cm, 2) + ' cm'))),
        h('tr', null, h('td', null, 'Millimetres'), h('td', { class: 'r' }, Math.round(cm * 10) + ' mm')),
        h('tr', null, h('td', null, 'Inches'), h('td', { class: 'r' }, h('b', null, (Math.round(inch * 1000) / 1000) + '″'))),
        h('tr', null, h('td', null, 'Nearest ⅛″'), h('td', { class: 'r' }, fracIn(inch, 8) + '″')),
        h('tr', null, h('td', null, 'Nearest 1/16″'), h('td', { class: 'r' }, fracIn(inch, 16) + '″')),
        h('tr', null, h('td', null, 'Yards'), h('td', { class: 'r' }, (Math.round(cm / 91.44 * 1000) / 1000) + ' yd')),
        h('tr', null, h('td', null, 'Metres'), h('td', { class: 'r' }, (Math.round(cm) / 100).toFixed(2) + ' m')))),
      h('h3', { class: 'bn-h3' }, 'Common seam allowances'),
      h('table', { class: 'bn-table' }, h('tbody', null, [['¼″', '6 mm', 'Quilting, collars'], ['⅜″', '1 cm', 'Knits, many European patterns'], ['½″', '1.3 cm', 'Bags, some indie patterns'], ['⅝″', '1.5 cm', 'Most US dressmaking patterns'], ['1″', '2.5 cm', 'Fitting seams, tailoring']].map((r) =>
        h('tr', null, h('td', null, h('b', null, r[0])), h('td', null, r[1]), h('td', { class: 'bn-muted' }, r[2]))))));
    };
    const box = input({ inputmode: 'decimal', class: 'bn-input', value: cv.value, autocomplete: 'off' });
    box.addEventListener('input', () => { cv.value = box.value; update(); });
    body.append(field('Value', box, 'Fractions work: 2 5/8 or 2⅝.'),
      h('div', { style: 'margin-bottom:1rem' }, segmented([['in', 'inches'], ['cm', 'cm'], ['yd', 'yards'], ['m', 'metres']], cv.from, (v) => { cv.from = v; update(); }, 'Convert from')),
      out);
    update();
  }

  app.on('route', (r) => { if (r.view === 'calc') { current = r; render(); } });
  app.on('settings', () => { if (current.parts[0] === 'calc' && location.hash.startsWith('#calc')) render(); });
  void BASES;
}
